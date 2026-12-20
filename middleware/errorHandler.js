/**
 * 404 Not Found handler for unmatched routes.
 */
const notFoundHandler = (req, res, _next) => {
  res.status(404).json({
    success: false,
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} does not exist`,
  });
};

/**
 * Global error handling middleware.
 * Catches validation errors, invalid ObjectIds, malformed JSON, and database errors.
 */
const errorHandler = (err, _req, res, _next) => {
  // Handle malformed JSON request bodies
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'Invalid JSON payload in request body',
    });
  }

  // Handle Mongoose invalid ObjectId / cast errors
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: `Invalid ${err.path}: "${err.value}"`,
    });
  }

  // Handle Mongoose schema validation errors
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      message: 'One or more fields failed validation',
      details,
    });
  }

  // Handle MongoDB duplicate key errors
  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {}).join(', ');
    return res.status(400).json({
      success: false,
      error: 'Duplicate Key Error',
      message: `A record with that ${fields || 'value'} already exists`,
    });
  }

  // Handle MongoDB connection errors
  if (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoNotConnectedError'
  ) {
    return res.status(503).json({
      success: false,
      error: 'Service Unavailable',
      message: 'Database connection is unavailable. Please try again later.',
    });
  }

  const statusCode = err.statusCode || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    console.error('[Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    error: err.error || (isServerError ? 'Internal Server Error' : 'Error'),
    message: err.message || 'An unexpected error occurred',
  });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
