const mongoose = require('mongoose');
const brand = require('../config/brand');
const { createModel } = require('../config/inMemoryModel');

const variantSchema = new mongoose.Schema({
  sku: {
    type: String,
    required: [true, 'Variant SKU is required'],
    trim: true,
    uppercase: true,
    maxlength: 60,
  },
  color: {
    type: String,
    required: [true, 'Variant color is required'],
    trim: true,
    maxlength: 50,
  },
  size: {
    type: String,
    required: [true, 'Variant size is required'],
    trim: true,
    maxlength: 30,
  },
  costPrice: {
    type: Number,
    required: [true, 'Cost price is required'],
    min: [0, 'Cost price cannot be negative'],
  },
  stock: {
    type: Number,
    default: 0,
    min: [0, 'Stock cannot be negative'],
  },
  lowStockThreshold: {
    type: Number,
    default: 5,
    min: 0,
  },
});

const productSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Product title is required'],
      trim: true,
      maxlength: 140,
    },
    brand: {
      type: String,
      default: () => brand.defaultBrandName,
      trim: true,
      maxlength: 80,
    },
    category: {
      type: String,
      default: 'Track Pants',
      trim: true,
      maxlength: 80,
    },
    hsnCode: {
      type: String,
      default: '6103',
      trim: true,
      maxlength: 20,
    },
    gstPct: {
      type: Number,
      default: 5,
      min: 0,
      max: 28,
    },
    supplierName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    extraTagPackingCost: {
      type: Number,
      default: 0,
      min: [0, 'Extra tag/packing cost cannot be negative'],
    },
    purchaseDate: {
      type: Date,
      default: Date.now,
    },
    imageUrl: {
      type: String,
      default: '',
      maxlength: 350000,
    },
    variants: {
      type: [variantSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one SKU variant is required',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = createModel('Product', productSchema);
