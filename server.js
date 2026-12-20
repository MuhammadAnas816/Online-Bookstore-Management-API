const dotenv = require('dotenv');
const express = require('express');
const mongoose = require('mongoose');

const requestLogger = require('./middleware/logger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const booksRouter = require('./routes/books');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Cached connection promise so serverless environments (e.g., Vercel) reuse connections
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

// Core middleware
app.use(requestLogger);
app.use(express.json());

// Root endpoint — API overview
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    name: 'Online Bookstore Management API',
    version: '1.0.0',
    endpoints: {
      health: 'GET /api/health',
      listBooks: 'GET /api/books',
      searchBooks: 'GET /api/books?author=xyz&genre=abc&page=1&limit=10',
      getBook: 'GET /api/books/:id',
      createBook: 'POST /api/books',
      updateBook: 'PUT /api/books/:id',
      deleteBook: 'DELETE /api/books/:id',
    },
  });
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    success: true,
    status: 'ok',
    database: stateMap[mongoose.connection.readyState] || 'unknown',
    timestamp: new Date().toISOString(),
  });
});

// Ensure database connection before handling /api/books requests (essential for Vercel serverless)
app.use('/api/books', async (_req, _res, next) => {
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

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.connectDB = connectDB;
