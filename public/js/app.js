/* =========================================================
   app.js — PerfPilot Dashboard Application
   ========================================================= */

document.addEventListener('DOMContentLoaded', async () => {
    initNavigation();
    initTimeRange();
    initRefresh();
    initSiteSelect();
    await loadSites();
    loadDashboard();
    updateAlertBadge();
    connectLiveUpdates();
});

/* ── Globals ─────────────────────────────────────────────── */
let currentHours = 24;
let currentSection = 'dashboard';

/* ── Value Formatting Helpers ────────────────────────────── */

function fmtMs(value) {
    if (value == null || isNaN(value)) return '--';
    const n = Number(value);
    return n >= 1000 ? (n / 1000).toFixed(1) + 's' : Math.round(n) + 'ms';
}

function fmtCLS(value) {
    if (value == null || isNaN(value)) return '--';
    return Number(value).toFixed(2);
}

function fmtINP(value) {
    if (value == null || isNaN(value)) return '--';
    return Math.round(Number(value)) + 'ms';
}

function statusClass(status) {
    if (!status) return '';
    const s = status.toLowerCase().replace(/[\s_]/g, '-');
    if (s === 'good') return 'good';
    if (s === 'needs-improvement') return 'needs-improvement';
    if (s === 'poor') return 'poor';
    return '';
}

function statusLabel(status) {
    if (!status) return '--';
    return status.replace(/-/g, ' ').replace(/_/g, ' ');
}

/* ── Navigation ──────────────────────────────────────────── */

function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.content-section');
    const titles = {
        dashboard: ['Dashboard', 'Real-time performance overview'],
        vitals: ['Web Vitals', 'Core Web Vitals breakdown'],
        errors: ['JS Errors', 'JavaScript error tracking'],
        agent: ['AI Agent', 'AI-powered performance analysis'],
        synthetic: ['Test URL', 'Live Synthetic PageSpeed Analysis'],
        comparison: ['Multi-Site Comparison', 'Compare performance and error metrics side-by-side'],
        alerts: ['Alerts', 'Alerts & notifications']
    };

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const section = item.dataset.section;
            if (!section) return;

            navItems.forEach(n => n.classList.remove('active'));
            item.classList.add('active');

            sections.forEach(s => s.classList.remove('active'));
            const target = document.getElementById('section-' + section);
            if (target) target.classList.add('active');

            currentSection = section;
            const [title, subtitle] = titles[section] || [section, ''];
            document.getElementById('page-title').textContent = title;
            document.getElementById('page-subtitle').textContent = subtitle;

            // Load section data lazily
            if (section === 'vitals') loadVitalsSection();
            else if (section === 'errors') loadErrorsSection();
            else if (section === 'agent') loadAgentSection();
            else if (section === 'comparison') loadComparisonSection();
            else if (section === 'synthetic') loadSyntheticSection();
            else if (section === 'alerts') loadAlertsSection();

            // Close mobile sidebar
            document.getElementById('sidebar').classList.remove('open');
        });
    });

    // Mobile menu toggle
    const toggle = document.getElementById('menu-toggle');
    toggle.addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });
}

/* ── Time Range ──────────────────────────────────────────── */

