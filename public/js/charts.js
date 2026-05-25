/* =========================================================
   charts.js — PerfPilot Chart Helpers  (Chart.js 4)
   ========================================================= */

const Charts = {

    instances: {},

    /* ── Shared options (dark theme) ─────────────────────── */
    commonOptions: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 600, easing: 'easeOutQuart' },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: 'rgba(18,19,35,0.95)',
                borderColor: 'rgba(99,102,241,0.3)',
                borderWidth: 1,
                titleFont: { family: 'Inter', size: 12, weight: '600' },
                bodyFont: { family: 'JetBrains Mono', size: 11 },
                padding: 10,
                cornerRadius: 8,
                displayColors: true,
                boxPadding: 4
            }
        },
        scales: {
            x: {
                grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
                ticks: { color: '#64748b', font: { family: 'Inter', size: 11 } }
            },
            y: {
                grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
                ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 11 } }
            }
        }
    },

    /* ── Helpers ──────────────────────────────────────────── */

    destroy(name) {
        if (this.instances[name]) {
            this.instances[name].destroy();
            delete this.instances[name];
        }
    },

    _mergeOpts(overrides = {}) {
        return JSON.parse(JSON.stringify({ ...this.commonOptions, ...overrides }));
    },

    /* ── Performance Ring (canvas 2D) ────────────────────── */

    drawPerfRing(canvasId, score) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const size = canvas.parentElement.offsetWidth || 120;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        canvas.style.width = size + 'px';
        canvas.style.height = size + 'px';
        ctx.scale(dpr, dpr);

        const cx = size / 2;
        const cy = size / 2;
        const radius = (size / 2) - 12;
        const lineWidth = 8;
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + (2 * Math.PI * (score / 100));

        // Determine color
        let color;
        if (score >= 90) color = '#10b981';
        else if (score >= 50) color = '#f59e0b';
        else color = '#ef4444';

        ctx.clearRect(0, 0, size, size);

        // Glow
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;

        // Track
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Progress
        ctx.beginPath();
        ctx.arc(cx, cy, radius, startAngle, endAngle);
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();

        // Score text
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `700 ${size * 0.28}px "JetBrains Mono"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(score, cx, cy);
    },

    /* ── Performance Timeline (line chart) ───────────────── */

    renderTimeline(canvasId, data) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const opts = this._mergeOpts();
        opts.plugins.legend = { display: false };
        opts.interaction = { mode: 'index', intersect: false };

        this.instances[canvasId] = new Chart(canvas, {
            type: 'line',
            data: {
                labels: data.labels || [],
                datasets: [
                    {
                        label: 'LCP',
                        data: data.lcp || [],
                        borderColor: '#6366f1',
                        backgroundColor: 'rgba(99,102,241,0.08)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2
                    },
                    {
                        label: 'FCP',
                        data: data.fcp || [],
                        borderColor: '#22d3ee',
                        backgroundColor: 'rgba(34,211,238,0.06)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2
                    },
                    {
                        label: 'TTFB',
                        data: data.ttfb || [],
                        borderColor: '#f59e0b',
                        backgroundColor: 'transparent',
                        fill: false,
                        borderDash: [6, 3],
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2
                    }
                ]
            },
            options: opts
        });
    },

    /* ── CLS Distribution (doughnut) ─────────────────────── */

    renderCLSChart(canvasId, data) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const labels = (data && data.labels) || ['Good', 'Needs Improvement', 'Poor'];
        const values = (data && data.values) || [72, 21, 7];
        const colors = (data && data.colors) || ['#10b981', '#f59e0b', '#ef4444'];

        this.instances[canvasId] = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors,
                    borderColor: 'transparent',
                    borderWidth: 0,
                    hoverOffset: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '72%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: '#94a3b8',
                            font: { family: 'Inter', size: 11 },
                            padding: 14,
                            usePointStyle: true,
                            pointStyleWidth: 8
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(18,19,35,0.95)',
                        borderColor: 'rgba(99,102,241,0.3)',
                        borderWidth: 1,
                        titleFont: { family: 'Inter', size: 12, weight: '600' },
                        bodyFont: { family: 'JetBrains Mono', size: 11 },
                        padding: 10,
                        cornerRadius: 8
                    }
                }
            }
        });
    },

    /* ── Vitals Trend (multi-line) ───────────────────────── */

    renderVitalsTrend(canvasId, data) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const opts = this._mergeOpts();
        opts.plugins.legend = {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
                color: '#94a3b8',
                font: { family: 'Inter', size: 11 },
                padding: 16,
                usePointStyle: true,
                pointStyleWidth: 8
            }
        };
        opts.interaction = { mode: 'index', intersect: false };

        this.instances[canvasId] = new Chart(canvas, {
            type: 'line',
            data: {
                labels: data.labels || [],
                datasets: [
                    {
                        label: 'LCP',
                        data: data.lcp || [],
                        borderColor: '#6366f1',
                        backgroundColor: 'transparent',
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2
                    },
                    {
                        label: 'CLS',
                        data: data.cls || [],
                        borderColor: '#10b981',
                        backgroundColor: 'transparent',
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2,
                        yAxisID: 'yCls'
                    },
                    {
                        label: 'INP',
                        data: data.inp || [],
                        borderColor: '#a78bfa',
                        backgroundColor: 'transparent',
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        borderWidth: 2
                    }
                ]
            },
            options: {
                ...opts,
                scales: {
                    ...opts.scales,
                    yCls: {
                        type: 'linear',
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 11 } }
                    }
                }
            }
        });
    },

    /* ── Error Frequency (stacked bar) ───────────────────── */

    renderErrorFreq(canvasId, data) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const opts = this._mergeOpts();
        opts.scales.x.stacked = true;
        opts.scales.y.stacked = true;
        opts.plugins.legend = {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
                color: '#94a3b8',
                font: { family: 'Inter', size: 11 },
                padding: 14,
                usePointStyle: true,
                pointStyleWidth: 8
            }
        };

        this.instances[canvasId] = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: data.labels || [],
                datasets: [
                    {
                        label: 'Critical',
                        data: data.critical || [],
                        backgroundColor: '#ef4444',
                        borderRadius: 3
                    },
                    {
                        label: 'Warning',
                        data: data.warning || [],
                        backgroundColor: '#f59e0b',
                        borderRadius: 3
                    },
                    {
                        label: 'Info',
                        data: data.info || [],
                        backgroundColor: '#6366f1',
                        borderRadius: 3
                    }
                ]
            },
            options: opts
        });
    },

    /* ── Sparkline (tiny canvas) ─────────────────────────── */

    drawSparkline(canvas, dataArray, color = '#6366f1') {
        if (!canvas || !dataArray || !dataArray.length) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width || 60;
        const h = canvas.height || 24;
        ctx.clearRect(0, 0, w, h);

        const max = Math.max(...dataArray);
        const min = Math.min(...dataArray);
        const range = max - min || 1;
        const step = w / (dataArray.length - 1);

        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';

        dataArray.forEach((val, i) => {
            const x = i * step;
            const y = h - ((val - min) / range) * (h - 4) - 2;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });

        ctx.stroke();
    },

    /* ── Comparison Charts ───────────────────────────────── */

    renderComparisonScoreChart(canvasId, labels, data) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const opts = this._mergeOpts();
        opts.plugins.legend = { display: false };

        this.instances[canvasId] = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Perf Score',
                    data,
                    backgroundColor: data.map(score => score >= 90 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444'),
                    borderRadius: 6,
                    barThickness: 32
                }]
            },
            options: {
                ...opts,
                scales: {
                    ...opts.scales,
                    y: {
                        ...opts.scales.y,
                        min: 0,
                        max: 100
                    }
                }
            }
        });
    },

    renderComparisonVitalsChart(canvasId, labels, lcpData, inpData) {
        this.destroy(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const opts = this._mergeOpts();
        opts.plugins.legend = {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
                color: '#94a3b8',
                font: { family: 'Inter', size: 11 },
                usePointStyle: true,
                pointStyleWidth: 8
            }
        };

        this.instances[canvasId] = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'LCP (ms)',
                        data: lcpData,
                        backgroundColor: '#6366f1',
                        borderRadius: 4
                    },
                    {
                        label: 'INP (ms)',
                        data: inpData,
                        backgroundColor: '#a78bfa',
                        borderRadius: 4
                    }
                ]
            },
            options: opts
        });
    }
};
