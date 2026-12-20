const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Book = require('../models/Book');
const buildOpenApiSpec = require('../openapi');
const { securityHeaders, corsMiddleware, createRateLimiter } = require('../middleware/security');
const {
  verifyOwnerCredentials,
  issueOwnerToken,
  verifyOwnerToken,
  requireOwner,
} = require('../middleware/auth');
const { notFoundHandler, errorHandler } = require('../middleware/errorHandler');

function createMockRes() {
  const headers = new Map();
  return {
    statusCode: 200,
    body: null,
    headers,
    setHeader(k, v) {
      headers.set(k.toLowerCase(), v);
    },
    getHeader(k) {
      return headers.get(k.toLowerCase());
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

describe('Book Mongoose Schema', () => {
  it('requires title, author, and price', () => {
    const doc = new Book({});
    const err = doc.validateSync();
    assert.ok(err.errors.title);
    assert.ok(err.errors.author);
    assert.ok(err.errors.price);
  });

  it('applies defaults, trimming, and computes inventoryValue virtual', () => {
    const doc = new Book({
      title: '  Clean Code  ',
      author: '  Robert C. Martin ',
      price: 30,
      quantity: 4,
    });
    assert.equal(doc.validateSync(), undefined);
    assert.equal(doc.title, 'Clean Code');
    assert.equal(doc.author, 'Robert C. Martin');
    assert.equal(doc.genre, 'General');
    assert.equal(doc.inStock, true);
    assert.equal(doc.inventoryValue, 120);
  });

  it('returns 0 inventoryValue when out of stock', () => {
    const doc = new Book({
      title: 'Dune',
      author: 'Frank Herbert',
      price: 25,
      quantity: 10,
      inStock: false,
    });
    assert.equal(doc.inventoryValue, 0);
  });

  it('rejects negative price, negative quantity, and rating out of range', () => {
    const doc = new Book({
      title: 'Invalid Book',
      author: 'Tester',
      price: -1,
      quantity: -2,
      rating: 6,
    });
    const err = doc.validateSync();
    assert.ok(err.errors.price);
    assert.ok(err.errors.quantity);
    assert.ok(err.errors.rating);
  });
});

describe('Security, CORS & Rate Limiting Middleware', () => {
  it('sets hardened security headers', () => {
    const res = createMockRes();
    let nextCalled = false;
    securityHeaders({}, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(res.getHeader('x-content-type-options'), 'nosniff');
    assert.equal(res.getHeader('x-frame-options'), 'DENY');
    assert.equal(res.getHeader('referrer-policy'), 'strict-origin-when-cross-origin');
  });

  it('handles CORS preflight OPTIONS with 204', () => {
    const res = createMockRes();
    corsMiddleware({ method: 'OPTIONS' }, res, () => {
      assert.fail('next should not be called on OPTIONS');
    });
    assert.equal(res.statusCode, 204);
    assert.equal(res.getHeader('access-control-allow-origin'), '*');
  });

  it('enforces sliding-window rate limit and returns 429', () => {
    const limiter = createRateLimiter({ windowMs: 60000, max: 2 });
    const req = { headers: { 'x-forwarded-for': '10.0.0.1' }, requestId: 'req-1' };

    const res1 = createMockRes();
    limiter(req, res1, () => {});
    assert.equal(res1.getHeader('x-ratelimit-remaining'), '1');

    const res2 = createMockRes();
    limiter(req, res2, () => {});
    assert.equal(res2.getHeader('x-ratelimit-remaining'), '0');

    const res3 = createMockRes();
    limiter(req, res3, () => {
      assert.fail('should be rate limited');
    });
    assert.equal(res3.statusCode, 429);
    assert.equal(res3.body.error, 'Too Many Requests');
  });
});

describe('Error Handling Middleware', () => {
  it('returns structured JSON 404 for unknown routes', () => {
    const req = { method: 'GET', originalUrl: '/api/missing', requestId: 'abc123' };
    const res = createMockRes();
    notFoundHandler(req, res, () => {});
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.requestId, 'abc123');
  });

  it('maps malformed JSON SyntaxError to 400', () => {
    const err = new SyntaxError('Unexpected token');
    err.status = 400;
    err.body = '{bad';
    const res = createMockRes();
    errorHandler(err, { requestId: 'e1' }, res, () => {});
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Invalid JSON/i);
  });

  it('maps Mongoose CastError to 400', () => {
    const err = { name: 'CastError', path: '_id', value: 'bad-id' };
    const res = createMockRes();
    errorHandler(err, { requestId: 'e2' }, res, () => {});
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /bad-id/);
  });
});

describe('Owner Authentication Middleware', () => {
  it('validates owner credentials and rejects wrong passwords', () => {
    const valid = verifyOwnerCredentials('admin@bookvault.pk', 'BookVault@2026');
    assert.ok(valid);
    assert.equal(valid.role, 'owner');
    assert.equal(verifyOwnerCredentials('admin@bookvault.pk', 'wrong'), null);
    assert.equal(verifyOwnerCredentials('other@example.com', 'BookVault@2026'), null);
  });

  it('issues and verifies signed HMAC-SHA256 tokens and rejects tampering', () => {
    const owner = { email: 'admin@bookvault.pk', name: 'Store Owner', role: 'owner' };
    const { token } = issueOwnerToken(owner);
    const decoded = verifyOwnerToken(token);
    assert.ok(decoded);
    assert.equal(decoded.email, owner.email);
    assert.equal(decoded.role, 'owner');

    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifyOwnerToken(tampered), null);
  });

  it('returns 401 when Authorization header is missing on protected routes', () => {
    const res = createMockRes();
    requireOwner({ headers: {}, requestId: 'auth-1' }, res, () => {
      assert.fail('next should not be called without token');
    });
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'Unauthorized');
  });

  it('attaches req.owner when valid Bearer token is provided', () => {
    const owner = { email: 'admin@bookvault.pk', name: 'Store Owner', role: 'owner' };
    const { token } = issueOwnerToken(owner);
    const req = { headers: { authorization: `Bearer ${token}` }, requestId: 'auth-2' };
    const res = createMockRes();
    let passed = false;
    requireOwner(req, res, () => {
      passed = true;
    });
    assert.equal(passed, true);
    assert.equal(req.owner.role, 'owner');
  });
});

describe('OpenAPI Spec & Frontend Assets', () => {
  it('generates a valid OpenAPI 3.0.3 spec with auth, currency & CRUD paths', () => {
    const spec = buildOpenApiSpec('https://example.com');
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.paths['/api/auth/login']);
    assert.ok(spec.paths['/api/auth/me']);
    assert.ok(spec.paths['/api/health']);
    assert.ok(spec.paths['/api/books']);
    assert.ok(spec.paths['/api/books/stats']);
    assert.ok(spec.paths['/api/books/genres']);
    assert.ok(spec.paths['/api/books/bulk']);
    assert.ok(spec.paths['/api/books/convert-currency']);
    assert.ok(spec.paths['/api/books/export/csv']);
    assert.ok(spec.paths['/api/books/{id}'].patch);
  });

  it('contains syntactically valid inline JavaScript in dashboard & docs', () => {
    for (const rel of ['public/index.html', 'public/docs.html']) {
      const html = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
      const match = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(match, `Missing inline script in ${rel}`);
      assert.doesNotThrow(() => new Function(match[1]), `Syntax error in ${rel}`);
    }
  });
});
