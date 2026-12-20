# Online Bookstore Management API (`v2.1.0`)

![CI](https://github.com/MuhammadAnas816/Online-Bookstore-Management-API/actions/workflows/ci.yml/badge.svg)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?logo=mongodb&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=openapiinitiative&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

**Course:** Web Technologies (CS 224) — Assignment No. 02  
**Institution:** Department of Computer Science, University of Engineering & Technology, Peshawar  
**Student:** Muhammad Anas (`24PWDSC0186`, 5th Semester, BS Data Science)  
**Instructor:** Mr. Mohammad

### Live Links
- **Bookstore Studio Dashboard:** https://online-bookstore-management-api-production.up.railway.app
- **Interactive OpenAPI 3.0 Explorer:** https://online-bookstore-management-api-production.up.railway.app/api/docs
- **OpenAPI 3.0.3 JSON Spec:** https://online-bookstore-management-api-production.up.railway.app/api/openapi.json
- **Health & Diagnostics:** https://online-bookstore-management-api-production.up.railway.app/api/health
- **Analytics (MongoDB Aggregation):** https://online-bookstore-management-api-production.up.railway.app/api/books/stats

---

## Key Features

- **Full RESTful CRUD + Utilities:** `GET`, `POST`, `PUT` (full validated update), `PATCH` (partial update), `DELETE`, `POST /api/books/bulk` (up to 50 validated books), and `GET /api/books/export/csv` (RFC 4180 export).
- **Bookstore Studio Web Dashboard (`GET /`):**
  - Dark & Light theme (persisted in `localStorage`) + SVG brand favicon
  - **Table / Cards** view switcher (persisted in `localStorage`)
  - Real-time KPI cards, **Stock Health** bar, and **Genre Breakdown** chart
  - Live keyword search, genre/stock/price-range filters, sorting, reset filters & pagination
  - Keyboard shortcuts (`/` to search, `Esc` to close modals)
  - Custom **Add/Edit Modal**, **Book Detail View Modal**, and **Delete Confirmation Modal** (no native browser alerts)
  - 1-click stock toggle (`PATCH`), **Seed Samples** (`POST /api/books/bulk`), **Export CSV**, and live **API Activity Log** with `X-Request-Id`
- **Interactive OpenAPI 3.0 Explorer (`GET /api/docs`):** Dynamic specification served at `/api/openapi.json` with a built-in live request runner.
- **MongoDB Aggregation Analytics:** `GET /api/books/stats` (KPIs, inventory value, average/min/max price, rating, genre breakdown) and `GET /api/books/genres`.
- **Production Engineering:**
  - Request tracing (`X-Request-Id`) & latency logging (`middleware/logger.js`)
  - Security headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), CORS & sliding-window rate limiter (`120 req/min`, `429`) (`middleware/security.js`)
  - Global JSON error & 404 handler (`middleware/errorHandler.js`)
  - Graceful `SIGTERM`/`SIGINT` shutdown closing HTTP & MongoDB cleanly
  - Zero-dependency automated unit test suite (`npm test` using `node:test`) & **GitHub Actions CI** (`.github/workflows/ci.yml`)

---

## API Reference

| Endpoint | Method | Description | Success |
| --- | --- | --- | --- |
| `/` | `GET` | Bookstore Studio Dashboard (browser) or JSON Overview | `200 OK` |
| `/api` | `GET` | JSON API overview & feature list | `200 OK` |
| `/api/docs` | `GET` | Interactive OpenAPI 3.0 API Explorer | `200 OK` |
| `/api/openapi.json` | `GET` | Dynamic OpenAPI 3.0.3 specification | `200 OK` |
| `/api/health` | `GET` | MongoDB status, version, uptime, memory & Node.js version | `200 OK` |
| `/api/books/stats` | `GET` | MongoDB Aggregation KPI stats & genre breakdown | `200 OK` |
| `/api/books/genres` | `GET` | Distinct genres with book counts | `200 OK` |
| `/api/books/export/csv` | `GET` | Download filtered catalog as RFC 4180 CSV | `200 OK` |
| `/api/books/bulk` | `POST` | Bulk insert up to 50 validated books | `201 Created` |
| `/api/books` | `GET` | List with `?q=`, `?author=`, `?genre=`, `?inStock=`, `?minPrice=`, `?maxPrice=`, `?sort=`, `?page=`, `?limit=` | `200 OK` |
| `/api/books/:id` | `GET` | Get a single book by MongoDB ObjectId | `200 OK` |
| `/api/books` | `POST` | Create a new book | `201 Created` |
| `/api/books/:id` | `PUT` | Full validated update | `200 OK` |
| `/api/books/:id` | `PATCH` | Partial update | `200 OK` |
| `/api/books/:id` | `DELETE` | Delete a book by ID | `200 OK` |

---

## Project Structure

```text
online-bookstore-api/
├── .github/workflows/ci.yml # Automated CI (syntax check, JSON check & unit tests)
├── middleware/
│   ├── errorHandler.js      # 404 & global JSON error handler (with requestId)
│   ├── logger.js            # X-Request-Id tracing & latency logger
│   └── security.js          # Security headers, CORS & sliding-window rate limiter
├── models/
│   └── Book.js              # Mongoose schema, virtual inventoryValue & indexes
├── public/
│   ├── docs.html            # Interactive OpenAPI 3.0 Explorer
│   └── index.html           # Bookstore Studio Dashboard (Table/Card views & Modals)
├── routes/
│   └── books.js             # CRUD, PATCH, bulk, stats, genres, CSV, search & sort
├── tests/
│   └── api.test.js          # Automated unit test suite (node:test)
├── .editorconfig            # Consistent formatting rules
├── .env                     # Placeholder environment variables (no secrets)
├── .env.example             # Environment variable template
├── .gitignore
├── LICENSE                  # MIT License
├── openapi.js               # OpenAPI 3.0.3 spec generator
├── package.json
├── postman_collection.json  # Complete Postman v2.1 test collection
├── README.md
├── server.js                # Express v2.1 app entry point, favicon & graceful shutdown
└── vercel.json              # Optional Vercel serverless config
```

---

## Local Setup & Testing

```bash
npm install
# Configure MONGODB_URI in .env
npm test       # Run automated unit tests (node:test)
npm run check  # Syntax-check all backend modules
npm run dev    # Start with nodemon auto-reload (or: npm start)
```

---

## License

Released under the [MIT License](LICENSE).
