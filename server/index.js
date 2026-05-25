require('dotenv').config();

const express = require('express');
const http = require('http');
const path = require('path');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const websocket = require('./websocket');

const app = express();
const server = http.createServer(app);

// ---------------------
// Security & Middleware
// ---------------------
app.use(helmet({
    contentSecurityPolicy: false
}));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Rate limiting: 200 requests per 15 minutes on API routes
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' }
});
app.use('/api', apiLimiter);

// ---------------------
// Static Files
// ---------------------
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/sdk', express.static(path.join(__dirname, '..', 'sdk')));

// ---------------------
// API Routes
// ---------------------
app.use('/api/metrics', require('./routes/metrics'));
app.use('/api/errors', require('./routes/errors'));
app.use('/api/agent', require('./routes/agent'));
app.use('/api/synthetic', require('./routes/synthetic'));

// ---------------------
// MongoDB Connection
// ---------------------
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/perfpilot';

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('[DB] Connected to MongoDB');
    })
    .catch((err) => {
        console.error('[DB] MongoDB connection error:', err.message);
        process.exit(1);
    });

mongoose.connection.on('error', (err) => {
    console.error('[DB] MongoDB error:', err.message);
});

mongoose.connection.on('disconnected', () => {
    console.warn('[DB] MongoDB disconnected. Attempting to reconnect...');
});

mongoose.connection.on('reconnected', () => {
    console.log('[DB] MongoDB reconnected');
});

// ---------------------
// WebSocket Init
// ---------------------
websocket.init(server);

// ---------------------
// Start Server
// ---------------------
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`[Server] PerfPilot running at http://localhost:${PORT}`);
    console.log(`[Server] WebSocket available at ws://localhost:${PORT}`);
    console.log(`[Server] API endpoints: /api/metrics, /api/errors, /api/agent`);
});
