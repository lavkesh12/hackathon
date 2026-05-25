(function () {
    'use strict';

    // ---- Configuration ----
    var config = window.PerfPilotConfig || {};
    var siteId = config.siteId || 'default';
    var endpoint = config.endpoint || '';
    var metricsUrl = endpoint + '/api/metrics';
    var errorsUrl = endpoint + '/api/errors';
    var debug = !!config.debug;

    // ---- Session ----
    var sessionId = 'pp-' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);

    // ---- Device Detection ----
    function getDeviceType() {
        var w = window.innerWidth || document.documentElement.clientWidth || 0;
        if (w < 768) return 'mobile';
        if (w < 1024) return 'tablet';
        return 'desktop';
    }

    // ---- Logger ----
    function log() {
        if (debug) {
            var args = Array.prototype.slice.call(arguments);
            args.unshift('[PerfPilot]');
            console.log.apply(console, args);
        }
    }

    // ---- Vitals Storage ----
    var vitals = {
        lcp: null,
        fcp: null,
        cls: 0,
        inp: null,
        fid: null,
        ttfb: null,
        domLoad: null,
        windowLoad: null
    };
    var clsValue = 0;
    var inpMax = 0;
    var metricsSent = false;

    // ---- PerformanceObserver: LCP ----
    try {
        var lcpObserver = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            if (entries.length > 0) {
                var last = entries[entries.length - 1];
                vitals.lcp = Math.round(last.startTime);
                log('LCP:', vitals.lcp + 'ms');
            }
        });
        lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (e) {
        log('LCP observer not supported');
    }

    // ---- PerformanceObserver: FCP ----
    try {
        var fcpObserver = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            for (var i = 0; i < entries.length; i++) {
                if (entries[i].name === 'first-contentful-paint') {
                    vitals.fcp = Math.round(entries[i].startTime);
                    log('FCP:', vitals.fcp + 'ms');
                    break;
                }
            }
        });
        fcpObserver.observe({ type: 'paint', buffered: true });
    } catch (e) {
        log('FCP observer not supported');
    }

    // ---- PerformanceObserver: CLS ----
    try {
        var clsObserver = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            for (var i = 0; i < entries.length; i++) {
                if (!entries[i].hadRecentInput) {
                    clsValue += entries[i].value;
                }
            }
            vitals.cls = +clsValue.toFixed(4);
            log('CLS:', vitals.cls);
        });
        clsObserver.observe({ type: 'layout-shift', buffered: true });
    } catch (e) {
        log('CLS observer not supported');
    }

    // ---- PerformanceObserver: INP (Event Timing) ----
    try {
        var inpObserver = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            for (var i = 0; i < entries.length; i++) {
                var duration = entries[i].duration;
                if (duration > inpMax) {
                    inpMax = duration;
                    vitals.inp = Math.round(inpMax);
                    log('INP:', vitals.inp + 'ms');
                }
            }
        });
        inpObserver.observe({ type: 'event', buffered: true });
    } catch (e) {
        log('INP observer not supported');
    }

    // ---- PerformanceObserver: FID ----
    try {
        var fidObserver = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            if (entries.length > 0) {
                vitals.fid = Math.round(entries[0].processingStart - entries[0].startTime);
                log('FID:', vitals.fid + 'ms');
            }
        });
        fidObserver.observe({ type: 'first-input', buffered: true });
    } catch (e) {
        log('FID observer not supported');
    }

    // ---- Navigation Timing: TTFB, domLoad, windowLoad ----
    function captureNavTiming() {
        try {
            var entries = performance.getEntriesByType('navigation');
            if (entries && entries.length > 0) {
                var nav = entries[0];
                vitals.ttfb = Math.round(nav.responseStart - nav.requestStart);
                vitals.domLoad = Math.round(nav.domContentLoadedEventEnd - nav.startTime);
                vitals.windowLoad = Math.round(nav.loadEventEnd - nav.startTime);
                log('TTFB:', vitals.ttfb + 'ms', 'domLoad:', vitals.domLoad + 'ms', 'windowLoad:', vitals.windowLoad + 'ms');
            }
        } catch (e) {
            log('Navigation timing not available');
        }
    }

    // ---- Get Resource Info ----
    function getResourceInfo() {
        try {
            var resources = performance.getEntriesByType('resource');
            var totalTransfer = 0;
            for (var i = 0; i < resources.length; i++) {
                totalTransfer += resources[i].transferSize || 0;
            }
            return { resourceCount: resources.length, transferSize: totalTransfer };
        } catch (e) {
            return { resourceCount: 0, transferSize: 0 };
        }
    }

    // ---- Get Connection Info ----
    function getConnection() {
        try {
            var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if (conn) return conn.effectiveType || conn.type || 'unknown';
        } catch (e) { }
        return 'unknown';
    }

    // ---- Send Metrics ----
    function sendMetrics() {
        captureNavTiming();

        var resourceInfo = getResourceInfo();
        var payload = {
            siteId: siteId,
            sessionId: sessionId,
            url: window.location.href,
            lcp: vitals.lcp,
            fcp: vitals.fcp,
            cls: vitals.cls,
            inp: vitals.inp,
            fid: vitals.fid,
            ttfb: vitals.ttfb,
            domLoad: vitals.domLoad,
            windowLoad: vitals.windowLoad,
            resourceCount: resourceInfo.resourceCount,
            transferSize: resourceInfo.transferSize,
            userAgent: navigator.userAgent,
            connection: getConnection(),
            deviceType: getDeviceType(),
            viewport: {
                width: window.innerWidth || 0,
                height: window.innerHeight || 0
            },
            timestamp: new Date().toISOString()
        };

        log('Sending metrics:', payload);

        try {
            fetch(metricsUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true
            }).then(function (resp) {
                log('Metrics sent, status:', resp.status);
            }).catch(function (err) {
                log('Metrics send error:', err.message);
            });
        } catch (e) {
            log('Metrics fetch failed:', e.message);
        }

        metricsSent = true;
    }

    // ---- Send Error ----
    function sendError(errorData) {
        var payload = {
            siteId: siteId,
            sessionId: sessionId,
            url: window.location.href,
            message: errorData.message || 'Unknown error',
            source: errorData.source || '',
            lineno: errorData.lineno || 0,
            colno: errorData.colno || 0,
            stack: errorData.stack || '',
            severity: errorData.severity || 'warning',
            userAgent: navigator.userAgent,
            timestamp: new Date().toISOString()
        };

        log('Sending error:', payload);

        try {
            fetch(errorsUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true
            }).then(function (resp) {
                log('Error sent, status:', resp.status);
            }).catch(function (err) {
                log('Error send failed:', err.message);
            });
        } catch (e) {
            log('Error fetch failed:', e.message);
        }
    }

    // ---- Error Listeners ----
    window.addEventListener('error', function (event) {
        sendError({
            message: event.message || 'Script error',
            source: event.filename || '',
            lineno: event.lineno || 0,
            colno: event.colno || 0,
            stack: (event.error && event.error.stack) ? event.error.stack : '',
            severity: 'critical'
        });
    });

    window.addEventListener('unhandledrejection', function (event) {
        var reason = event.reason;
        var message = 'Unhandled Promise Rejection';
        var stack = '';
        if (reason) {
            message = reason.message || String(reason);
            stack = reason.stack || '';
        }
        sendError({
            message: message,
            source: 'promise',
            lineno: 0,
            colno: 0,
            stack: stack,
            severity: 'critical'
        });
    });

    // ---- Batch Timer: send metrics every 10 seconds ----
    var batchInterval = setInterval(function () {
        // Only send if we have at least one meaningful vital
        if (vitals.lcp !== null || vitals.fcp !== null || vitals.ttfb !== null) {
            sendMetrics();
        }
    }, 10000);

    // ---- Also send on page unload ----
    window.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden' && !metricsSent) {
            sendMetrics();
        }
    });

    window.addEventListener('pagehide', function () {
        if (!metricsSent) {
            sendMetrics();
        }
    });

    log('SDK initialized | siteId:', siteId, '| sessionId:', sessionId);
})();
