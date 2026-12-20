const crypto = require('node:crypto');

const TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12 hours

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
 * Validates submitted owner credentials using constant-time comparison.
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
 * Extracts a bearer token from Authorization header (or optional ?token= query param for file downloads).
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
      message: 'Owner authentication required. Sign in via POST /api/auth/login to continue.',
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
  issueOwnerToken,
  verifyOwnerToken,
  verifyOwnerCredentials,
  requireOwner,
  protectWriteRoutes,
};
