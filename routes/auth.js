const express = require('express');
const {
  maskEmail,
  isAuthorizedOwnerEmail,
  createOtpChallenge,
  clearOtpChallenge,
  verifyOtpChallenge,
  verifyOwnerCredentials,
  issueOwnerToken,
  requireOwner,
} = require('../middleware/auth');
const { getSmtpConfig, sendOtpEmail } = require('../services/mailer');

const router = express.Router();

/**
 * GET /api/auth/config
 * Public auth capabilities indicator (never leaks credentials or owner email).
 */
router.get('/config', (_req, res) => {
  const smtp = getSmtpConfig();
  res.status(200).json({
    success: true,
    method: 'email-otp',
    emailConfigured: smtp.configured,
    passwordLoginEnabled: process.env.ALLOW_PASSWORD_LOGIN === 'true',
    otpTtlMinutes: 5,
    resendCooldownSeconds: 60,
  });
});

/**
 * POST /api/auth/request-otp
 * Sends a cryptographically secure 6-digit OTP to the authorized owner email.
 */
router.post('/request-otp', async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'Please enter a valid email address.',
        requestId: req.requestId,
      });
    }

    if (!isAuthorizedOwnerEmail(email)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'This email is not authorized for owner access.',
        requestId: req.requestId,
      });
    }

    const smtp = getSmtpConfig();
    if (!smtp.configured) {
      return res.status(503).json({
        success: false,
        error: 'Service Unavailable',
        message:
          'Email OTP delivery is not configured on the server yet. Add SMTP_USER (your Gmail) and SMTP_PASS (Gmail App Password) in environment variables.',
        requestId: req.requestId,
      });
    }

    const challenge = createOtpChallenge(email);
    if (!challenge.ok) {
      return res.status(challenge.status).json({
        success: false,
        error: challenge.error,
        message: challenge.message,
        retryAfterSeconds: challenge.retryAfterSeconds,
        requestId: req.requestId,
      });
    }

    try {
      await sendOtpEmail({
        to: email,
        otp: challenge.otp,
        ownerName: challenge.ownerName,
        ttlMinutes: challenge.ttlMinutes,
      });
    } catch (mailErr) {
      clearOtpChallenge(email);
      console.error(`[Mailer Error] [${req.requestId || '-'}]`, mailErr.message);
      return res.status(502).json({
        success: false,
        error: 'Email Delivery Failed',
        message: 'Could not send OTP email. Verify your SMTP credentials / Gmail App Password and try again.',
        requestId: req.requestId,
      });
    }

    return res.status(200).json({
      success: true,
      message: `A 6-digit verification code has been sent to ${maskEmail(email)}.`,
      maskedEmail: maskEmail(email),
      expiresInSeconds: challenge.expiresInSeconds,
      cooldownSeconds: challenge.cooldownSeconds,
      expiresAt: challenge.expiresAt,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/verify-otp
 * Verifies the 6-digit OTP sent to the owner's email and issues a signed Bearer token.
 */
router.post('/verify-otp', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const otp = req.body?.otp;

  if (!email || !otp) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'Email and 6-digit OTP code are required.',
      requestId: req.requestId,
    });
  }

  if (!isAuthorizedOwnerEmail(email)) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Invalid email or OTP code.',
      requestId: req.requestId,
    });
  }

  const verification = verifyOtpChallenge(email, otp);
  if (!verification.ok) {
    return res.status(verification.status).json({
      success: false,
      error: verification.error,
      message: verification.message,
      ...(verification.remainingAttempts !== undefined
        ? { remainingAttempts: verification.remainingAttempts }
        : {}),
      requestId: req.requestId,
    });
  }

  const { token, expiresIn, expiresAt } = issueOwnerToken(verification.owner);

  return res.status(200).json({
    success: true,
    message: 'Email verified. Signed in as store owner.',
    token,
    tokenType: 'Bearer',
    expiresIn,
    expiresAt,
    owner: verification.owner,
  });
});

/**
 * POST /api/auth/login
 * Legacy password login — disabled by default so Email OTP is enforced.
 * Set ALLOW_PASSWORD_LOGIN=true to enable.
 */
router.post('/login', (req, res) => {
  if (process.env.ALLOW_PASSWORD_LOGIN !== 'true') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Password login is disabled. Use Email OTP via POST /api/auth/request-otp and POST /api/auth/verify-otp.',
      requestId: req.requestId,
    });
  }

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