function initTimeRange() {
    const selector = document.getElementById('time-range-selector');
    selector.addEventListener('click', (e) => {
        const btn = e.target.closest('.tr-btn');
        if (!btn) return;

        selector.querySelectorAll('.tr-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        currentHours = parseInt(btn.dataset.hours, 10);
        loadDashboard();
    });
}

/* ── Refresh ─────────────────────────────────────────────── */

function initRefresh() {
    const btn = document.getElementById('refresh-btn');
    btn.addEventListener('click', triggerSectionReload);
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
   ═══════════════════════════════════════════════════════════ */

async function loadDashboard() {
    try {
        const summary = await API.getSummary(currentHours);

        // Check if we have data
        if (!summary || summary.count === 0) {
            showNoDataState();
            return;
        }

        // Perf score ring
        const score = summary.perfScore || 0;
        Charts.drawPerfRing('perf-ring', score);
        document.getElementById('perf-score-value').textContent = score;

        // LCP card
        const lcpVal = summary.lcp ? summary.lcp.value : null;
        document.getElementById('lcp-value').textContent = fmtMs(lcpVal);
        setStatusBadge('lcp-status', summary.lcp ? summary.lcp.status : null);

        // CLS card
        const clsVal = summary.cls ? summary.cls.value : null;
        document.getElementById('cls-value').textContent = fmtCLS(clsVal);
        setStatusBadge('cls-status', summary.cls ? summary.cls.status : null);

        // INP card
        const inpVal = summary.inp ? summary.inp.value : null;
        document.getElementById('fid-value').textContent = fmtINP(inpVal);
        setStatusBadge('fid-status', summary.inp ? summary.inp.status : null);

        // Errors card
        const errCount = summary.errorCount != null ? summary.errorCount : (summary.errors != null ? summary.errors : '--');
        document.getElementById('error-count').textContent = errCount;

    } catch (err) {
        console.error('[Dashboard] Summary failed:', err);
    }

    // Timeline
    try {
        const timeline = await API.getTimeline(currentHours);
        if (timeline && timeline.labels && timeline.labels.length) {
            Charts.renderTimeline('timeline-chart', timeline);
        }
    } catch (err) {
        console.error('[Dashboard] Timeline failed:', err);
    }

    // CLS distribution
    Charts.renderCLSChart('cls-chart');

    // Slowest pages
    try {
        const pages = await API.getPages();
        renderSlowestPages(pages);
    } catch (err) {
        console.error('[Dashboard] Pages failed:', err);
    }

    // Mini insights (hardcoded tips)
    renderMiniInsights();
}

function setStatusBadge(elementId, status) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.className = 'status-badge ' + statusClass(status);
    el.textContent = statusLabel(status);
}

function showNoDataState() {
    const section = document.getElementById('section-dashboard');
    section.innerHTML = `
        <div class="no-data-state">
            <div class="no-data-icon">📊</div>
            <h3>No metrics collected yet</h3>
            <p>Add the PerfPilot SDK to your website to start monitoring performance metrics in real time.</p>
            <div class="sdk-code">
                <pre>&lt;script&gt;
  window.PerfPilotConfig = {
    siteId: 'default',
    endpoint: '${location.origin}',
    debug: true
  };
&lt;/script&gt;
&lt;script src="${location.origin}/sdk/perfpilot-sdk.js" defer&gt;&lt;/script&gt;</pre>
            </div>
        </div>
    `;
}

function renderSlowestPages(pages) {
    const container = document.getElementById('slowest-pages');
    if (!container) return;

    if (!pages || !pages.length) {
        container.innerHTML = '<p style="color:var(--text-muted);font-size:0.82rem;">No page data yet.</p>';
        return;
    }

    container.innerHTML = pages.slice(0, 6).map((p, i) => `
        <div class="page-row">
            <span class="page-rank">${i + 1}</span>
            <div class="page-info">
                <div class="page-name">${escHtml(p.path || p.name || '/')}</div>
            </div>
            <div class="page-bar-wrap">
                <div class="page-bar" style="width:${p.bar || 0}%;background:${p.color || 'var(--accent)'}"></div>
            </div>
            <span class="page-time">${fmtMs(p.loadTime)}</span>
        </div>
    `).join('');
}

function renderMiniInsights() {
    const container = document.getElementById('agent-insights-mini');
    if (!container) return;

    const tips = [
        { level: 'warning', title: 'Large images detected', desc: 'Consider using WebP or AVIF for hero images to reduce LCP.' },
        { level: 'critical', title: 'Render-blocking JS', desc: 'Move third-party scripts to async loading to improve FCP.' },
        { level: 'success', title: 'Good CLS score', desc: 'Layout shifts are minimal. Keep setting explicit image dimensions.' },
        { level: 'warning', title: 'TTFB above 600ms', desc: 'Consider adding a CDN or enabling server-side caching.' }
    ];

    container.innerHTML = tips.map(t => `
        <div class="insight-item ${t.level}">
            <h4>${escHtml(t.title)}</h4>
            <p>${escHtml(t.desc)}</p>
        </div>
    `).join('');
}

/* ═══════════════════════════════════════════════════════════
   WEB VITALS
   ═══════════════════════════════════════════════════════════ */

async function loadVitalsSection() {
    const grid = document.getElementById('vitals-grid');
    if (!grid) return;

    try {
        const vitals = await API.getVitals();

        if (!vitals || !vitals.length) {
            grid.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-muted);">
                    <p>No vitals data collected yet. Metrics will appear once the SDK reports data.</p>
                </div>`;
            return;
        }

        grid.innerHTML = vitals.map(v => {
            const val = v.name === 'CLS' ? fmtCLS(v.value) : fmtMs(v.value);
            const pct = v.percentile || Math.min(100, Math.max(0, (v.value / (v.poor || 1)) * 100));
            const barColor = statusClass(v.status) === 'good' ? 'var(--green)'
                : statusClass(v.status) === 'needs-improvement' ? 'var(--yellow)'
                : statusClass(v.status) === 'poor' ? 'var(--red)' : 'var(--accent)';

            return `
            <div class="vital-card">
                <div class="vital-name">${escHtml(v.name)}</div>
                <div class="vital-value" style="color:${barColor}">${val}</div>
                <div class="vital-thresholds">
                    ${v.good != null ? `<span class="threshold-label">Good ≤ ${v.name === 'CLS' ? v.good : fmtMs(v.good)}</span>` : ''}
                    ${v.poor != null ? `<span class="threshold-label">Poor ≥ ${v.name === 'CLS' ? v.poor : fmtMs(v.poor)}</span>` : ''}
                </div>
                <div class="vital-progress">
                    <div class="vital-progress-bar" style="width:${Math.min(pct, 100)}%;background:${barColor}"></div>
                </div>
                <div style="margin-top:8px;">
                    <span class="status-badge ${statusClass(v.status)}">${statusLabel(v.status)}</span>
                </div>
            </div>`;
        }).join('');

        // Trend chart — try to build from timeline data
        try {
            const timeline = await API.getTimeline(currentHours);
            if (timeline && timeline.labels && timeline.labels.length) {
                Charts.renderVitalsTrend('vitals-trend-chart', {
                    labels: timeline.labels,
                    lcp: timeline.lcp || [],
                    cls: timeline.cls || [],
                    inp: timeline.inp || []
                });
            }
        } catch (_) {}

    } catch (err) {
        console.error('[Vitals] Load failed:', err);
        grid.innerHTML = '<p style="color:var(--text-muted);padding:20px;">Failed to load vitals.</p>';
    }
}

/* ═══════════════════════════════════════════════════════════
   JS ERRORS
   ═══════════════════════════════════════════════════════════ */

async function loadErrorsSection() {
    // Stats
    try {
        const stats = await API.getErrorStats();
        const summary = document.getElementById('errors-summary');
        if (summary && stats) {
            summary.innerHTML = [
                { label: 'Total Errors', value: stats.total ?? 0 },
                { label: 'Critical', value: stats.critical ?? 0 },
                { label: 'Warnings', value: stats.warnings ?? stats.warning ?? 0 },
                { label: 'Error Rate', value: stats.rate != null ? stats.rate + '%' : '0%' }
            ].map(s => `
                <div class="error-stat-card">
                    <div class="stat-value">${s.value}</div>
                    <div class="stat-label">${s.label}</div>
                </div>
            `).join('');
        }
    } catch (err) {
        console.error('[Errors] Stats failed:', err);
    }

    // Error list
    await loadErrorTable('all');

    // Wire filter buttons
    document.querySelectorAll('.error-filters .filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.error-filters .filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadErrorTable(btn.dataset.severity);
        });
    });

    // Frequency chart
    try {
        const freq = await API.getErrorFrequency();
        if (freq && freq.labels) {
            Charts.renderErrorFreq('error-freq-chart', freq);
        }
    } catch (err) {
        console.error('[Errors] Frequency chart failed:', err);
    }
}

async function loadErrorTable(severity = 'all') {
    const tbody = document.getElementById('error-table-body');
    if (!tbody) return;

    try {
        const errors = await API.getErrors(severity);
        if (!errors || !errors.length) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No errors found.</td></tr>`;
            return;
        }

        tbody.innerHTML = errors.map(e => {
            const sev = (e.severity || 'info').toLowerCase();
            const lastSeen = e.lastSeen ? timeAgo(new Date(e.lastSeen)) : '--';
            const sparkId = 'spark-' + Math.random().toString(36).slice(2, 8);
            return `
                <tr>
                    <td><span class="severity-badge ${sev}">${sev}</span></td>
                    <td style="color:var(--text-primary);max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(e.message || '')}</td>
                    <td>${escHtml(e.source || '--')}</td>
                    <td style="font-family:'JetBrains Mono',monospace;">${e.count ?? '--'}</td>
                    <td style="font-size:0.75rem;color:var(--text-muted);">${lastSeen}</td>
                    <td class="sparkline-cell"><canvas id="${sparkId}" width="60" height="24"></canvas></td>
                </tr>`;
        }).join('');

        // Draw sparklines
        errors.forEach((e, i) => {
            if (e.trend && e.trend.length) {
                const rows = tbody.querySelectorAll('tr');
                const canvas = rows[i]?.querySelector('canvas');
                if (canvas) Charts.drawSparkline(canvas, e.trend, '#6366f1');
            }
        });
    } catch (err) {
        console.error('[Errors] Table load failed:', err);
    }
}

