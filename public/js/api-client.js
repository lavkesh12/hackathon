/* =========================================================
   api-client.js — PerfPilot Real API Client
   ========================================================= */

const API = {
    BASE: '',          // same-origin — Express serves both API and static
    siteId: 'default',

    /* ── private helpers ─────────────────────────────────── */

    async _fetch(url) {
        try {
            const res = await fetch(`${this.BASE}${url}`);
            if (!res.ok) {
                const text = await res.text();
                throw new Error(`API ${res.status}: ${text}`);
            }
            return await res.json();
        } catch (err) {
            console.error('[API] GET failed:', url, err);
            throw err;
        }
    },

    async _post(url, body = {}) {
        try {
            const res = await fetch(`${this.BASE}${url}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            if (!res.ok) {
                const text = await res.text();
                throw new Error(`API ${res.status}: ${text}`);
            }
            return await res.json();
        } catch (err) {
            console.error('[API] POST failed:', url, err);
            throw err;
        }
    },

    /* ── Metrics ─────────────────────────────────────────── */

    async getSummary(hours = 24) {
        return this._fetch(
            `/api/metrics/summary?siteId=${encodeURIComponent(this.siteId)}&hours=${hours}`
        );
    },

    async getTimeline(hours = 24) {
        return this._fetch(
            `/api/metrics/timeline?siteId=${encodeURIComponent(this.siteId)}&hours=${hours}`
        );
    },

    async getVitals() {
        return this._fetch(
            `/api/metrics/vitals?siteId=${encodeURIComponent(this.siteId)}`
        );
    },

    async getPages() {
        return this._fetch(
            `/api/metrics/pages?siteId=${encodeURIComponent(this.siteId)}`
        );
    },

    /* ── Errors ──────────────────────────────────────────── */

    async getErrors(severity = 'all') {
        return this._fetch(
            `/api/errors?siteId=${encodeURIComponent(this.siteId)}&severity=${severity}`
        );
    },

    async getErrorStats() {
        return this._fetch(
            `/api/errors/stats?siteId=${encodeURIComponent(this.siteId)}`
        );
    },

    async getErrorFrequency() {
        return this._fetch(
            `/api/errors/frequency?siteId=${encodeURIComponent(this.siteId)}`
        );
    },

    /* ── Sites & Comparison ───────────────────────────────── */

    async getSites() {
        return this._fetch('/api/metrics/sites');
    },

    async getComparison() {
        return this._fetch('/api/metrics/comparison');
    },

    /* ── Agent ───────────────────────────────────────────── */

    async runAgentScan() {
        return this._post('/api/agent/scan', { siteId: this.siteId });
    },

    async getAlerts() {
        return this._fetch(
            `/api/agent/alerts?siteId=${encodeURIComponent(this.siteId)}`
        );
    },

    /* ── Synthetic Testing ───────────────────────────────── */

    async runSyntheticScan(url) {
        return this._post('/api/synthetic/analyze', { url });
    },

    /* ── WebSocket ───────────────────────────────────────── */

    connectWebSocket() {
        const proto = location.protocol === 'https:' ? 'wss' : 'ws';
        const wsUrl = `${proto}://${location.host}`;
        let ws;

        function connect() {
            ws = new WebSocket(wsUrl);

            ws.addEventListener('open', () => {
                console.log('[WS] Connected');
            });

            ws.addEventListener('close', () => {
                console.warn('[WS] Disconnected — reconnecting in 3 s');
                setTimeout(connect, 3000);
            });

            ws.addEventListener('error', (err) => {
                console.error('[WS] Error:', err);
                ws.close();
            });
        }

        connect();

        // Return a proxy so callers always reference the latest socket
        const proxy = {
            get socket() { return ws; },
            addEventListener(type, handler) {
                // Re-attach on every reconnect is handled by the caller
                // For simplicity, attach to current and keep reference
                ws.addEventListener(type, handler);
            },
            send(data) {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(data);
                }
            }
        };

        // Store reference so reconnect can re-wire listeners
        this._ws = ws;
        this._wsConnect = connect;

        return ws;
    }
};
