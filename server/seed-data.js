require('dotenv').config();
const mongoose = require('mongoose');
const Metric = require('./models/Metric');
const JsError = require('./models/Error');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/perfpilot';

async function seed() {
    try {
        console.log('[Seed] Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('[Seed] Connected to MongoDB');

        // Clear existing data
        console.log('[Seed] Cleaning existing metrics and errors...');
        await Metric.deleteMany({});
        await JsError.deleteMany({});

        const now = Date.now();
        const metrics = [];
        const errors = [];

        const urls = [
            '/',
            '/products',
            '/checkout',
            '/blog',
            '/pricing',
            '/about'
        ];

        const sites = [
            { id: 'default', lcpRange: [1200, 2400], clsRange: [0.01, 0.08], inpRange: [70, 150], errorCount: 25 },
            { id: 'e-commerce-prod', lcpRange: [1400, 2000], clsRange: [0.18, 0.35], inpRange: [80, 180], errorCount: 15 },
            { id: 'blog-wordpress', lcpRange: [3200, 5500], clsRange: [0.05, 0.15], inpRange: [350, 600], errorCount: 65 }
        ];

        console.log('[Seed] Generating metrics for multiple sites...');
        
        for (const site of sites) {
            const intervals = 48 * 4; // 192 intervals (48 hours)
            
            for (let i = intervals; i >= 0; i--) {
                const timestamp = new Date(now - i * 15 * 60 * 1000);
                const views = Math.floor(Math.random() * 2) + 1; // 1-2 views per interval
                
                for (let j = 0; j < views; j++) {
                    const url = urls[Math.floor(Math.random() * urls.length)];
                    const isRecentCheckout = (i < 24) && (url === '/checkout') && (site.id === 'default');
                    
                    let lcp, fcp, cls, inp, ttfb, fid;
                    
                    if (isRecentCheckout) {
                        lcp = 4200 + Math.random() * 1500;
                        fcp = 2500 + Math.random() * 800;
                        cls = 0.28 + Math.random() * 0.15;
                        inp = 450 + Math.random() * 150;
                        ttfb = 1100 + Math.random() * 400;
                        fid = 120 + Math.random() * 80;
                    } else {
                        lcp = site.lcpRange[0] + Math.random() * (site.lcpRange[1] - site.lcpRange[0]);
                        fcp = lcp * 0.6 + Math.random() * 300;
                        cls = site.clsRange[0] + Math.random() * (site.clsRange[1] - site.clsRange[0]);
                        inp = site.inpRange[0] + Math.random() * (site.inpRange[1] - site.inpRange[0]);
                        ttfb = fcp * 0.3 + Math.random() * 150;
                        fid = inp * 0.15 + Math.random() * 10;
                    }

                    metrics.push({
                        siteId: site.id,
                        sessionId: 'sess-' + Math.random().toString(36).substring(2, 10),
                        url,
                        lcp,
                        fcp,
                        cls,
                        inp,
                        ttfb,
                        fid,
                        domLoad: fcp + 300 + Math.random() * 400,
                        windowLoad: lcp + 200 + Math.random() * 500,
                        resourceCount: 20 + Math.floor(Math.random() * 40),
                        transferSize: 500000 + Math.floor(Math.random() * 1500000),
                        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        connection: '4g',
                        deviceType: Math.random() > 0.4 ? 'desktop' : 'mobile',
                        viewport: { width: 1920, height: 1080 },
                        timestamp
                    });
                }
            }

            // Generate JS Errors for this site
            const errorTemplates = [
                { message: 'TypeError: Cannot read properties of undefined (reading "map")', source: '/js/products-bundle.js', lineno: 42, colno: 1812, severity: 'critical' },
                { message: 'ReferenceError: Stripe is not defined', source: '/checkout', lineno: 115, colno: 8, severity: 'critical' },
                { message: 'Error: Failed to fetch pricing data from API', source: '/js/main.js', lineno: 208, colno: 45, severity: 'warning' },
                { message: 'Script error: Failed to load Google Tag Manager', source: 'external', lineno: 0, colno: 0, severity: 'warning' },
                { message: 'Warning: React key prop is missing in product grid item', source: '/js/react.production.min.js', lineno: 18, colno: 994, severity: 'info' }
            ];

            for (let i = 0; i < site.errorCount; i++) {
                const timeDiff = Math.random() * 24; // last 24h
                const timestamp = new Date(now - timeDiff * 3600 * 1000);
                const template = errorTemplates[Math.floor(Math.random() * errorTemplates.length)];
                
                errors.push({
                    siteId: site.id,
                    sessionId: 'sess-' + Math.random().toString(36).substring(2, 10),
                    url: urls[Math.floor(Math.random() * urls.length)],
                    message: template.message,
                    source: template.source,
                    lineno: template.lineno,
                    colno: template.colno,
                    stack: `${template.message}\n    at HTMLButtonElement.onclick (${template.source}:${template.lineno}:${template.colno})`,
                    severity: template.severity,
                    count: Math.floor(Math.random() * 4) + 1,
                    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    timestamp
                });
            }
        }

        await Metric.insertMany(metrics);
        console.log(`[Seed] Seeded total of ${metrics.length} metrics across all sites`);

        await JsError.insertMany(errors);
        console.log(`[Seed] Seeded total of ${errors.length} error instances across all sites`);

        console.log('[Seed] Seeding completed successfully!');
        process.exit(0);
    } catch (err) {
        console.error('[Seed] Error during seeding:', err);
        process.exit(1);
    }
}

seed();
