const express = require('express');
const router = express.Router();
const JsError = require('../models/Error');

// POST /api/errors — Receive errors from SDK
router.post('/', async (req, res) => {
    try {
        const errors = Array.isArray(req.body) ? req.body : [req.body];
        const docs = errors.map(e => ({
            siteId: e.siteId || 'default',
            sessionId: e.sessionId || 'unknown',
            url: e.url || '/',
            message: e.message || 'Unknown error',
            source: e.source || 'unknown',
            lineno: e.lineno || 0,
            colno: e.colno || 0,
            stack: e.stack || '',
            severity: classifySeverity(e.message || ''),
            userAgent: e.userAgent || req.headers['user-agent'],
            timestamp: e.timestamp ? new Date(e.timestamp) : new Date()
        }));

        const saved = await JsError.insertMany(docs);
        const { broadcast } = require('../websocket');
        broadcast({ type: 'new-errors', data: saved });

        res.status(201).json({ success: true, count: saved.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/errors — List errors
router.get('/', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const hours = parseInt(req.query.hours) || 24;
        const since = new Date(Date.now() - hours * 3600000);
        const filter = req.query.severity;

        const match = { siteId, timestamp: { $gte: since } };
        if (filter && filter !== 'all') match.severity = filter;

        // Group by message to deduplicate
        const pipeline = [
            { $match: match },
            { $group: {
                _id: '$message',
                source: { $first: '$source' },
                severity: { $first: '$severity' },
                count: { $sum: 1 },
                lastSeen: { $max: '$timestamp' },
                stack: { $first: '$stack' }
            }},
            { $sort: { count: -1 } },
            { $limit: 50 }
        ];

        const errors = await JsError.aggregate(pipeline);
        res.json(errors.map(e => ({
            message: e._id,
            source: e.source,
            severity: e.severity,
            count: e.count,
            lastSeen: e.lastSeen,
            stack: e.stack
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/errors/stats — Error summary stats
router.get('/stats', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const since = new Date(Date.now() - 24 * 3600000);

        const pipeline = [
            { $match: { siteId, timestamp: { $gte: since } } },
            { $group: { _id: '$severity', count: { $sum: 1 } } }
        ];

        const result = await JsError.aggregate(pipeline);
        const stats = { total: 0, critical: 0, warning: 0, info: 0 };
        result.forEach(r => { stats[r._id] = r.count; stats.total += r.count; });

        // Error rate (per minute, last hour)
        const lastHour = new Date(Date.now() - 3600000);
        const recentCount = await JsError.countDocuments({ siteId, timestamp: { $gte: lastHour } });
        stats.rate = +(recentCount / 60).toFixed(1);

        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/errors/frequency — Error frequency over time
router.get('/frequency', async (req, res) => {
    try {
        const siteId = req.query.siteId || 'default';
        const since = new Date(Date.now() - 24 * 3600000);

        const pipeline = [
            { $match: { siteId, timestamp: { $gte: since } } },
            { $group: {
                _id: {
                    hour: { $toDate: { $subtract: [{ $toLong: '$timestamp' }, { $mod: [{ $toLong: '$timestamp' }, 3600000] }] } },
                    severity: '$severity'
                },
                count: { $sum: 1 }
            }},
            { $sort: { '_id.hour': 1 } }
        ];

        const data = await JsError.aggregate(pipeline);
        const hours = {};
        data.forEach(d => {
            const key = d._id.hour.toISOString();
            if (!hours[key]) hours[key] = { critical: 0, warning: 0, info: 0 };
            hours[key][d._id.severity] = d.count;
        });

        const labels = Object.keys(hours).sort();
        res.json({
            labels,
            critical: labels.map(l => hours[l].critical),
            warning: labels.map(l => hours[l].warning),
            info: labels.map(l => hours[l].info)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

function classifySeverity(message) {
    const msg = message.toLowerCase();
    if (msg.includes('typeerror') || msg.includes('referenceerror') || msg.includes('rangeerror') || msg.includes('syntaxerror') || msg.includes('stack size')) {
        return 'critical';
    }
    if (msg.includes('unhandled') || msg.includes('network') || msg.includes('failed to fetch') || msg.includes('timeout') || msg.includes('resizeobserver')) {
        return 'warning';
    }
    return 'info';
}

module.exports = router;
