const Metric = require('../models/Metric');
const JsError = require('../models/Error');
const recommendations = require('./recommendations');
const gemini = require('./gemini');

class PerformanceAnalyzer {
    constructor(siteId = 'default') {
        this.siteId = siteId;
        this.thresholds = {
            lcp: { good: 2500, poor: 4000, unit: 'ms' },
            fcp: { good: 1800, poor: 3000, unit: 'ms' },
            cls: { good: 0.1, poor: 0.25, unit: '' },
            inp: { good: 200, poor: 500, unit: 'ms' },
            ttfb: { good: 800, poor: 1800, unit: 'ms' },
            fid: { good: 100, poor: 300, unit: 'ms' },
        };
    }

    async runFullScan() {
        const findings = [];
        const now = Date.now();
        const current = await this._getMetrics(now - 6 * 3600000, now);
        const baseline = await this._getMetrics(now - 48 * 3600000, now - 6 * 3600000);

        // 1. Check each vital for threshold violations
        for (const [key, threshold] of Object.entries(this.thresholds)) {
            const currentP75 = this._p75(current.map(m => m[key]));
            const baselineP75 = this._p75(baseline.map(m => m[key]));

            if (currentP75 !== null && currentP75 > threshold.poor) {
                findings.push({
                    severity: 'high',
                    title: `${key.toUpperCase()} is in Poor range (${this._formatVal(currentP75, threshold.unit)})`,
                    body: `${key.toUpperCase()} p75 is <strong>${this._formatVal(currentP75, threshold.unit)}</strong>, exceeding the poor threshold of ${this._formatVal(threshold.poor, threshold.unit)}. This directly impacts user experience and SEO rankings.`,
                    fix: await gemini.generateAIFix('metric', { metric: key, level: 'poor', currentVal: this._formatVal(currentP75, threshold.unit) }) || recommendations.getForMetric(key, 'poor', currentP75),
                    metric: key,
                    currentValue: currentP75,
                    baselineValue: baselineP75
                });
            } else if (currentP75 !== null && currentP75 > threshold.good) {
                findings.push({
                    severity: 'medium',
                    title: `${key.toUpperCase()} needs improvement (${this._formatVal(currentP75, threshold.unit)})`,
                    body: `${key.toUpperCase()} p75 is <strong>${this._formatVal(currentP75, threshold.unit)}</strong>, above the good threshold of ${this._formatVal(threshold.good, threshold.unit)}.`,
                    fix: await gemini.generateAIFix('metric', { metric: key, level: 'needs-improvement', currentVal: this._formatVal(currentP75, threshold.unit) }) || recommendations.getForMetric(key, 'needs-improvement', currentP75),
                    metric: key,
                    currentValue: currentP75,
                    baselineValue: baselineP75
                });
            }

            // 2. Check for regression vs baseline
            if (currentP75 !== null && baselineP75 !== null && baselineP75 > 0) {
                const change = ((currentP75 - baselineP75) / baselineP75) * 100;
                if (change > 20) {
                    findings.push({
                        severity: change > 50 ? 'high' : 'medium',
                        title: `${key.toUpperCase()} Regression Detected (+${change.toFixed(0)}%)`,
                        body: `${key.toUpperCase()} p75 increased from <strong>${this._formatVal(baselineP75, threshold.unit)}</strong> to <strong>${this._formatVal(currentP75, threshold.unit)}</strong> — a <strong>${change.toFixed(1)}% regression</strong> compared to the previous baseline. Investigate recent deployments.`,
                        fix: await gemini.generateAIFix('regression', { metric: key, baseline: baselineP75, current: currentP75 }) || recommendations.getForRegression(key, baselineP75, currentP75),
                        metric: key,
                        currentValue: currentP75,
                        baselineValue: baselineP75
                    });
                }
            }
        }

        // 3. Check for slow pages
        const slowPages = await this._getSlowestPages();
        if (slowPages.length > 0 && slowPages[0].avgLcp > 4000) {
            findings.push({
                severity: 'high',
                title: `Slow Page: ${slowPages[0]._id} (${(slowPages[0].avgLcp / 1000).toFixed(1)}s LCP)`,
                body: `Page <code>${slowPages[0]._id}</code> has an average LCP of <strong>${(slowPages[0].avgLcp / 1000).toFixed(1)}s</strong> across ${slowPages[0].count} page loads. This is significantly above the 2.5s good threshold.`,
                fix: await gemini.generateAIFix('slow_page', { url: slowPages[0]._id, avgLcp: slowPages[0].avgLcp }) || recommendations.getForSlowPage(slowPages[0]._id, slowPages[0].avgLcp),
            });
        }

        // 4. Check JS error rate
        const errorStats = await this._getErrorStats();
        if (errorStats.critical > 50) {
            findings.push({
                severity: 'high',
                title: `High Critical Error Rate (${errorStats.critical} in 24h)`,
                body: `There are <strong>${errorStats.critical} critical JS errors</strong> in the last 24 hours with ${errorStats.total} total errors. Error rate: <strong>${errorStats.rate}/min</strong>.`,
                fix: await gemini.generateAIFix('errors', { stats: errorStats }) || recommendations.getForErrors(errorStats),
            });
        } else if (errorStats.total > 100) {
            findings.push({
                severity: 'medium',
                title: `Elevated Error Count (${errorStats.total} in 24h)`,
                body: `There are <strong>${errorStats.total} JS errors</strong> in the last 24 hours. Error rate: <strong>${errorStats.rate}/min</strong>.`,
                fix: await gemini.generateAIFix('errors', { stats: errorStats }) || recommendations.getForErrors(errorStats),
            });
        }

        // 5. If no issues found
        if (findings.length === 0) {
            findings.push({
                severity: 'low',
                title: 'All Metrics Within Healthy Range ✅',
                body: `All Core Web Vitals are within the "Good" thresholds. No regressions detected against the baseline. ${current.length} metric samples analyzed.`,
                fix: 'No action needed. Continue monitoring for regressions. Consider setting up alert thresholds for proactive detection.'
            });
        }

        // Sort by severity
        const order = { high: 0, medium: 1, low: 2 };
        findings.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));

        return { findings, meta: { samplesAnalyzed: current.length, baselineSamples: baseline.length, scanTime: new Date() } };
    }

    async _getMetrics(from, to) {
        return Metric.find({
            siteId: this.siteId,
            timestamp: { $gte: new Date(from), $lte: new Date(to) }
        }).lean();
    }

    async _getSlowestPages() {
        return Metric.aggregate([
            { $match: { siteId: this.siteId, timestamp: { $gte: new Date(Date.now() - 24 * 3600000) }, lcp: { $ne: null } } },
            { $group: { _id: '$url', avgLcp: { $avg: '$lcp' }, count: { $sum: 1 } } },
            { $sort: { avgLcp: -1 } },
            { $limit: 5 }
        ]);
    }

    async _getErrorStats() {
        const since = new Date(Date.now() - 24 * 3600000);
        const pipeline = [
            { $match: { siteId: this.siteId, timestamp: { $gte: since } } },
            { $group: { _id: '$severity', count: { $sum: 1 } } }
        ];
        const result = await JsError.aggregate(pipeline);
        const stats = { total: 0, critical: 0, warning: 0, info: 0 };
        result.forEach(r => { stats[r._id] = r.count; stats.total += r.count; });
        const lastHour = new Date(Date.now() - 3600000);
        const recentCount = await JsError.countDocuments({ siteId: this.siteId, timestamp: { $gte: lastHour } });
        stats.rate = +(recentCount / 60).toFixed(1);
        return stats;
    }

    _p75(arr) {
        const sorted = arr.filter(v => v != null).sort((a, b) => a - b);
        if (!sorted.length) return null;
        return sorted[Math.ceil(sorted.length * 0.75) - 1];
    }

    _formatVal(val, unit) {
        if (unit === 'ms') return val >= 1000 ? (val / 1000).toFixed(1) + 's' : Math.round(val) + 'ms';
        return val.toFixed(3);
    }
}

module.exports = PerformanceAnalyzer;