/* ═══════════════════════════════════════════════════════════
   AI AGENT
   ═══════════════════════════════════════════════════════════ */

async function loadAgentSection() {
    const resultsDiv = document.getElementById('agent-results');
    const scanBtn = document.getElementById('run-scan-btn');
    if (!scanBtn) return;

    // Remove old listeners by cloning
    const newBtn = scanBtn.cloneNode(true);
    scanBtn.parentNode.replaceChild(newBtn, scanBtn);

    newBtn.addEventListener('click', async () => {
        newBtn.disabled = true;
        newBtn.textContent = '⏳ Scanning…';

        resultsDiv.innerHTML = `
            <div class="scan-progress" style="grid-column:1/-1;">
                <div class="scan-spinner"></div>
                <p>Running AI performance analysis…</p>
            </div>`;

        try {
            const result = await API.runAgentScan();
            const items = result.findings || result.results || result.recommendations || [];

            if (!Array.isArray(items) || !items.length) {
                resultsDiv.innerHTML = '<p style="color:var(--text-muted);padding:20px;text-align:center;">No recommendations at this time.</p>';
            } else {
                resultsDiv.innerHTML = items.map(card => {
                    const sev = (card.severity || 'info').toLowerCase();
                    return `
                    <div class="agent-result-card">
                        <div class="result-header">
                            <span class="severity-badge ${sev}">${sev}</span>
                            <span class="result-title">${escHtml(card.title || '')}</span>
                        </div>
                        <div class="result-body">${card.body || card.description || ''}</div>
                        ${card.fix ? `
                        <div class="fix-box">
                            <div class="fix-label">Suggested Fix</div>
                            <pre>${escHtml(card.fix)}</pre>
                        </div>` : ''}
                    </div>`;
                }).join('');
            }
        } catch (err) {
            console.error('[Agent] Scan failed:', err);
            resultsDiv.innerHTML = `<p style="color:var(--red);padding:20px;text-align:center;">Scan failed — ${escHtml(err.message)}</p>`;
        }

        newBtn.disabled = false;
        newBtn.textContent = '▶ Run Full Scan';
    });
}

