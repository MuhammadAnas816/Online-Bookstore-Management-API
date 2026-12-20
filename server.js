const path = require('node:path');
const dotenv = require('dotenv');
const express = require('express');
const mongoose = require('mongoose');

const requestLogger = require('./middleware/logger');
const { securityHeaders, corsMiddleware, createRateLimiter } = require('./middleware/security');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const buildOpenApiSpec = require('./openapi');
const booksRouter = require('./routes/books');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const publicDir = path.join(__dirname, 'public');

// Trust reverse proxy headers (Railway / Vercel) for accurate client IP rate limiting
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Cached connection promise so serverless environments reuse connections
let connectionPromise = null;

/**
 * Connects to MongoDB using MONGODB_URI from environment variables.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<username>') || uri.includes('<password>')) {
    const err = new Error(
      'MONGODB_URI is not configured. Set a valid MongoDB connection string in your .env file or deployment environment variables.'
    );
    err.statusCode = 503;
    err.error = 'Service Unavailable';
    throw err;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 5000,
      })
      .then((conn) => {
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
};

const apiOverview = {
  success: true,
  name: 'Online Bookstore Management API',
  version: '2.1.0',
  features: [
    'Full RESTful CRUD (GET, POST, PUT, PATCH, DELETE)',
    'MongoDB Aggregation Analytics (/api/books/stats & /api/books/genres)',
    'Full-text keyword search, filtering, sorting & pagination',
    'Bulk insert (/api/books/bulk) & RFC 4180 CSV export (/api/books/export/csv)',
    'Interactive Web Dashboard (/) & OpenAPI 3.0 Explorer (/api/docs)',
    'Request tracing (X-Request-Id), security headers, CORS & rate limiting',
  ],
  endpoints: {
    dashboard: 'GET / (browser)',
    apiOverview: 'GET /api',
    docs: 'GET /api/docs',
    openApiSpec: 'GET /api/openapi.json',
    health: 'GET /api/health',
    stats: 'GET /api/books/stats',
    genres: 'GET /api/books/genres',
    exportCsv: 'GET /api/books/export/csv',
    bulkCreate: 'POST /api/books/bulk',
    listBooks: 'GET /api/books?q=&author=&genre=&inStock=&minPrice=&maxPrice=&sort=&page=1&limit=10',
    getBook: 'GET /api/books/:id',
    createBook: 'POST /api/books',
    updateBook: 'PUT /api/books/:id',
    patchBook: 'PATCH /api/books/:id',
    deleteBook: 'DELETE /api/books/:id',
  },
};

// Core middleware
app.use(requestLogger);
app.use(securityHeaders);
app.use(corsMiddleware);
app.use(express.json({ limit: '1mb' }));

// Content-negotiated root: Interactive Dashboard for browsers, JSON overview for API clients
app.get('/', (req, res) => {
  const accept = req.headers.accept || '';
  if (accept.includes('text/html') && !req.query.format) {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  return res.status(200).json(apiOverview);
});

// Explicit JSON API overview
app.get('/api', (_req, res) => {
  res.status(200).json(apiOverview);
});

// Dynamic OpenAPI 3.0 spec & interactive API Explorer
app.get('/api/openapi.json', (req, res) => {
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  res.status(200).json(buildOpenApiSpec(`${protocol}://${host}`));
});

app.get('/api/docs', (_req, res) => {
  res.sendFile(path.join(publicDir, 'docs.html'));
});

// Serve crisp SVG favicon to keep server logs free of /favicon.ico 404 noise
app.get('/favicon.ico', (_req, res) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res
    .status(200)
    .send(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#fff">B</text></svg>'
    );
});

// Serve static files from public/
app.use(express.static(publicDir, { index: false }));

// Health check endpoint with system diagnostics
app.get('/api/health', (_req, res) => {
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const memory = process.memoryUsage();
  res.status(200).json({
    success: true,
    status: 'ok',
    version: '2.1.0',
    database: stateMap[mongoose.connection.readyState] || 'unknown',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Number((memory.rss / (1024 * 1024)).toFixed(1)),
    nodeVersion: process.version,
    timestamp: new Date().toISOString(),
  });
});

// Rate limiter for /api/books (120 requests/min per IP)
const booksRateLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

// Ensure DB connection before handling /api/books requests
app.use('/api/books', booksRateLimiter, async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// API Routes
app.use('/api/books', booksRouter);

// Error Handling Middleware
app.use(notFoundHandler);
app.use(errorHandler);

// Start HTTP server only when executed directly (not when imported by Vercel or tests)
const startServer = async () => {
  try {
    await connectDB();
  } catch (err) {
    console.warn(`Warning: ${err.message}`);
    console.warn('Server will start, but /api/books requests require a valid MongoDB connection.');
  }

  const server = app.listen(PORT, () => {
    console.log(`Server v2.1.0 running on http://localhost:${PORT}`);
  });

  // Graceful shutdown for zero-downtime cloud redeploys (Railway / Docker / Kubernetes)
  const shutdown = (signal) => {
    console.log(`Received ${signal}. Closing HTTP server and MongoDB connection...`);
    server.close(async () => {
      try {
        await mongoose.connection.close();
        console.log('MongoDB connection closed cleanly.');
      } catch (err) {
        console.error('Error closing MongoDB connection:', err.message);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
};

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.connectDB = connectDB;
