const express = require('express');
const {
  verifyOwnerCredentials,
  issueOwnerToken,
  requireOwner,
} = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/login
 * Authenticates the bookstore owner and returns a signed HMAC-SHA256 bearer token.
 */
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'Email and password are required',
      requestId: req.requestId,
    });
  }

  const owner = verifyOwnerCredentials(email, password);
  if (!owner) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Invalid owner email or password',
      requestId: req.requestId,
    });
  }

  const { token, expiresIn, expiresAt } = issueOwnerToken(owner);

  return res.status(200).json({
    success: true,
    message: 'Signed in as store owner',
    token,
    tokenType: 'Bearer',
    expiresIn,
    expiresAt,
    owner,
  });
});

/**
 * GET /api/auth/me
 * Verifies the current bearer token and returns owner session details.
 */
router.get('/me', requireOwner, (req, res) => {
  return res.status(200).json({
    success: true,
    owner: req.owner,
  });
});

/**
 * POST /api/auth/logout
 * Stateless logout acknowledgement (client discards the token).
 */
router.post('/logout', (_req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Signed out successfully',
  });
});

module.exports = router;