/* ═══════════════════════════════════════════════════════════
   ALERTS
   ═══════════════════════════════════════════════════════════ */

async function loadAlertsSection() {
    const list = document.getElementById('alerts-list');
    if (!list) return;

    try {
        const alerts = await API.getAlerts();

        if (!alerts || !alerts.length) {
            list.innerHTML = '<p style="color:var(--text-muted);padding:20px;text-align:center;">No alerts at this time.</p>';
            return;
        }

        const iconMap = {
            critical: { cls: 'alert-red', icon: '🔴' },
            warning: { cls: 'alert-yellow', icon: '🟡' },
            success: { cls: 'alert-green', icon: '🟢' },
            info: { cls: 'alert-purple', icon: '🔵' }
        };

        list.innerHTML = alerts.map(a => {
            const level = (a.severity || a.level || 'info').toLowerCase();
            const mapping = iconMap[level] || iconMap.info;
            const time = a.time || a.timestamp || a.createdAt || '';
            return `
            <div class="alert-card">
                <div class="alert-icon ${mapping.cls}">${mapping.icon}</div>
                <div class="alert-body">
                    <div class="alert-title">${escHtml(a.title || '')}</div>
                    <div class="alert-desc">${escHtml(a.description || a.desc || a.message || '')}</div>
                    ${time ? `<div class="alert-time">${typeof time === 'string' ? escHtml(time) : timeAgo(new Date(time))}</div>` : ''}
                </div>
            </div>`;
        }).join('');

        // Update badge
        const badge = document.getElementById('alert-badge');
        if (badge) badge.textContent = alerts.length;

    } catch (err) {
        console.error('[Alerts] Load failed:', err);
        list.innerHTML = '<p style="color:var(--text-muted);padding:20px;">Failed to load alerts.</p>';
    }
}

