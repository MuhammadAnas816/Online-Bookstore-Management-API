/**
 * OpenAPI 3.0.3 Specification for the Online Bookstore Management API.
 * Served dynamically at GET /api/openapi.json.
 */
const buildOpenApiSpec = (baseUrl) => ({
  openapi: '3.0.3',
  info: {
    title: 'Online Bookstore Management API',
    version: '2.1.0',
    description:
      'Advanced RESTful API built with Node.js, Express, and MongoDB (Mongoose). Includes full CRUD, partial PATCH updates, bulk insert, aggregation analytics, full-text search, multi-filter sorting, pagination, CSV export, request tracing, security headers, CORS, and rate limiting.',
    contact: {
      name: 'Muhammad Anas (24PWDSC0186) — UET Peshawar',
    },
  },
  servers: [
    {
      url: baseUrl,
      description: 'Current server',
    },
  ],
  tags: [
    { name: 'System', description: 'Overview, health check & API spec' },
    { name: 'Books', description: 'CRUD, search, filtering, sorting & pagination' },
    { name: 'Analytics & Utilities', description: 'Aggregated statistics, genres, bulk insert & CSV export' },
  ],
  paths: {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Health & database connectivity check',
        responses: { 200: { description: 'Server status, uptime, memory, and MongoDB state' } },
      },
    },
    '/api/books': {
      get: {
        tags: ['Books'],
        summary: 'List books with search, filtering, sorting & pagination',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Full keyword search across title, author, genre, ISBN, description' },
          { name: 'author', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive author filter' },
          { name: 'genre', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive genre filter' },
          { name: 'title', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive title filter' },
          { name: 'inStock', in: 'query', schema: { type: 'boolean' }, description: 'Filter by stock status' },
          { name: 'minPrice', in: 'query', schema: { type: 'number' }, description: 'Minimum price filter' },
          { name: 'maxPrice', in: 'query', schema: { type: 'number' }, description: 'Maximum price filter' },
          { name: 'sort', in: 'query', schema: { type: 'string', default: '-createdAt' }, description: 'Sort field (prefix with - for descending)' },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 100 } },
        ],
        responses: { 200: { description: 'Paginated list of books' }, 400: { description: 'Invalid query parameter' } },
      },
      post: {
        tags: ['Books'],
        summary: 'Create a new book',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/BookInput' },
            },
          },
        },
        responses: { 201: { description: 'Book created' }, 400: { description: 'Validation error' } },
      },
    },
    '/api/books/stats': {
      get: {
        tags: ['Analytics & Utilities'],
        summary: 'Get aggregated catalog statistics (MongoDB Aggregation Pipeline)',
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
    '/api/books/bulk': {
      post: {
        tags: ['Analytics & Utilities'],
        summary: 'Bulk insert up to 50 validated books',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  books: { type: 'array', items: { $ref: '#/components/schemas/BookInput' } },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Books created' }, 400: { description: 'Validation error' } },
      },
    },
    '/api/books/export/csv': {
      get: {
        tags: ['Analytics & Utilities'],
        summary: 'Export filtered books as CSV',
        responses: { 200: { description: 'CSV file download (text/csv)' } },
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
        summary: 'Full update of a book (requires title, author, price)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/BookInput' } } },
        },
        responses: { 200: { description: 'Book updated' }, 400: { description: 'Validation error' }, 404: { description: 'Not found' } },
      },
      patch: {
        tags: ['Books'],
        summary: 'Partial update of a book (update any subset of fields)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/BookInput' } } },
        },
        responses: { 200: { description: 'Book partially updated' }, 400: { description: 'Validation error' }, 404: { description: 'Not found' } },
      },
      delete: {
        tags: ['Books'],
        summary: 'Delete a book by MongoDB ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Book deleted' }, 400: { description: 'Invalid ID' }, 404: { description: 'Not found' } },
      },
    },
  },
  components: {
    schemas: {
      BookInput: {
        type: 'object',
        required: ['title', 'author', 'price'],
        properties: {
          title: { type: 'string', example: 'Clean Code' },
          author: { type: 'string', example: 'Robert C. Martin' },
          genre: { type: 'string', example: 'Programming' },
          price: { type: 'number', example: 34.99 },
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
