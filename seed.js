const mongoose = require('mongoose');
const Metric = require('./server/models/Metric');
const JsError = require('./server/models/Error');
require('dotenv').config();

const SITES = ['default', 'e-commerce-prod', 'blog-wordpress'];
const URLS = {
    'default': ['/', '/about', '/contact'],
    'e-commerce-prod': ['/', '/product/123', '/checkout', '/cart'],
    'blog-wordpress': ['/', '/post/how-to-optimize', '/author/admin']
};

const NOW = Date.now();
const ONE_HOUR = 60 * 60 * 1000;
const ONE_DAY = 24 * ONE_HOUR;

function rand(min, max) {
    return Math.random() * (max - min) + min;
}

function generateMetrics() {
    const metrics = [];
    for (const site of SITES) {
        // Generate ~100 metrics per site over the last 24 hours
        for (let i = 0; i < 100; i++) {
            const timeOffset = rand(0, ONE_DAY);
            const url = URLS[site][Math.floor(Math.random() * URLS[site].length)];
            
            // Realistic web vitals
            let lcp = rand(800, 3500); // 0.8s to 3.5s
            let fcp = lcp * 0.6;
            let cls = rand(0, 0.4); // 0 to 0.4
            let inp = rand(20, 300);
            
            if (url.includes('checkout') || url.includes('product')) {
                lcp += rand(1000, 2000); // Slower on ecommerce pages
            }

            metrics.push({
                siteId: site,
                sessionId: 'session-' + Math.floor(Math.random() * 100000),
                url: url,
                lcp: lcp,
                fcp: fcp,
                cls: cls,
                inp: inp,
                ttfb: rand(100, 600),
                fid: rand(10, 50),
                domLoad: rand(500, 1500),
                windowLoad: rand(1000, 4000),
                resourceCount: Math.floor(rand(20, 100)),
                transferSize: rand(500000, 3000000), // 500kb to 3MB
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                deviceType: Math.random() > 0.5 ? 'desktop' : 'mobile',
                timestamp: new Date(NOW - timeOffset)
            });
        }
    }
    return metrics;
}

function generateErrors() {
    const errors = [];
    const messages = [
        { msg: 'Uncaught TypeError: Cannot read properties of undefined (reading "stripe")', sev: 'critical' },
        { msg: 'ReferenceError: React is not defined', sev: 'critical' },
        { msg: 'NetworkError when attempting to fetch resource.', sev: 'warning' },
        { msg: 'Unhandled Promise Rejection: AbortError', sev: 'info' }
    ];

    for (const site of SITES) {
        for (let i = 0; i < 30; i++) {
            const timeOffset = rand(0, ONE_DAY);
            const url = URLS[site][Math.floor(Math.random() * URLS[site].length)];
            const errTpl = messages[Math.floor(Math.random() * messages.length)];

            errors.push({
                siteId: site,
                sessionId: 'session-' + Math.floor(Math.random() * 100000),
                url: url,
                message: errTpl.msg,
                source: 'app.js',
                lineno: Math.floor(rand(10, 500)),
                colno: Math.floor(rand(1, 100)),
                severity: errTpl.sev,
                count: Math.floor(rand(1, 15)),
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                timestamp: new Date(NOW - timeOffset)
            });
        }
    }
    return errors;
}

async function seed() {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/perfpilot');
        console.log('Connected to MongoDB.');

        console.log('Clearing old data...');
        await Metric.deleteMany({});
        await JsError.deleteMany({});

        console.log('Inserting mock metrics...');
        const metrics = generateMetrics();
        await Metric.insertMany(metrics);
        console.log(`Inserted ${metrics.length} metrics.`);

        console.log('Inserting mock errors...');
        const errors = generateErrors();
        await JsError.insertMany(errors);
        console.log(`Inserted ${errors.length} errors.`);

        console.log('Seeding complete!');
        process.exit(0);
    } catch (err) {
        console.error('Seeding error:', err);
        process.exit(1);
    }
}

seed();
