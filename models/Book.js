const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Book title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    author: {
      type: String,
      required: [true, 'Book author is required'],
      trim: true,
      maxlength: [120, 'Author name cannot exceed 120 characters'],
    },
    genre: {
      type: String,
      trim: true,
      default: 'General',
      maxlength: [60, 'Genre cannot exceed 60 characters'],
    },
    price: {
      type: Number,
      required: [true, 'Book price is required'],
      min: [0, 'Price must be a non-negative number'],
    },
    publishedDate: {
      type: Date,
    },
    inStock: {
      type: Boolean,
      default: true,
    },
    // Advanced optional catalog fields
    isbn: {
      type: String,
      trim: true,
      maxlength: [32, 'ISBN cannot exceed 32 characters'],
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: '',
    },
    quantity: {
      type: Number,
      min: [0, 'Quantity must be a non-negative integer'],
      default: 1,
    },
    rating: {
      type: Number,
      min: [0, 'Rating must be between 0 and 5'],
      max: [5, 'Rating must be between 0 and 5'],
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual field for total stock value of this book entry
bookSchema.virtual('inventoryValue').get(function computeValue() {
  const qty = Number.isFinite(this.quantity) ? this.quantity : 1;
  return Number((this.price * (this.inStock ? qty : 0)).toFixed(2));
});

// Indexes for fast filtering, sorting, and keyword search
bookSchema.index({ author: 1, genre: 1 });
bookSchema.index({ price: 1, inStock: 1 });
bookSchema.index({ createdAt: -1 });
bookSchema.index({ title: 'text', author: 'text', genre: 'text', description: 'text' });

module.exports = mongoose.model('Book', bookSchema);
