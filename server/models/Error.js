const mongoose = require('mongoose');

const errorSchema = new mongoose.Schema({
    siteId: { type: String, required: true, index: true },
    sessionId: { type: String },
    url: { type: String, required: true },
    message: { type: String, required: true },
    source: { type: String },
    lineno: { type: Number },
    colno: { type: Number },
    stack: { type: String },
    severity: { type: String, enum: ['critical', 'warning', 'info'], default: 'warning' },
    count: { type: Number, default: 1 },
    userAgent: { type: String },
    timestamp: { type: Date, default: Date.now, index: true }
}, {
    timestamps: true
});

errorSchema.index({ siteId: 1, timestamp: -1 });
errorSchema.index({ siteId: 1, message: 1 });

module.exports = mongoose.model('JsError', errorSchema);
