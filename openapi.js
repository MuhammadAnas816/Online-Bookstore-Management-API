/**
 * OpenAPI 3.0.3 Specification for BookVault — Online Bookstore Management API.
 * Served dynamically at GET /api/openapi.json.
 */
const buildOpenApiSpec = (baseUrl) => ({
  openapi: '3.0.3',
  info: {
    title: 'BookVault — Bookstore Management API',
    version: '3.1.0',
    description:
      'Commercial-grade RESTful Bookstore Inventory & Pricing API built with Node.js, Express, and MongoDB. Prices are denominated in Pakistani Rupees (PKR). Includes 2-step Email OTP Owner Authentication (Nodemailer + SMTP), HMAC-SHA256 Bearer tokens, CRUD, PATCH, bulk insert, currency conversion, aggregation analytics, search, sorting, pagination, and CSV export.',
  },
  servers: [
    {
      url: baseUrl,
      description: 'Current server',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Store owner authentication & session management' },
    { name: 'System', description: 'Health check & diagnostics' },
    { name: 'Books', description: 'Catalog CRUD, search, filtering, sorting & pagination' },
    { name: 'Analytics & Utilities', description: 'PKR stats, genres, bulk insert, currency conversion & CSV export' },
  ],
  paths: {
    '/api/auth/config': {
      get: {
        tags: ['Auth'],
        summary: 'Check Email OTP authentication configuration status',
        responses: { 200: { description: 'Auth capabilities' } },
      },
    },
    '/api/auth/request-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Send a 6-digit login OTP to the authorized owner email',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: { email: { type: 'string', example: 'owner@example.com' } },
              },
            },
          },
        },
        responses: { 200: { description: 'OTP sent' }, 403: { description: 'Unauthorized email' }, 429: { description: 'Resend cooldown' }, 503: { description: 'SMTP not configured' } },
      },
    },
    '/api/auth/verify-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Verify the 6-digit Email OTP and receive a signed Bearer token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp'],
                properties: {
                  email: { type: 'string', example: 'owner@example.com' },
                  otp: { type: 'string', example: '123456' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Verified — Bearer token issued' }, 401: { description: 'Invalid or expired OTP' }, 429: { description: 'Too many invalid attempts' } },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated owner session profile',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Owner session valid' }, 401: { description: 'Unauthorized' } },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Sign out current owner session',
        responses: { 200: { description: 'Signed out' } },
      },
    },
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Health & database connectivity check',
        responses: { 200: { description: 'Server status, uptime, memory, currency & MongoDB state' } },
      },
    },
    '/api/books': {
      get: {
        tags: ['Books'],
        summary: 'List books with search, PKR price filtering, sorting & pagination',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'author', in: 'query', schema: { type: 'string' } },
          { name: 'genre', in: 'query', schema: { type: 'string' } },
          { name: 'inStock', in: 'query', schema: { type: 'boolean' } },
          { name: 'minPrice', in: 'query', schema: { type: 'number' }, description: 'Minimum price (PKR)' },
          { name: 'maxPrice', in: 'query', schema: { type: 'number' }, description: 'Maximum price (PKR)' },
          { name: 'sort', in: 'query', schema: { type: 'string', default: '-createdAt' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 100 } },
        ],
        responses: { 200: { description: 'Paginated catalog in PKR' }, 400: { description: 'Invalid query parameter' } },
      },
      post: {
        tags: ['Books'],
        summary: 'Create a new book (owner auth required)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/BookInput' } } },
        },
        responses: { 201: { description: 'Book created' }, 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' } },
      },
    },
    '/api/books/stats': {
      get: {
        tags: ['Analytics & Utilities'],
        summary: 'Get aggregated catalog statistics in PKR',
        responses: { 200: { description: 'KPI metrics and genre breakdown' } },
      },
    },
    '/api/books/genres': {
      get: {
        tags: ['Analytics & Utilities'],
        summary: 'List distinct genres with book counts',
        responses: { 200: { description: 'Genre counts' } },
      },
    },
    '/api/books/convert-currency': {
      post: {
        tags: ['Analytics & Utilities'],
        summary: 'Multiply all existing prices by an exchange rate to PKR (owner only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { rate: { type: 'number', example: 278 } },
              },
            },
          },
        },
        responses: { 200: { description: 'Prices converted' }, 401: { description: 'Unauthorized' } },
      },
    },
    '/api/books/bulk': {
      post: {
        tags: ['Analytics & Utilities'],
        summary: 'Bulk insert up to 50 validated books (owner auth required)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Books created' }, 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' } },
      },
    },
    '/api/books/export/csv': {
      get: {
        tags: ['Analytics & Utilities'],
        summary: 'Export filtered books as CSV (Price in PKR)',
        responses: { 200: { description: 'CSV download (text/csv)' } },
      },
    },
    '/api/books/{id}': {
      get: {
        tags: ['Books'],
        summary: 'Get a single book by MongoDB ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Book record' }, 400: { description: 'Invalid ID' }, 404: { description: 'Not found' } },
      },
      put: {
        tags: ['Books'],
        summary: 'Full update of a book (owner auth required)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Updated' }, 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 404: { description: 'Not found' } },
      },
      patch: {
        tags: ['Books'],
        summary: 'Partial update of a book (owner auth required)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Updated' }, 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 404: { description: 'Not found' } },
      },
      delete: {
        tags: ['Books'],
        summary: 'Delete a book by ID (owner auth required)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Deleted' }, 400: { description: 'Invalid ID' }, 401: { description: 'Unauthorized' }, 404: { description: 'Not found' } },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      BookInput: {
        type: 'object',
        required: ['title', 'author', 'price'],
        properties: {
          title: { type: 'string', example: 'Clean Code' },
          author: { type: 'string', example: 'Robert C. Martin' },
          genre: { type: 'string', example: 'Programming' },
          price: { type: 'number', example: 3490, description: 'Price in PKR' },
          publishedDate: { type: 'string', format: 'date', example: '2008-08-01' },
          inStock: { type: 'boolean', example: true },
          quantity: { type: 'integer', example: 12 },
          rating: { type: 'number', example: 4.8 },
          isbn: { type: 'string', example: '978-0132350884' },
          description: { type: 'string', example: 'A handbook of agile software craftsmanship.' },
        },
      },
    },
  },
});

module.exports = buildOpenApiSpec;
