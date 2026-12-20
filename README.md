# Online Bookstore Management API v2.0

**Course:** Web Technologies (CS 224) — Assignment No. 02  
**Department:** Computer Science, University of Engineering & Technology, Peshawar  
**Student:** Muhammad Anas (`24PWDSC0186`, 5th Semester, BS Data Science)  
**Instructor:** Mr. Mohammad  
**Live App & API (Railway):** https://online-bookstore-management-api-production.up.railway.app  
**Interactive API Docs:** https://online-bookstore-management-api-production.up.railway.app/api/docs  
**OpenAPI 3.0 Spec:** https://online-bookstore-management-api-production.up.railway.app/api/openapi.json

---

## Features

- **Full RESTful CRUD:** `GET`, `POST`, `PUT` (full validated update), `PATCH` (partial update), `DELETE`
- **Built-in Web Admin Dashboard (`GET /`):**
  - Dark / Light theme toggle
  - Real-time KPI cards & genre distribution bar chart
  - Instant search, genre filter, stock filter, sorting & pagination
  - Add / Edit modal with validation, 1-click stock toggle (`PATCH`), delete confirmation
  - 1-click **Seed Samples** (`POST /api/books/bulk`) & **Export CSV** download
  - Live **API Activity Log** displaying HTTP method, URL, status code, latency & `X-Request-Id`
- **MongoDB Aggregation Analytics:** `GET /api/books/stats` & `GET /api/books/genres`
- **Bulk Operations & Export:** `POST /api/books/bulk` (up to 50 validated books) & `GET /api/books/export/csv`
- **Advanced Querying:** `?q=` keyword search, `?author=`, `?genre=`, `?title=`, `?inStock=`, `?minPrice=`, `?maxPrice=`, `?sort=`, `?page=`, `?limit=`
- **Interactive OpenAPI 3.0 Explorer:** Self-hosted live API tester at `/api/docs`
- **Production Middleware:**
  - `X-Request-Id` request tracing & latency logging (`middleware/logger.js`)
  - Security headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`)
  - CORS support (`middleware/security.js`)
  - Sliding-window rate limiter (`120 req/min` per IP on `/api/books` returning `429`)
  - Global JSON error & 404 handler (`middleware/errorHandler.js`)

---

## API Endpoints

| Endpoint | Method | Description | Status |
| --- | --- | --- | --- |
| `/` | `GET` | Interactive Dashboard (browser) or JSON Overview | `200` |
| `/api` | `GET` | JSON API overview & feature list | `200` |
| `/api/docs` | `GET` | Interactive OpenAPI 3.0 Explorer | `200` |
| `/api/openapi.json` | `GET` | Dynamic OpenAPI 3.0.3 JSON specification | `200` |
| `/api/health` | `GET` | DB status, uptime, memory & Node.js version | `200` |
| `/api/books/stats` | `GET` | MongoDB Aggregation KPI stats & genre breakdown | `200` |
| `/api/books/genres` | `GET` | Distinct genres with book counts | `200` |
| `/api/books/export/csv` | `GET` | Download filtered catalog as RFC 4180 CSV | `200` |
| `/api/books/bulk` | `POST` | Bulk insert up to 50 validated books | `201` |
| `/api/books` | `GET` | Search, filter, sort & paginate books | `200` |
| `/api/books/:id` | `GET` | Get a single book by MongoDB ObjectId | `200` |
| `/api/books` | `POST` | Create a new book | `201` |
| `/api/books/:id` | `PUT` | Full validated update | `200` |
| `/api/books/:id` | `PATCH` | Partial field update | `200` |
| `/api/books/:id` | `DELETE` | Delete a book by ID | `200` |

---

## Project Structure

```text
online-bookstore-api/
├── middleware/
│   ├── errorHandler.js      # 404 & global JSON error handler
│   ├── logger.js            # X-Request-Id tracing & latency logger
│   └── security.js          # Security headers, CORS & rate limiter
├── models/
│   └── Book.js              # Mongoose schema, virtuals & text/compound indexes
├── public/
│   ├── docs.html            # Interactive OpenAPI 3.0 Explorer
│   └── index.html           # Full Bookstore Admin Dashboard
├── routes/
│   └── books.js             # CRUD, PATCH, bulk, stats, genres, CSV, search & pagination
├── openapi.js               # OpenAPI 3.0.3 spec generator
├── postman_collection.json  # Complete Postman v2.1 test collection
├── server.js                # Express app entry point & cached MongoDB connection
├── vercel.json              # Optional Vercel deployment config
├── .env                     # Placeholder environment variables (no secrets)
├── .env.example
└── package.json
```

---

## Local Setup

```bash
npm install
# Set MONGODB_URI in .env
npm run dev   # or: npm start
```

Open `http://localhost:5000` for the Dashboard, or `http://localhost:5000/api/docs` for the API Explorer.
