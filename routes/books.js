const express = require('express');
const mongoose = require('mongoose');
const Book = require('../models/Book');
const { requireOwner, protectWriteRoutes } = require('../middleware/auth');

const router = express.Router();

const MAX_LIMIT = 100;
const MAX_BULK_ITEMS = 50;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

const ALLOWED_SORT_FIELDS = {
  price: { price: 1 },
  '-price': { price: -1 },
  title: { title: 1 },
  '-title': { title: -1 },
  author: { author: 1 },
  '-author': { author: -1 },
  rating: { rating: 1 },
  '-rating': { rating: -1 },
  publishedDate: { publishedDate: 1 },
  '-publishedDate': { publishedDate: -1 },
  createdAt: { createdAt: 1 },
  '-createdAt': { createdAt: -1 },
  quantity: { quantity: 1 },
  '-quantity': { quantity: -1 },
};

/**
 * Escapes special regular expression characters so user search input
 * is matched literally and safely (prevents regex injection / ReDoS).
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Escapes a single value for RFC 4180 CSV export.
 */
const csvEscape = (value) => {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Parses a positive integer query parameter strictly.
 * Returns null if the value is invalid.
 */
const parsePositiveInt = (rawValue, fallback) => {
  if (rawValue === undefined) {
    return fallback;
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const parsed = Number.parseInt(str, 10);
  return parsed >= 1 ? parsed : null;
};

/**
 * Validates and sanitizes a book payload.
 * When `isPartial` is false (POST/PUT), title, author, and price are required.
 * When `isPartial` is true (PATCH), only provided fields are validated and included.
 */
const validateBookPayload = (body, { isPartial = false } = {}) => {
  const errors = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a valid JSON object'], data: null };
  }

  const {
    title,
    author,
    genre,
    price,
    publishedDate,
    inStock,
    isbn,
    description,
    quantity,
    rating,
  } = body;

  const data = {};

  if (!isPartial || title !== undefined) {
    if (typeof title !== 'string' || title.trim().length === 0) {
      errors.push('title is required and must be a non-empty string');
    } else if (title.trim().length > 200) {
      errors.push('title cannot exceed 200 characters');
    } else {
      data.title = title.trim();
    }
  }

  if (!isPartial || author !== undefined) {
    if (typeof author !== 'string' || author.trim().length === 0) {
      errors.push('author is required and must be a non-empty string');
    } else if (author.trim().length > 120) {
      errors.push('author cannot exceed 120 characters');
    } else {
      data.author = author.trim();
    }
  }

  if (!isPartial || price !== undefined) {
    if (
      price === undefined ||
      price === null ||
      typeof price !== 'number' ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      errors.push('price is required and must be a non-negative number');
    } else {
      data.price = Number(price.toFixed(2));
    }
  }

  if (genre !== undefined) {
    if (typeof genre !== 'string') {
      errors.push('genre must be a string');
    } else if (genre.trim().length > 60) {
      errors.push('genre cannot exceed 60 characters');
    } else {
      data.genre = genre.trim() || 'General';
    }
  }

  if (publishedDate !== undefined) {
    if (publishedDate === null || publishedDate === '') {
      data.publishedDate = null;
    } else {
      const date = new Date(publishedDate);
      if (Number.isNaN(date.getTime())) {
        errors.push('publishedDate must be a valid date');
      } else {
        data.publishedDate = date;
      }
    }
  }

  if (inStock !== undefined) {
    if (typeof inStock !== 'boolean') {
      errors.push('inStock must be a boolean');
    } else {
      data.inStock = inStock;
    }
  }

  if (isbn !== undefined) {
    if (typeof isbn !== 'string') {
      errors.push('isbn must be a string');
    } else if (isbn.trim().length > 32) {
      errors.push('isbn cannot exceed 32 characters');
    } else {
      data.isbn = isbn.trim();
    }
  }

  if (description !== undefined) {
    if (typeof description !== 'string') {
      errors.push('description must be a string');
    } else if (description.trim().length > 2000) {
      errors.push('description cannot exceed 2000 characters');
    } else {
      data.description = description.trim();
    }
  }

  if (quantity !== undefined) {
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      errors.push('quantity must be a non-negative integer');
    } else {
      data.quantity = quantity;
    }
  }

  if (rating !== undefined) {
    if (typeof rating !== 'number' || !Number.isFinite(rating) || rating < 0 || rating > 5) {
      errors.push('rating must be a number between 0 and 5');
    } else {
      data.rating = Number(rating.toFixed(1));
    }
  }

  if (isPartial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('Provide at least one valid field to update');
  }

  if (errors.length > 0) {
    return { errors, data: null };
  }

  return { errors: [], data };
};

