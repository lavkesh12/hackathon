// ===== Fix Recommendation Database =====

const metricFixes = {
    lcp: {
        poor: `Suggested Fixes for LCP:

1. Optimize the Largest Contentful Paint element:
   - If it's an image, convert to WebP/AVIF and add srcset
   - Add preload hint: &lt;link rel="preload" as="image" href="..."&gt;
   - Ensure the image has explicit width/height

2. Reduce server response time (TTFB):
   - Enable server-side caching
   - Use a CDN for static assets
   - Optimize database queries

3. Remove render-blocking resources:
   - Defer non-critical CSS/JS
   - Inline critical CSS

Estimated improvement: 30-60% LCP reduction`,
        'needs-improvement': `Tips to push LCP into the "Good" range:

1. Preload the LCP resource in &lt;head&gt;
2. Set fetchpriority="high" on the LCP element
3. Avoid lazy-loading above-the-fold images
4. Minimize CSS that blocks rendering

Estimated improvement: 15-30% LCP reduction`
    },
    fcp: {
        poor: `Suggested Fixes for FCP:

1. Eliminate render-blocking resources:
   - Move non-critical &lt;script&gt; tags to bottom or add defer
   - Inline critical CSS, lazy-load the rest

2. Reduce server response time:
   - Enable compression (gzip/brotli)
   - Use HTTP/2 or HTTP/3

3. Minimize main-thread work:
   - Reduce JavaScript execution time
   - Break up long tasks

Estimated improvement: 30-50% FCP reduction`,
        'needs-improvement': `Tips to improve FCP:

1. Enable text compression on the server
2. Preconnect to required origins
3. Minify CSS and remove unused styles

Estimated improvement: 15-25% FCP reduction`
    },
    cls: {
        poor: `Suggested Fixes for CLS:

1. Set explicit dimensions on images/videos:
   &lt;img width="800" height="600" src="..." /&gt;

2. Reserve space for dynamic content:
   .ad-slot { min-height: 250px; aspect-ratio: 300/250; }

3. Avoid inserting content above existing content
4. Use CSS contain for complex layouts:
   .widget { contain: layout; }

Estimated improvement: 60-80% CLS reduction`,
        'needs-improvement': `Tips to reduce CLS:

1. Add width/height to all images and iframes
2. Preload web fonts to avoid FOIT/FOUT
3. Use transform animations instead of layout-triggering properties

Estimated improvement: 20-40% CLS reduction`
    },
    inp: {
        poor: `Suggested Fixes for INP:

1. Break up long tasks using yield patterns:
   async function processItems(items) {
     for (const item of items) {
       process(item);
       await new Promise(r => setTimeout(r, 0)); // yield
     }
   }

2. Reduce JavaScript bundle size:
   - Code-split with dynamic imports
   - Tree-shake unused dependencies

3. Use web workers for heavy computation
4. Virtualize long lists with react-window/react-virtuoso

Estimated improvement: 40-70% INP reduction`,
        'needs-improvement': `Tips to improve INP:

1. Debounce expensive event handlers
2. Use requestAnimationFrame for visual updates
3. Reduce DOM size (target &lt;1500 nodes)

Estimated improvement: 15-30% INP reduction`
    },
    ttfb: {
        poor: `Suggested Fixes for TTFB:

1. Use a CDN to serve content closer to users
2. Optimize server-side rendering:
   - Cache rendered HTML
   - Use streaming SSR

3. Optimize database queries:
   - Add indexes for slow queries
   - Use connection pooling

4. Enable HTTP/2 with server push

Estimated improvement: 40-60% TTFB reduction`,
        'needs-improvement': `Tips to improve TTFB:

1. Enable server-side caching (Redis/Memcached)
2. Reduce redirects
3. Use Early Hints (HTTP 103)

Estimated improvement: 15-30% TTFB reduction`
    },
    fid: {
        poor: `Suggested Fixes for FID:

1. Reduce JavaScript execution time
2. Break up long tasks
3. Use a web worker for non-UI work
4. Minimize third-party script impact

Estimated improvement: 30-50% FID reduction`,
        'needs-improvement': `Tips to improve FID:

1. Defer non-essential third-party scripts
2. Minimize polyfills
3. Use code splitting

Estimated improvement: 15-25% FID reduction`
    }
};

module.exports = {
    getForMetric(metric, level, currentVal) {
        return metricFixes[metric]?.[level] || `Review ${metric.toUpperCase()} optimization best practices for your framework.`;
    },

    getForRegression(metric, baseline, current) {
        const change = ((current - baseline) / baseline * 100).toFixed(1);
        return `Regression Analysis for ${metric.toUpperCase()}:

Baseline: ${baseline.toFixed(1)} → Current: ${current.toFixed(1)} (+${change}%)

1. Check recent deployments — correlate the regression with code changes
2. Review git commits in the timeframe of the regression
3. Check for new third-party scripts or resources added
4. Look for changes in server infrastructure or CDN config
5. Run a Lighthouse audit on the affected pages

${metricFixes[metric]?.['needs-improvement'] || 'Apply standard optimization techniques.'}`;
    },

    getForSlowPage(url, avgLcp) {
        return `Page-Level Optimization for ${url}:

Average LCP: ${(avgLcp / 1000).toFixed(1)}s

1. Run Lighthouse on this specific URL
2. Check the LCP element — is it an image, text block, or video?
3. Audit third-party scripts loaded on this page
4. Check for unnecessary JavaScript execution
5. Verify server response time for this route
6. Consider pre-rendering or SSG for this page

${metricFixes.lcp.poor}`;
    },

    getForErrors(stats) {
        return `Error Reduction Strategy:

Total: ${stats.total} | Critical: ${stats.critical} | Rate: ${stats.rate}/min

1. Prioritize critical errors (TypeError, ReferenceError, etc.)
2. Add null checks and optional chaining for undefined property access
3. Implement error boundaries in React/Vue components
4. Add retry logic with exponential backoff for network requests
5. Set up Sentry or similar for production error tracking
6. Add input validation at API boundaries
7. Review and fix unhandled promise rejections

Target: Reduce critical errors to &lt;10/day`;
    }
};
