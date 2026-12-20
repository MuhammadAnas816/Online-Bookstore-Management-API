# Online Bookstore Management API

**Course:** Web Technologies (CS 224) — Assignment No. 02  
**Department:** Computer Science, University of Engineering & Technology, Peshawar  
**Student:** Muhammad Anas (`24PWDSC0186`, 5th Semester)  
**Live API URL (Railway):** https://online-bookstore-management-api-production.up.railway.app  
**Tech Stack:** Node.js, Express, MongoDB, Mongoose, dotenv

---

## Features

- Full RESTful CRUD API for managing bookstore inventory (`/api/books`)
- MongoDB schema validation via Mongoose (`models/Book.js`)
- Request validation on both `POST` and `PUT` with clear JSON error details
- Case-insensitive search by `author`, `genre`, and optional `title`
- Pagination support (`page`, `limit`) with complete pagination metadata
- Request logging middleware (HTTP method, endpoint, timestamp, status code, duration)
- Global error handler & 404 handler returning structured JSON responses
- Vercel serverless deployment ready (`vercel.json`)
- Ready-to-import Postman collection (`postman_collection.json`)

---

## Project Structure

```text
online-bookstore-api/
├── middleware/
│   ├── errorHandler.js    # 404 handler & global JSON error handler
│   └── logger.js          # Request logger middleware
├── models/
│   └── Book.js            # Mongoose Book schema & model
├── routes/
│   └── books.js           # RESTful /api/books routes (CRUD, search, pagination)
├── .env                   # Placeholder environment variables (no real credentials)
├── .env.example           # Environment variable template
├── .gitignore
├── package.json
├── postman_collection.json
├── README.md
├── server.js              # Express app entry point & MongoDB connection
└── vercel.json            # Vercel deployment configuration
```

---

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**  
   Open `.env` (or copy `.env.example` to `.env`) and set your MongoDB connection string:
   ```env
   PORT=5000
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/bookstore?retryWrites=true&w=majority
   NODE_ENV=development
   ```
   For a local MongoDB server:
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/bookstore
   ```

3. **Run the server:**
   - Production: `npm start`
   - Development (auto-reload with `nodemon`): `npm run dev`

   The API will be available at `http://localhost:5000`.

---

## Book Schema (`models/Book.js`)

| Field           | Type      | Required | Default | Notes                              |
| --------------- | --------- | -------- | ------- | ---------------------------------- |
| `title`         | `String`  | Yes      | —       | Trimmed, must be non-empty         |
| `author`        | `String`  | Yes      | —       | Trimmed, must be non-empty         |
| `genre`         | `String`  | No       | `""`    | Trimmed                            |
| `price`         | `Number`  | Yes      | —       | Must be a non-negative number      |
| `publishedDate` | `Date`    | No       | —       | Valid ISO date string              |
| `inStock`       | `Boolean` | No       | `true`  | Availability flag                  |
| `createdAt`     | `Date`    | Auto     | —       | Managed by Mongoose `timestamps`   |
| `updatedAt`     | `Date`    | Auto     | —       | Managed by Mongoose `timestamps`   |

---

## API Endpoints

| Endpoint         | Method   | Description                                               | Success Status |
| ---------------- | -------- | --------------------------------------------------------- | -------------- |
| `/`              | `GET`    | API overview & endpoint list                              | `200 OK`       |
| `/api/health`    | `GET`    | Server & MongoDB connection status                        | `200 OK`       |
| `/api/books`     | `GET`    | Get all books (supports search & pagination query params) | `200 OK`       |
| `/api/books/:id` | `GET`    | Get a single book by MongoDB ID                           | `200 OK`       |
| `/api/books`     | `POST`   | Add a new book                                            | `201 Created`  |
| `/api/books/:id` | `PUT`    | Update an existing book by ID                             | `200 OK`       |
| `/api/books/:id` | `DELETE` | Delete a book by ID                                       | `200 OK`       |

### HTTP Status Codes

- `200` — Request succeeded
- `201` — Book created successfully
- `400` — Bad request (missing/invalid fields, invalid JSON, invalid ObjectId, invalid pagination params)
- `404` — Not found (book ID or route does not exist)
- `503` — Database connection unavailable
- `500` — Unexpected internal server error

---

## Request & Response Examples

### 1. Create a Book — `POST /api/books`

**Request Body:**
```json
{
  "title": "Clean Code",
  "author": "Robert C. Martin",
  "genre": "Programming",
  "price": 34.99,
  "publishedDate": "2008-08-01",
  "inStock": true
}
```

**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Book created successfully",
  "data": {
    "_id": "67653f8b4a12c30012ab3456",
    "title": "Clean Code",
    "author": "Robert C. Martin",
    "genre": "Programming",
    "price": 34.99,
    "publishedDate": "2008-08-01T00:00:00.000Z",
    "inStock": true,
    "createdAt": "2026-12-20T11:55:00.000Z",
    "updatedAt": "2026-12-20T11:55:00.000Z",
    "__v": 0
  }
}
```

### 2. Search & Pagination — `GET /api/books?author=martin&genre=programming&page=1&limit=10`

- `author`: Case-insensitive partial match
- `genre`: Case-insensitive partial match
- `title`: *(optional)* Case-insensitive partial match
- `page`: Positive integer (default: `1`)
- `limit`: Positive integer between `1` and `100` (default: `10`)

**Response (`200 OK`):**
```json
{
  "success": true,
  "count": 1,
  "pagination": {
    "totalBooks": 1,
    "totalPages": 1,
    "currentPage": 1,
    "limit": 10,
    "hasNextPage": false,
    "hasPrevPage": false
  },
  "data": [
    {
      "_id": "67653f8b4a12c30012ab3456",
      "title": "Clean Code",
      "author": "Robert C. Martin",
      "genre": "Programming",
      "price": 34.99,
      "publishedDate": "2008-08-01T00:00:00.000Z",
      "inStock": true
    }
  ]
}
```

### 3. Validation Error Example — `POST /api/books`

**Response (`400 Bad Request`):**
```json
{
  "success": false,
  "error": "Validation Error",
  "message": "Invalid book data provided",
  "details": [
    "title is required and must be a non-empty string",
    "author is required and must be a non-empty string",
    "price is required and must be a non-negative number"
  ]
}
```

---

## Testing with Postman

Import `postman_collection.json` into Postman. The collection includes:
- API overview & health check
- All 5 CRUD endpoints (creating a book automatically saves `bookId` for follow-up requests)
- Search by `author` & `genre` and pagination queries
- Error handling cases (`400` validation error, `400` invalid ID, `404` non-existent book, `404` invalid route)

---

## Deploying to Vercel

1. Push this repository to GitHub (`.env` and `node_modules` are ignored by `.gitignore`).
2. Import the repository on [Vercel](https://vercel.com/).
3. Add the environment variable `MONGODB_URI` (your MongoDB Atlas connection string) in **Project Settings → Environment Variables**.
4. Ensure your MongoDB Atlas Network Access allows connections from Vercel (`0.0.0.0/0` or Vercel IP ranges).
5. Deploy — Vercel uses `vercel.json` automatically to route all requests to `server.js`.
