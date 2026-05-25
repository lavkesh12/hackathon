const mongoose = require('mongoose');

const metricSchema = new mongoose.Schema({
    siteId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true },
    url: { type: String, required: true },
    // Core Web Vitals
    lcp: { type: Number, default: null },
    fcp: { type: Number, default: null },
    cls: { type: Number, default: null },
    inp: { type: Number, default: null },
    ttfb: { type: Number, default: null },
    fid: { type: Number, default: null },
    // Page load
    domLoad: { type: Number, default: null },
    windowLoad: { type: Number, default: null },
    // Resource info
    resourceCount: { type: Number, default: 0 },
    transferSize: { type: Number, default: 0 },
    // Context
    userAgent: { type: String },
    connection: { type: String },
    deviceType: { type: String, enum: ['desktop', 'mobile', 'tablet'], default: 'desktop' },
    viewport: { width: Number, height: Number },
    timestamp: { type: Date, default: Date.now, index: true }
}, {
    timestamps: true
});

// Compound index for fast queries
metricSchema.index({ siteId: 1, timestamp: -1 });
metricSchema.index({ siteId: 1, url: 1, timestamp: -1 });

module.exports = mongoose.model('Metric', metricSchema);
