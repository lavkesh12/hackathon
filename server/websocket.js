const WebSocket = require('ws');

let wss = null;
const clients = new Set();

function init(server) {
    wss = new WebSocket.Server({ server });

    wss.on('connection', (ws, req) => {
        clients.add(ws);
        const ip = req.socket.remoteAddress;
        console.log(`[WS] Client connected (${clients.size} total) from ${ip}`);

        // Send welcome message
        ws.send(JSON.stringify({
            type: 'connected',
            message: 'Connected to PerfPilot real-time feed',
            timestamp: new Date().toISOString()
        }));

        // Mark alive for heartbeat
        ws.isAlive = true;
        ws.on('pong', () => {
            ws.isAlive = true;
        });

        ws.on('close', () => {
            clients.delete(ws);
            console.log(`[WS] Client disconnected (${clients.size} remaining)`);
        });

        ws.on('error', (err) => {
            console.error('[WS] Client error:', err.message);
            clients.delete(ws);
        });
    });

    // Heartbeat ping/pong every 30 seconds
    const heartbeat = setInterval(() => {
        wss.clients.forEach((ws) => {
            if (!ws.isAlive) {
                clients.delete(ws);
                return ws.terminate();
            }
            ws.isAlive = false;
            ws.ping();
        });
    }, 30000);

    wss.on('close', () => {
        clearInterval(heartbeat);
    });

    console.log('[WS] WebSocket server initialized');
    return wss;
}

function broadcast(data) {
    if (!wss) return;

    const payload = JSON.stringify(data);
    clients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(payload);
        }
    });
}

module.exports = { init, broadcast };