/**
 * Builds a MongoDB query filter object from request query parameters.
 */
const buildFilterFromQuery = (query) => {
  const { q, author, genre, title, inStock, minPrice, maxPrice } = query;
  const filter = {};

  if (typeof q === 'string' && q.trim().length > 0) {
    const regex = { $regex: escapeRegex(q.trim()), $options: 'i' };
    filter.$or = [
      { title: regex },
      { author: regex },
      { genre: regex },
      { isbn: regex },
      { description: regex },
    ];
  }

  if (typeof author === 'string' && author.trim().length > 0) {
    filter.author = { $regex: escapeRegex(author.trim()), $options: 'i' };
  }

  if (typeof genre === 'string' && genre.trim().length > 0) {
    filter.genre = { $regex: escapeRegex(genre.trim()), $options: 'i' };
  }

  if (typeof title === 'string' && title.trim().length > 0) {
    filter.title = { $regex: escapeRegex(title.trim()), $options: 'i' };
  }

  if (inStock !== undefined && String(inStock).trim() !== '') {
    const val = String(inStock).trim().toLowerCase();
    if (val === 'true' || val === '1') {
      filter.inStock = true;
    } else if (val === 'false' || val === '0') {
      filter.inStock = false;
    } else {
      return { error: 'Query parameter "inStock" must be "true" or "false"' };
    }
  }

  const priceFilter = {};
  if (minPrice !== undefined && String(minPrice).trim() !== '') {
    const parsedMin = Number(minPrice);
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      return { error: 'Query parameter "minPrice" must be a non-negative number' };
    }
    priceFilter.$gte = parsedMin;
  }

  if (maxPrice !== undefined && String(maxPrice).trim() !== '') {
    const parsedMax = Number(maxPrice);
    if (!Number.isFinite(parsedMax) || parsedMax < 0) {
      return { error: 'Query parameter "maxPrice" must be a non-negative number' };
    }
    priceFilter.$lte = parsedMax;
  }

  if (
    priceFilter.$gte !== undefined &&
    priceFilter.$lte !== undefined &&
    priceFilter.$gte > priceFilter.$lte
  ) {
    return { error: '"minPrice" cannot be greater than "maxPrice"' };
  }

  if (Object.keys(priceFilter).length > 0) {
    filter.price = priceFilter;
  }

  return { filter };
};

/**
 * Validates that a route :id parameter is a valid MongoDB ObjectId.
 */
const ensureValidObjectId = (id, res) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: `Invalid book ID format: "${id}"`,
    });
    return false;
  }
  return true;
};

/**
 * GET /api/books/stats
 * Aggregated inventory analytics powered by MongoDB Aggregation Pipeline.
 */