/* ═══════════════════════════════════════════════════════════
   LIVE UPDATES (WebSocket)
   ═══════════════════════════════════════════════════════════ */

function connectLiveUpdates() {
    try {
        const ws = API.connectWebSocket();
        if (!ws) return;

        ws.addEventListener('message', (event) => {
            let msg;
            try { msg = JSON.parse(event.data); } catch (_) { return; }

            if (msg.type === 'new-metrics' || msg.type === 'metrics') {
                // Silently refresh dashboard cards
                refreshDashboardCards();
            }

            if (msg.type === 'new-errors' || msg.type === 'errors') {
                const countEl = document.getElementById('error-count');
                if (countEl && msg.count != null) {
                    countEl.textContent = msg.count;
                }
            }
        });
    } catch (err) {
        console.warn('[WS] Could not connect:', err);
    }
}

async function refreshDashboardCards() {
    try {
        const summary = await API.getSummary(currentHours);
        if (!summary || summary.count === 0) return;

        Charts.drawPerfRing('perf-ring', summary.perfScore || 0);
        document.getElementById('perf-score-value').textContent = summary.perfScore || 0;

        document.getElementById('lcp-value').textContent = fmtMs(summary.lcp ? summary.lcp.value : null);
        setStatusBadge('lcp-status', summary.lcp ? summary.lcp.status : null);

        document.getElementById('cls-value').textContent = fmtCLS(summary.cls ? summary.cls.value : null);
        setStatusBadge('cls-status', summary.cls ? summary.cls.status : null);

        document.getElementById('fid-value').textContent = fmtINP(summary.inp ? summary.inp.value : null);
        setStatusBadge('fid-status', summary.inp ? summary.inp.status : null);
    } catch (_) { /* quiet refresh */ }
}

/* ── Utility ─────────────────────────────────────────────── */

function escHtml(str) {
    if (!str) return '';
    const el = document.createElement('span');
    el.textContent = str;
    return el.innerHTML;
}

function timeAgo(date) {
    if (!(date instanceof Date) || isNaN(date)) return '--';
    const secs = Math.floor((Date.now() - date.getTime()) / 1000);
    if (secs < 60) return secs + 's ago';
    if (secs < 3600) return Math.floor(secs / 60) + 'm ago';
    if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
    return Math.floor(secs / 86400) + 'd ago';
}

/* ═══════════════════════════════════════════════════════════
   COMPARISON
   ═══════════════════════════════════════════════════════════ */

async function loadComparisonSection() {
    const tbody = document.getElementById('comparison-table-body');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:24px;"><div class="scan-spinner" style="margin:0 auto 12px;"></div>Loading comparison data...</td></tr>`;

    try {
        const data = await API.getComparison();
        if (!data || !data.length) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">No comparison data available.</td></tr>`;
            return;
        }

        tbody.innerHTML = data.map(site => {
            const lcpStr = site.lcp ? fmtMs(site.lcp) : '--';
            const clsStr = site.cls != null ? site.cls.toFixed(3) : '--';
            const inpStr = site.inp ? fmtINP(site.inp) : '--';
            
            // Determine score class
            let scoreClass = 'poor';
            if (site.perfScore >= 90) scoreClass = 'good';
            else if (site.perfScore >= 50) scoreClass = 'needs-improvement';

            return `
                <tr>
                    <td style="font-weight:600;color:var(--accent);">${escHtml(site.siteId)}</td>
                    <td>
                        <span class="status-badge ${scoreClass}" style="font-family:'JetBrains Mono',monospace;font-weight:700;">
                            ${site.perfScore}
                        </span>
                    </td>
                    <td style="font-family:'JetBrains Mono',monospace;">${lcpStr}</td>
                    <td style="font-family:'JetBrains Mono',monospace;">${clsStr}</td>
                    <td style="font-family:'JetBrains Mono',monospace;">${inpStr}</td>
                    <td style="font-family:'JetBrains Mono',monospace;color:var(--red);">${site.errorCount ?? 0}</td>
                    <td style="font-family:'JetBrains Mono',monospace;color:var(--text-muted);">${site.samples ?? 0}</td>
                </tr>
            `;
        }).join('');

        // Extract labels and charts data
        const labels = data.map(d => d.siteId === 'default' ? 'Default Site' : d.siteId);
        const scores = data.map(d => d.perfScore);
        const lcps = data.map(d => d.lcp || 0);
        const inps = data.map(d => d.inp || 0);

        // Render charts
        Charts.renderComparisonScoreChart('comparison-score-chart', labels, scores);
        Charts.renderComparisonVitalsChart('comparison-vitals-chart', labels, lcps, inps);

    } catch (err) {
        console.error('[Comparison] Load failed:', err);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--red);padding:24px;">Failed to load comparison data.</td></tr>`;
    }
}

