# BookVault — Online Bookstore Management API (`v3.1.0`)

![CI](https://github.com/MuhammadAnas816/Online-Bookstore-Management-API/actions/workflows/ci.yml/badge.svg)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?logo=mongodb&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=openapiinitiative&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

Production-ready Bookstore Inventory & Pricing API built with **Node.js, Express, and MongoDB (Mongoose)**, featuring **Pakistani Rupee (PKR / Rs.)** pricing, **HMAC-SHA256 Owner Authentication**, a commercial **SaaS sidebar dashboard**, **OpenAPI 3.0 Explorer**, **Aggregation Analytics**, **Bulk Insert**, **Currency Conversion**, and **CSV Export**.

### Live Links
- **BookVault Dashboard:** https://online-bookstore-management-api-production.up.railway.app
- **Interactive API Explorer:** https://online-bookstore-management-api-production.up.railway.app/api/docs
- **OpenAPI 3.0.3 JSON Spec:** https://online-bookstore-management-api-production.up.railway.app/api/openapi.json
- **Health & Diagnostics:** https://online-bookstore-management-api-production.up.railway.app/api/health
- **Analytics (PKR):** https://online-bookstore-management-api-production.up.railway.app/api/books/stats

---

## Owner Login (2-Step Email OTP)

All catalog write operations (`POST`, `PUT`, `PATCH`, `DELETE`, `bulk`, `convert-currency`) are protected by **2-step Email OTP authentication** (`POST /api/auth/request-otp` → `POST /api/auth/verify-otp`) issuing **HMAC-SHA256 signed Bearer tokens**. Password login (`POST /api/auth/login`) is disabled by default so OTP cannot be bypassed.

| Variable | Description |
| --- | --- |
| `OWNER_EMAIL` | Authorized store owner email address that receives OTPs |
| `OWNER_NAME` | Display name shown in the dashboard sidebar |
| `SMTP_USER` | Sender Gmail address (auto-detects `smtp.gmail.com:465`) |
| `SMTP_PASS` | 16-character **Google App Password** (NOT your regular Gmail password) |
| `AUTH_SECRET` | Random secret used to sign Bearer tokens & hash OTPs |
| `REQUIRE_AUTH` | `true` (default); set `false` only for open unauthenticated demos |
| `ALLOW_PASSWORD_LOGIN` | `false` (default); set `true` only to re-enable legacy password login |

### OTP Security Features
- Cryptographically secure 6-digit code (`crypto.randomInt`)
- Stored only as an **HMAC-SHA256 hash** (never plaintext)
- **5-minute expiration**, single-use consumption on verification
- **60-second resend cooldown** + **5-attempt lockout**
- Constant-time comparison (`crypto.timingSafeEqual`)

---

## Features

- **BookVault SaaS Dashboard (`GET /`):**
  - Clean commercial sidebar shell (**Book Catalog**, **Analytics & Stock**, **API Activity Log**, **Owner Settings**, **API Explorer**)
  - Full **Pakistani Rupee (PKR / Rs.)** formatting using `en-PK` locale & tabular numbers
  - **Guest Mode** (browse, search, filter, sort, view details, export CSV) vs **Owner Mode** (full CRUD, stock toggle, seed PKR samples, 1-click **USD → PKR** currency converter)
  - Dark & Light themes (persisted in `localStorage`), **Table / Cards** view switcher with aligned 2-line titles, price-range filters (`Min Rs.` / `Max Rs.`), and keyboard shortcuts (`/` search, `Esc` close)
- **Authentication:** `GET /api/auth/config`, `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`, `GET /api/auth/me`, `POST /api/auth/logout` powered by **Nodemailer + SMTP** with constant-time verification (`crypto.timingSafeEqual`) and dedicated rate limiting (`30 req/min`).
- **PKR Currency Tools:** `POST /api/books/convert-currency` (owner-only) converts existing catalog prices by an exchange rate (default `× 278`), plus CSV export with `Price (PKR)` column.
- **Analytics, Search & Utilities:** `GET /api/books/stats`, `GET /api/books/genres`, `POST /api/books/bulk`, `GET /api/books/export/csv`, `?q=`, `?author=`, `?genre=`, `?inStock=`, `?minPrice=`, `?maxPrice=`, `?sort=`, `?page=`, `?limit=`.
- **Security, Testing & CI:** Security headers, CORS, sliding-window rate limiter, `X-Request-Id` tracing, graceful `SIGTERM`/`SIGINT` shutdown, **16 unit tests** (`npm test`), and **GitHub Actions CI** (`.github/workflows/ci.yml`).

---

## Local Setup & Testing

```bash
npm install
# Configure MONGODB_URI (and optional OWNER_EMAIL / OWNER_PASSWORD / AUTH_SECRET) in .env
npm test       # Run 16 automated unit tests (node:test)
npm run check  # Syntax-check all backend modules
npm run dev    # Start with nodemon auto-reload (or: npm start)
```

---

## License

Released under the [MIT License](LICENSE).
