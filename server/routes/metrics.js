const express = require('express');
const router = express.Router();
const Metric = require('../models/Metric');

// POST /api/metrics — Receive metrics from SDK
router.post('/', async (req, res) => {
    try {
        const metrics = Array.isArray(req.body) ? req.body : [req.body];
        const docs = metrics.map(m => ({
            siteId: m.siteId || 'default',
            sessionId: m.sessionId || 'unknown',
            url: m.url || '/',
            lcp: m.lcp ?? null,
            fcp: m.fcp ?? null,
            cls: m.cls ?? null,
            inp: m.inp ?? null,
            ttfb: m.ttfb ?? null,
            fid: m.fid ?? null,
            domLoad: m.domLoad ?? null,
            windowLoad: m.windowLoad ?? null,
            resourceCount: m.resourceCount || 0,
            transferSize: m.transferSize || 0,
            userAgent: m.userAgent || req.headers['user-agent'],
            connection: m.connection || 'unknown',
            deviceType: m.deviceType || 'desktop',
            viewport: m.viewport || { width: 1920, height: 1080 },
            timestamp: m.timestamp ? new Date(m.timestamp) : new Date()
        }));

        const saved = await Metric.insertMany(docs);

        // Broadcast to WebSocket clients
        const { broadcast } = require('../websocket');
        broadcast({ type: 'new-metrics', data: saved });

        res.status(201).json({ success: true, count: saved.length });
    } catch (err) {
        console.error('Metrics POST error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/summary — Aggregated summary for dashboard cards
router.get('/summary', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const hours = parseInt(req.query.hours) || 24;
        const since = new Date(Date.now() - hours * 3600000);

        const metrics = await Metric.find({
            siteId, timestamp: { $gte: since }
        }).sort({ timestamp: -1 }).limit(5000).lean();

        if (metrics.length === 0) {
            return res.json({
                count: 0, lcp: null, fcp: null, cls: null,
                inp: null, ttfb: null, perfScore: 0
            });
        }

        const p75 = (arr) => {
            const sorted = arr.filter(v => v != null).sort((a, b) => a - b);
            if (sorted.length === 0) return null;
            const idx = Math.ceil(sorted.length * 0.75) - 1;
            return sorted[idx];
        };

        const lcpP75 = p75(metrics.map(m => m.lcp));
        const fcpP75 = p75(metrics.map(m => m.fcp));
        const clsP75 = p75(metrics.map(m => m.cls));
        const inpP75 = p75(metrics.map(m => m.inp));
        const ttfbP75 = p75(metrics.map(m => m.ttfb));

        // Calculate performance score (0-100)
        const scoreMetric = (val, good, poor) => {
            if (val == null) return 100;
            if (val <= good) return 100;
            if (val >= poor) return 0;
            return Math.round(100 * (1 - (val - good) / (poor - good)));
        };
        const scores = [
            scoreMetric(lcpP75, 2500, 4000),
            scoreMetric(fcpP75, 1800, 3000),
            scoreMetric(clsP75, 0.1, 0.25),
            scoreMetric(inpP75, 200, 500),
            scoreMetric(ttfbP75, 800, 1800),
        ].filter(s => s !== null);
        const perfScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b) / scores.length) : 0;

        const getStatus = (val, good, poor) => {
            if (val == null) return 'good';
            if (val <= good) return 'good';
            if (val <= poor) return 'needs-improvement';
            return 'poor';
        };

        res.json({
            count: metrics.length,
            perfScore,
            lcp: { value: lcpP75, status: getStatus(lcpP75, 2500, 4000) },
            fcp: { value: fcpP75, status: getStatus(fcpP75, 1800, 3000) },
            cls: { value: clsP75, status: getStatus(clsP75, 0.1, 0.25) },
            inp: { value: inpP75, status: getStatus(inpP75, 200, 500) },
            ttfb: { value: ttfbP75, status: getStatus(ttfbP75, 800, 1800) },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/timeline — Time-series for charts
router.get('/timeline', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const hours = parseInt(req.query.hours) || 24;
        const since = new Date(Date.now() - hours * 3600000);

        const bucketMinutes = hours <= 1 ? 2 : hours <= 6 ? 10 : hours <= 24 ? 30 : 120;

        const pipeline = [
            { $match: { siteId, timestamp: { $gte: since } } },
            { $group: {
                _id: {
                    $toDate: {
                        $subtract: [
                            { $toLong: '$timestamp' },
                            { $mod: [{ $toLong: '$timestamp' }, bucketMinutes * 60000] }
                        ]
                    }
                },
                lcp: { $avg: '$lcp' },
                fcp: { $avg: '$fcp' },
                ttfb: { $avg: '$ttfb' },
                cls: { $avg: '$cls' },
                count: { $sum: 1 }
            }},
            { $sort: { _id: 1 } },
            { $limit: 200 }
        ];

        const data = await Metric.aggregate(pipeline);

        res.json({
            labels: data.map(d => d._id),
            lcp: data.map(d => d.lcp ? +(d.lcp / 1000).toFixed(2) : null),
            fcp: data.map(d => d.fcp ? +(d.fcp / 1000).toFixed(2) : null),
            ttfb: data.map(d => d.ttfb ? +(d.ttfb / 1000).toFixed(2) : null),
            cls: data.map(d => d.cls ? +d.cls.toFixed(3) : null),
            counts: data.map(d => d.count)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/vitals — Detailed vitals with thresholds
router.get('/vitals', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const since = new Date(Date.now() - 24 * 3600000);

        const metrics = await Metric.find({
            siteId, timestamp: { $gte: since }
        }).lean();

        const p75 = (arr) => {
            const sorted = arr.filter(v => v != null).sort((a, b) => a - b);
            if (!sorted.length) return null;
            return sorted[Math.ceil(sorted.length * 0.75) - 1];
        };

        const vitals = [
            { key: 'lcp', name: 'Largest Contentful Paint', unit: 'ms', good: 2500, poor: 4000, p75: p75(metrics.map(m => m.lcp)), desc: 'Time until the largest visible element renders' },
            { key: 'fcp', name: 'First Contentful Paint', unit: 'ms', good: 1800, poor: 3000, p75: p75(metrics.map(m => m.fcp)), desc: 'Time until the first piece of content renders' },
            { key: 'cls', name: 'Cumulative Layout Shift', unit: '', good: 0.1, poor: 0.25, p75: p75(metrics.map(m => m.cls)), desc: 'Measures visual stability' },
            { key: 'inp', name: 'Interaction to Next Paint', unit: 'ms', good: 200, poor: 500, p75: p75(metrics.map(m => m.inp)), desc: 'Responsiveness to user interactions' },
            { key: 'ttfb', name: 'Time to First Byte', unit: 'ms', good: 800, poor: 1800, p75: p75(metrics.map(m => m.ttfb)), desc: 'Server response time' },
            { key: 'fid', name: 'First Input Delay', unit: 'ms', good: 100, poor: 300, p75: p75(metrics.map(m => m.fid)), desc: 'Time from first interaction to browser response' },
        ];

        const getStatus = (val, good, poor) => {
            if (val == null) return 'good';
            if (val <= good) return 'good';
            if (val <= poor) return 'needs-improvement';
            return 'poor';
        };

        res.json(vitals.map(v => ({
            ...v,
            value: v.p75,
            status: getStatus(v.p75, v.good, v.poor)
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/pages — Slowest pages
router.get('/pages', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const since = new Date(Date.now() - 24 * 3600000);

        const pipeline = [
            { $match: { siteId, timestamp: { $gte: since }, lcp: { $ne: null } } },
            { $group: { _id: '$url', avgLcp: { $avg: '$lcp' }, count: { $sum: 1 } } },
            { $sort: { avgLcp: -1 } },
            { $limit: 8 }
        ];

        const pages = await Metric.aggregate(pipeline);
        const maxLcp = pages.length > 0 ? pages[0].avgLcp : 1;

        res.json(pages.map(p => ({
            path: p._id,
            loadTime: Math.round(p.avgLcp),
            bar: Math.round((p.avgLcp / maxLcp) * 100),
            count: p.count,
            color: p.avgLcp > 4000 ? '#ef4444' : p.avgLcp > 2500 ? '#f59e0b' : '#10b981'
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/sites — Get list of unique siteIds
router.get('/sites', async (req, res) => {
    try {
        const sites = await Metric.distinct('siteId');
        // Ensure default is always there if none exists
        if (!sites.includes('default')) {
            sites.unshift('default');
        }
        res.json(sites);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/metrics/comparison — Get aggregated metrics for all sites
router.get('/comparison', async (req, res) => {
    try {
        const sites = await Metric.distinct('siteId');
        const comparison = [];

        for (const siteId of sites) {
            const metrics = await Metric.find({ siteId }).sort({ timestamp: -1 }).limit(1000).lean();
            if (metrics.length === 0) continue;

            const p75 = (arr) => {
                const sorted = arr.filter(v => v != null).sort((a, b) => a - b);
                if (sorted.length === 0) return null;
                return sorted[Math.ceil(sorted.length * 0.75) - 1];
            };

            const lcpVal = p75(metrics.map(m => m.lcp));
            const fcpVal = p75(metrics.map(m => m.fcp));
            const clsVal = p75(metrics.map(m => m.cls));
            const inpVal = p75(metrics.map(m => m.inp));
            const ttfbVal = p75(metrics.map(m => m.ttfb));

            // Calculate Performance Score
            const scoreMetric = (val, good, poor) => {
                if (val == null) return 100;
                if (val <= good) return 100;
                if (val >= poor) return 0;
                return Math.round(100 * (1 - (val - good) / (poor - good)));
            };

            const scores = [
                scoreMetric(lcpVal, 2500, 4000),
                scoreMetric(fcpVal, 1800, 3000),
                scoreMetric(clsVal, 0.1, 0.25),
                scoreMetric(inpVal, 200, 500),
                scoreMetric(ttfbVal, 800, 1800)
            ].filter(s => s !== null);

            const perfScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b) / scores.length) : 0;

            // Fetch error count
            const JsError = require('../models/Error');
            const errorCount = await JsError.countDocuments({ siteId });

            comparison.push({
                siteId,
                perfScore,
                lcp: lcpVal,
                cls: clsVal,
                inp: inpVal,
                errorCount,
                samples: metrics.length
            });
        }

        res.json(comparison);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