/* ── Multi-Site Helpers ──────────────────────────────────── */

/* ═══════════════════════════════════════════════════════════
   SYNTHETIC TESTING
   ═══════════════════════════════════════════════════════════ */

function loadSyntheticSection() {
    const btn = document.getElementById('synthetic-scan-btn');
    const input = document.getElementById('synthetic-url-input');
    const loading = document.getElementById('synthetic-loading');
    const results = document.getElementById('synthetic-results');
    const metricsCards = document.getElementById('synthetic-metrics-cards');
    const aiResponse = document.getElementById('synthetic-ai-response');

    if (btn.hasAttribute('data-bound')) return;
    btn.setAttribute('data-bound', 'true');

    btn.addEventListener('click', async () => {
        let url = input.value.trim();
        if (!url) {
            alert('Please enter a URL');
            return;
        }
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            url = 'https://' + url;
        }

        btn.disabled = true;
        input.disabled = true;
        results.style.display = 'none';
        loading.style.display = 'block';

        try {
            const data = await API.runSyntheticScan(url);
            loading.style.display = 'none';
            results.style.display = 'block';

            metricsCards.innerHTML = ''; // Removed metrics cards for Raw HTML Scanner

            if (data.aiRecommendation) {
                aiResponse.innerHTML = `<div style="padding:16px; background:var(--bg-card-alt); border-radius:8px;"><pre style="white-space: pre-wrap; font-family: 'Inter', sans-serif; color:var(--text-primary); font-size:15px; line-height:1.6;">${escHtml(data.aiRecommendation)}</pre></div>`;
            } else {
                aiResponse.innerHTML = '<p>No AI recommendations generated.</p>';
            }

        } catch (err) {
            loading.style.display = 'none';
            alert('Failed to scan URL: ' + err.message);
        } finally {
            btn.disabled = false;
            input.disabled = false;
        }
    });
}

async function loadSites() {
    try {
        const sites = await API.getSites();
        const select = document.getElementById('site-select');
        if (!select) return;
        
        const currentSelected = select.value;
        select.innerHTML = '';
        
        sites.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s;
            opt.textContent = s === 'default' ? 'Default Site' : s;
            select.appendChild(opt);
        });
        
        if (sites.includes(currentSelected)) {
            select.value = currentSelected;
        } else {
            select.value = sites[0] || 'default';
        }
        API.siteId = select.value;
    } catch (err) {
        console.error('[App] Failed to load sites:', err);
    }
}

function initSiteSelect() {
    const select = document.getElementById('site-select');
    if (!select) return;
    
    select.addEventListener('change', () => {
        API.siteId = select.value;
        triggerSectionReload();
    });
}

async function triggerSectionReload() {
    const btn = document.getElementById('refresh-btn');
    if (btn) btn.classList.add('spinning');
    
    try {
        if (currentSection === 'dashboard') await loadDashboard();
        else if (currentSection === 'vitals') await loadVitalsSection();
        else if (currentSection === 'errors') await loadErrorsSection();
        else if (currentSection === 'agent') await loadAgentSection();
        else if (currentSection === 'alerts') await loadAlertsSection();
        else if (currentSection === 'comparison') await loadComparisonSection();
    } catch (_) {}
    
    await updateAlertBadge();
    
    if (btn) setTimeout(() => btn.classList.remove('spinning'), 600);
}

async function updateAlertBadge() {
    try {
        const alerts = await API.getAlerts();
        const badge = document.getElementById('alert-badge');
        if (badge) {
            if (alerts && alerts.length > 0) {
                badge.textContent = alerts.length;
                badge.style.display = 'inline-block';
            } else {
                badge.textContent = '0';
                badge.style.display = 'none';
            }
        }
    } catch (_) {}
}
