const express = require('express');
const router = express.Router();
const PerformanceAnalyzer = require('../agent/analyzer');
const Metric = require('../models/Metric');
const JsError = require('../models/Error');

// POST /api/agent/scan — run full performance scan
router.post('/scan', async (req, res) => {
    try {
        const siteId = req.body.siteId || 'default';
        const analyzer = new PerformanceAnalyzer(siteId);
        const result = await analyzer.runFullScan();

        res.json({
            success: true,
            findings: result.findings,
            meta: result.meta
        });
    } catch (err) {
        console.error('[Agent] Scan failed:', err);
        res.status(500).json({ success: false, error: 'Scan failed', message: err.message });
    }
});

// GET /api/agent/alerts — get active alerts based on current vitals
router.get('/alerts', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const alerts = [];
        const now = Date.now();
        const sixHoursAgo = new Date(now - 6 * 3600000);
        const oneHourAgo = new Date(now - 3600000);

        // Fetch recent metrics for p75 calculations
        const recentMetrics = await Metric.find({
            siteId,
            timestamp: { $gte: sixHoursAgo }
        }).lean();

        // Helper: compute p75
        function p75(arr) {
            const sorted = arr.filter(v => v != null).sort((a, b) => a - b);
            if (!sorted.length) return null;
            return sorted[Math.ceil(sorted.length * 0.75) - 1];
        }

        // Helper: format relative time
        function relativeTime(date) {
            const diffMs = now - date.getTime();
            const diffMin = Math.floor(diffMs / 60000);
            if (diffMin < 1) return 'just now';
            if (diffMin < 60) return `${diffMin} min ago`;
            const diffHr = Math.floor(diffMin / 60);
            if (diffHr < 24) return `${diffHr} hr ago`;
            const diffDays = Math.floor(diffHr / 24);
            return `${diffDays} day ago`;
        }

        // 1. LCP p75 > 2500 → critical
        const lcpP75 = p75(recentMetrics.map(m => m.lcp));
        if (lcpP75 !== null && lcpP75 > 2500) {
            alerts.push({
                type: 'critical',
                icon: '🔴',
                title: 'LCP Exceeds Threshold',
                desc: `LCP p75 is ${lcpP75 >= 1000 ? (lcpP75 / 1000).toFixed(1) + 's' : Math.round(lcpP75) + 'ms'} (threshold: 2.5s). Users are experiencing slow page loads.`,
                time: relativeTime(new Date(recentMetrics[recentMetrics.length - 1]?.timestamp || now))
            });
        }

        // 2. CLS p75 > 0.1 → warning
        const clsP75 = p75(recentMetrics.map(m => m.cls));
        if (clsP75 !== null && clsP75 > 0.1) {
            alerts.push({
                type: 'warning',
                icon: '🟡',
                title: 'Layout Shift Issues Detected',
                desc: `CLS p75 is ${clsP75.toFixed(3)} (threshold: 0.1). Visual instability is impacting user experience.`,
                time: relativeTime(new Date(recentMetrics[recentMetrics.length - 1]?.timestamp || now))
            });
        }

        // 3. Error rate > 10/min → critical
        const recentErrors = await JsError.countDocuments({
            siteId,
            timestamp: { $gte: oneHourAgo }
        });
        const errorRate = +(recentErrors / 60).toFixed(1);
        if (errorRate > 10) {
            alerts.push({
                type: 'critical',
                icon: '🔴',
                title: 'High JavaScript Error Rate',
                desc: `Error rate is ${errorRate}/min (threshold: 10/min). ${recentErrors} errors in the last hour.`,
                time: relativeTime(oneHourAgo)
            });
        }

        // 4. TTFB p75 > 800 → warning
        const ttfbP75 = p75(recentMetrics.map(m => m.ttfb));
        if (ttfbP75 !== null && ttfbP75 > 800) {
            alerts.push({
                type: 'warning',
                icon: '🟡',
                title: 'Slow Server Response Time',
                desc: `TTFB p75 is ${ttfbP75 >= 1000 ? (ttfbP75 / 1000).toFixed(1) + 's' : Math.round(ttfbP75) + 'ms'} (threshold: 800ms). Server response is slow.`,
                time: relativeTime(new Date(recentMetrics[recentMetrics.length - 1]?.timestamp || now))
            });
        }

        // 5. New deployment detected (info, always show)
        alerts.push({
            type: 'info',
            icon: '🔵',
            title: 'Monitoring Active',
            desc: 'PerfPilot agent is monitoring your site. New deployment tracking is enabled.',
            time: relativeTime(new Date())
        });

        res.json({ success: true, alerts });
    } catch (err) {
        console.error('[Agent] Alerts failed:', err);
        res.status(500).json({ success: false, error: 'Failed to fetch alerts', message: err.message });
    }
});

module.exports = router;
