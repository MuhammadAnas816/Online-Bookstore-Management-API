const express = require('express');
const mongoose = require('mongoose');
const Book = require('../models/Book');

const router = express.Router();

const MAX_LIMIT = 100;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

/**
 * Escapes special regular expression characters so user search input
 * is matched literally and safely.
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
 * Validates and sanitizes the request payload for POST and PUT requests.
 * Ensures required fields (title, author, price) are present and valid.
 */
const validateBookPayload = (body) => {
  const errors = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a valid JSON object'], data: null };
  }

  const { title, author, genre, price, publishedDate, inStock } = body;

  if (typeof title !== 'string' || title.trim().length === 0) {
    errors.push('title is required and must be a non-empty string');
  }

  if (typeof author !== 'string' || author.trim().length === 0) {
    errors.push('author is required and must be a non-empty string');
  }

  if (
    price === undefined ||
    price === null ||
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < 0
  ) {
    errors.push('price is required and must be a non-negative number');
  }

  if (genre !== undefined && typeof genre !== 'string') {
    errors.push('genre must be a string');
  }

  let parsedPublishedDate;
  if (publishedDate !== undefined && publishedDate !== null && publishedDate !== '') {
    const date = new Date(publishedDate);
    if (Number.isNaN(date.getTime())) {
      errors.push('publishedDate must be a valid date');
    } else {
      parsedPublishedDate = date;
    }
  } else if (publishedDate === null) {
    parsedPublishedDate = null;
  }

  if (inStock !== undefined && typeof inStock !== 'boolean') {
    errors.push('inStock must be a boolean');
  }

  if (errors.length > 0) {
    return { errors, data: null };
  }

  const data = {
    title: title.trim(),
    author: author.trim(),
    price,
  };

  if (genre !== undefined) {
    data.genre = genre.trim();
  }
  if (publishedDate !== undefined) {
    data.publishedDate = publishedDate === '' ? null : parsedPublishedDate;
  }
  if (inStock !== undefined) {
    data.inStock = inStock;
  }

  return { errors: [], data };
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
 * GET /api/books
 * Get all books with optional search (author, genre, title) and pagination (page, limit).
 */
router.get('/', async (req, res, next) => {
  try {
    const { author, genre, title, page: rawPage, limit: rawLimit } = req.query;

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

    const filter = {};

    if (typeof author === 'string' && author.trim().length > 0) {
      filter.author = { $regex: escapeRegex(author.trim()), $options: 'i' };
    }

    if (typeof genre === 'string' && genre.trim().length > 0) {
      filter.genre = { $regex: escapeRegex(genre.trim()), $options: 'i' };
    }

    if (typeof title === 'string' && title.trim().length > 0) {
      filter.title = { $regex: escapeRegex(title.trim()), $options: 'i' };
    }

    const skip = (page - 1) * limit;

    const [books, totalBooks] = await Promise.all([
      Book.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Book.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalBooks / limit);

    return res.status(200).json({
      success: true,
      count: books.length,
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
router.post('/', async (req, res, next) => {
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
 * Update an existing book by its MongoDB ID.
 */
router.put('/:id', async (req, res, next) => {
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
 * DELETE /api/books/:id
 * Delete a book by its MongoDB ID.
 */
router.delete('/:id', async (req, res, next) => {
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
