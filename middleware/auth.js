const crypto = require('node:crypto');

const TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12 hours
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds resend cooldown
const OTP_MAX_ATTEMPTS = 5;

// In-memory store for hashed OTP challenges (keyed by normalized owner email)
const otpStore = new Map();

// Prune expired OTP challenges periodically
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of otpStore.entries()) {
    if (now >= entry.expiresAt) {
      otpStore.delete(key);
    }
  }
}, 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

// Credentials & signing secret can be overridden via environment variables (recommended in production).
const getAuthConfig = () => {
  const email = (process.env.OWNER_EMAIL || 'admin@bookvault.pk').trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD || 'BookVault@2026';
  const name = process.env.OWNER_NAME || 'Store Owner';
  const secret =
    process.env.AUTH_SECRET ||
    crypto.createHash('sha256').update(`bookvault-session:${email}:${password}`).digest('hex');

  return { email, password, name, secret };
};

const base64UrlEncode = (value) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const base64UrlDecode = (str) => {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
};

const signData = (data, secret) =>
  base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());

const safeCompare = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const hashOtp = (email, otp, secret) =>
  crypto.createHmac('sha256', secret).update(`${email}:${otp}`).digest('hex');

const maskEmail = (email) => {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0]}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(local.length - 2, 5))}@${domain}`;
};

/**
 * Checks whether the provided email matches the configured store owner email.
 */
const isAuthorizedOwnerEmail = (inputEmail) => {
  if (typeof inputEmail !== 'string') return false;
  const normalized = inputEmail.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return false;
  const { email } = getAuthConfig();
  return safeCompare(normalized, email);
};

/**
 * Generates and stores a hashed 6-digit OTP challenge for the owner email.
 * Enforces a 60-second resend cooldown.
 */
const createOtpChallenge = (inputEmail) => {
  const email = String(inputEmail || '').trim().toLowerCase();
  const { secret, name } = getAuthConfig();
  const now = Date.now();

  const existing = otpStore.get(email);
  if (existing && now < existing.cooldownUntil) {
    const retryAfterSeconds = Math.ceil((existing.cooldownUntil - now) / 1000);
    return {
      ok: false,
      status: 429,
      error: 'Too Many Requests',
      message: `Please wait ${retryAfterSeconds} seconds before requesting a new OTP.`,
      retryAfterSeconds,
    };
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = now + OTP_TTL_MS;
  const cooldownUntil = now + OTP_COOLDOWN_MS;

  otpStore.set(email, {
    hash: hashOtp(email, otp, secret),
    expiresAt,
    cooldownUntil,
    attempts: 0,
  });

  return {
    ok: true,
    otp,
    ownerName: name,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    ttlMinutes: Math.floor(OTP_TTL_MS / 60000),
    cooldownSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
    expiresAt: new Date(expiresAt).toISOString(),
  };
};

/**
 * Clears an active OTP challenge (e.g., if SMTP delivery fails so the user can retry).
 */
const clearOtpChallenge = (inputEmail) => {
  otpStore.delete(String(inputEmail || '').trim().toLowerCase());
};

/**
 * Verifies a submitted 6-digit OTP against the stored HMAC-SHA256 hash.
 * Single-use on success; locked after OTP_MAX_ATTEMPTS wrong tries.
 */
const verifyOtpChallenge = (inputEmail, inputOtp) => {
  const email = String(inputEmail || '').trim().toLowerCase();
  const otp = String(inputOtp || '').trim();

  if (!/^\d{6}$/.test(otp)) {
    return {
      ok: false,
      status: 400,
      error: 'Bad Request',
      message: 'OTP must be a valid 6-digit numeric code.',
    };
  }

  const entry = otpStore.get(email);
  if (!entry) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized',
      message: 'No active OTP found for this email. Please request a new code.',
    };
  }

  if (Date.now() >= entry.expiresAt) {
    otpStore.delete(email);
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized',
      message: 'OTP has expired. Please request a new code.',
    };
  }

  const { secret, name, email: ownerEmail } = getAuthConfig();
  const expectedHash = hashOtp(email, otp, secret);

  if (!safeCompare(expectedHash, entry.hash)) {
    entry.attempts += 1;
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - entry.attempts);

    if (entry.attempts >= OTP_MAX_ATTEMPTS) {
      otpStore.delete(email);
      return {
        ok: false,
        status: 429,
        error: 'Too Many Attempts',
        message: 'Too many invalid attempts. OTP invalidated — please request a new code.',
        remainingAttempts: 0,
      };
    }

    return {
      ok: false,
      status: 401,
      error: 'Unauthorized',
      message: `Invalid OTP code. ${remaining} attempt(s) remaining.`,
      remainingAttempts: remaining,
    };
  }

  // Success: consume OTP so it cannot be replayed
  otpStore.delete(email);
  return {
    ok: true,
    owner: {
      email: ownerEmail,
      name,
      role: 'owner',
    },
  };
};

/**
 * Generates a signed HMAC-SHA256 bearer token for the authenticated owner.
 */
const issueOwnerToken = (owner) => {
  const { secret } = getAuthConfig();
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: 'owner',
      email: owner.email,
      name: owner.name,
      role: 'owner',
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  );
  const signature = signData(`${header}.${payload}`, secret);
  return {
    token: `${header}.${payload}.${signature}`,
    expiresIn: TOKEN_TTL_SECONDS,
    expiresAt: new Date((now + TOKEN_TTL_SECONDS) * 1000).toISOString(),
  };
};

/**
 * Verifies a signed bearer token and returns the decoded payload, or null if invalid/expired.
 */
const verifyOwnerToken = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const { secret } = getAuthConfig();
  const expectedSig = signData(`${header}.${payload}`, secret);
  if (!safeCompare(signature, expectedSig)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    const now = Math.floor(Date.now() / 1000);
    if (!decoded || decoded.role !== 'owner' || typeof decoded.exp !== 'number' || decoded.exp <= now) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
};

/**
 * Validates submitted owner password credentials (used only if ALLOW_PASSWORD_LOGIN=true).
 */
const verifyOwnerCredentials = (inputEmail, inputPassword) => {
  if (typeof inputEmail !== 'string' || typeof inputPassword !== 'string') {
    return null;
  }
  const config = getAuthConfig();
  const emailMatches = safeCompare(inputEmail.trim().toLowerCase(), config.email);
  const passwordMatches = safeCompare(inputPassword, config.password);
  if (!emailMatches || !passwordMatches) {
    return null;
  }
  return { email: config.email, name: config.name, role: 'owner' };
};

/**
 * Extracts a bearer token from Authorization header (or optional ?token= query param).
 */
const extractToken = (req) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string' && req.query.token.trim().length > 0) {
    return req.query.token.trim();
  }
  return null;
};

/**
 * Middleware enforcing valid owner authentication.
 */
const requireOwner = (req, res, next) => {
  const token = extractToken(req);
  const payload = verifyOwnerToken(token);

  if (!payload) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Owner authentication required. Sign in with Email OTP to continue.',
      requestId: req.requestId,
    });
  }

  req.owner = {
    email: payload.email,
    name: payload.name,
    role: payload.role,
  };
  return next();
};

/**
 * Middleware that enforces owner auth on write endpoints unless REQUIRE_AUTH=false.
 */
const protectWriteRoutes = (req, res, next) => {
  if (process.env.REQUIRE_AUTH === 'false') {
    return next();
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return requireOwner(req, res, next);
  }
  return next();
};

module.exports = {
  getAuthConfig,
  maskEmail,
  isAuthorizedOwnerEmail,
  createOtpChallenge,
  clearOtpChallenge,
  verifyOtpChallenge,
  issueOwnerToken,
  verifyOwnerToken,
  verifyOwnerCredentials,
  requireOwner,
  protectWriteRoutes,
};