router.get('/stats', async (_req, res, next) => {
  try {
    const [summaryResult, genreBreakdown] = await Promise.all([
      Book.aggregate([
        {
          $group: {
            _id: null,
            totalBooks: { $sum: 1 },
            inStockCount: { $sum: { $cond: ['$inStock', 1, 0] } },
            outOfStockCount: { $sum: { $cond: ['$inStock', 0, 1] } },
            totalUnits: {
              $sum: { $ifNull: ['$quantity', 1] },
            },
            totalInventoryValue: {
              $sum: {
                $cond: [
                  '$inStock',
                  { $multiply: ['$price', { $ifNull: ['$quantity', 1] }] },
                  0,
                ],
              },
            },
            averagePrice: { $avg: '$price' },
            minPrice: { $min: '$price' },
            maxPrice: { $max: '$price' },
            averageRating: { $avg: { $ifNull: ['$rating', 0] } },
          },
        },
      ]),
      Book.aggregate([
        {
          $group: {
            _id: { $ifNull: ['$genre', 'General'] },
            count: { $sum: 1 },
            averagePrice: { $avg: '$price' },
            inStockCount: { $sum: { $cond: ['$inStock', 1, 0] } },
          },
        },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 12 },
      ]),
    ]);

    const raw = summaryResult[0] || {
      totalBooks: 0,
      inStockCount: 0,
      outOfStockCount: 0,
      totalUnits: 0,
      totalInventoryValue: 0,
      averagePrice: 0,
      minPrice: 0,
      maxPrice: 0,
      averageRating: 0,
    };

    const round2 = (n) => Number((n || 0).toFixed(2));

    return res.status(200).json({
      success: true,
      currency: 'PKR',
      data: {
        totalBooks: raw.totalBooks,
        inStockCount: raw.inStockCount,
        outOfStockCount: raw.outOfStockCount,
        totalUnits: raw.totalUnits,
        totalInventoryValue: round2(raw.totalInventoryValue),
        averagePrice: round2(raw.averagePrice),
        minPrice: round2(raw.minPrice),
        maxPrice: round2(raw.maxPrice),
        averageRating: Number((raw.averageRating || 0).toFixed(1)),
        totalGenres: genreBreakdown.length,
        genres: genreBreakdown.map((g) => ({
          genre: g._id || 'General',
          count: g.count,
          inStockCount: g.inStockCount,
          averagePrice: round2(g.averagePrice),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/books/genres
 * Returns distinct genres along with book counts.
 */
router.get('/genres', async (_req, res, next) => {
  try {
    const genres = await Book.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$genre', 'General'] },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return res.status(200).json({
      success: true,
      count: genres.length,
      data: genres.map((g) => ({ genre: g._id || 'General', count: g.count })),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/books/export/csv
 * Downloads filtered bookstore catalog as an RFC 4180 CSV file.
 */
router.get('/export/csv', async (req, res, next) => {
  try {
    const { filter, error } = buildFilterFromQuery(req.query);
    if (error) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: error,
      });
    }

    const books = await Book.find(filter).sort({ createdAt: -1 });
    const header = [
      'ID',
      'Title',
      'Author',
      'Genre',
      'Price (PKR)',
      'Quantity',
      'In Stock',
      'Rating',
      'ISBN',
      'Published Date',
      'Description',
    ].join(',');

    const rows = books.map((b) =>
      [
        b._id,
        b.title,
        b.author,
        b.genre || 'General',
        b.price,
        b.quantity ?? 1,
        b.inStock,
        b.rating ?? 0,
        b.isbn || '',
        b.publishedDate ? new Date(b.publishedDate).toISOString().split('T')[0] : '',
        b.description || '',
      ]
        .map(csvEscape)
        .join(',')
    );

    const csvContent = [header, ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bookstore-catalog.csv"');
    return res.status(200).send(csvContent);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/books/convert-currency
 * Owner-only utility to multiply all existing book prices by an exchange rate (e.g., USD -> PKR).
 */
router.post('/convert-currency', requireOwner, async (req, res, next) => {
  try {
    const rawRate = req.body?.rate;
    const rate = rawRate === undefined ? 278 : Number(rawRate);

    if (!Number.isFinite(rate) || rate <= 0 || rate > 10000) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'rate must be a positive number between 0 and 10000',
      });
    }

    const result = await Book.updateMany({}, [
      {
        $set: {
          price: { $round: [{ $multiply: ['$price', rate] }, 0] },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: `Converted ${result.modifiedCount} book price(s) using rate ×${rate} to PKR`,
      currency: 'PKR',
      rate,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/books/bulk
 * Bulk creates up to 50 validated books in a single request (owner-protected).
 */
router.post('/bulk', protectWriteRoutes, async (req, res, next) => {
  try {
    const rawItems = Array.isArray(req.body) ? req.body : req.body?.books;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'Provide a non-empty array of books in the request body (or under "books")',
      });
    }

    if (rawItems.length > MAX_BULK_ITEMS) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: `Bulk insert is limited to ${MAX_BULK_ITEMS} books per request`,
      });
    }

    const validDocs = [];
    const invalidEntries = [];

    rawItems.forEach((item, index) => {
      const { errors, data } = validateBookPayload(item);
      if (errors.length > 0) {
        invalidEntries.push({ index, errors });
      } else {
        validDocs.push(data);
      }
    });

    if (invalidEntries.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: `${invalidEntries.length} book(s) failed validation`,
        details: invalidEntries,
      });
    }

    const createdBooks = await Book.insertMany(validDocs, { ordered: true });

    return res.status(201).json({
      success: true,
      message: `${createdBooks.length} book(s) created successfully`,
      count: createdBooks.length,
      data: createdBooks,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/books
 * Get all books with search (q, author, genre, title), filtering (inStock, minPrice, maxPrice),
 * sorting (sort), and pagination (page, limit).
 */
router.get('/', async (req, res, next) => {
  try {
    const { page: rawPage, limit: rawLimit, sort: rawSort } = req.query;

    const page = parsePositiveInt(rawPage, DEFAULT_PAGE);
    const limit = parsePositiveInt(rawLimit, DEFAULT_LIMIT);

    if (page === null) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'Query parameter "page" must be a positive integer',
      });
    }

    if (limit === null || limit > MAX_LIMIT) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: `Query parameter "limit" must be a positive integer between 1 and ${MAX_LIMIT}`,
      });
    }

    const sortKey = typeof rawSort === 'string' && rawSort.trim() ? rawSort.trim() : '-createdAt';
    const sortSpec = ALLOWED_SORT_FIELDS[sortKey];
    if (!sortSpec) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: `Invalid sort field "${sortKey}". Allowed: ${Object.keys(ALLOWED_SORT_FIELDS).join(', ')}`,
      });
    }

    const { filter, error } = buildFilterFromQuery(req.query);
    if (error) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: error,
      });
    }

    const skip = (page - 1) * limit;

    const [books, totalBooks] = await Promise.all([
      Book.find(filter).sort(sortSpec).skip(skip).limit(limit),
      Book.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalBooks / limit);

    return res.status(200).json({
      success: true,
      currency: 'PKR',
      count: books.length,
      sort: sortKey,
      pagination: {
        totalBooks,
        totalPages,
        currentPage: page,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: books,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/books/:id
 * Get a single book by its MongoDB ID.
 */
router.get('/:id', async (req, res, next) => {
  try {
    if (!ensureValidObjectId(req.params.id, res)) {
      return undefined;
    }

    const book = await Book.findById(req.params.id);

    if (!book) {
      return res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Book with ID "${req.params.id}" not found`,
      });
    }

    return res.status(200).json({
      success: true,
      data: book,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/books
 * Add a new book to the store.
 */
router.post('/', protectWriteRoutes, async (req, res, next) => {
  try {
    const { errors, data } = validateBookPayload(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Invalid book data provided',
        details: errors,
      });
    }

    const book = await Book.create(data);

    return res.status(201).json({
      success: true,
      message: 'Book created successfully',
      data: book,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/books/:id
 * Full update of an existing book by its MongoDB ID (validates all required fields).
 */
router.put('/:id', protectWriteRoutes, async (req, res, next) => {
  try {
    if (!ensureValidObjectId(req.params.id, res)) {
      return undefined;
    }

    const { errors, data } = validateBookPayload(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Invalid book data provided',
        details: errors,
      });
    }

    const updatedBook = await Book.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!updatedBook) {
      return res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Book with ID "${req.params.id}" not found`,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Book updated successfully',
      data: updatedBook,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/books/:id
 * Partial update of an existing book (e.g., toggle inStock or adjust price/quantity).
 */
router.patch('/:id', protectWriteRoutes, async (req, res, next) => {
  try {
    if (!ensureValidObjectId(req.params.id, res)) {
      return undefined;
    }

    const { errors, data } = validateBookPayload(req.body, { isPartial: true });

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Invalid update data provided',
        details: errors,
      });
    }

    const updatedBook = await Book.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!updatedBook) {
      return res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Book with ID "${req.params.id}" not found`,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Book partially updated successfully',
      data: updatedBook,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/books/:id
 * Delete a book by its MongoDB ID.
 */
router.delete('/:id', protectWriteRoutes, async (req, res, next) => {
  try {
    if (!ensureValidObjectId(req.params.id, res)) {
      return undefined;
    }

    const deletedBook = await Book.findByIdAndDelete(req.params.id);

    if (!deletedBook) {
      return res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Book with ID "${req.params.id}" not found`,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Book deleted successfully',
      data: deletedBook,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
