const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const PACKAGING_CATEGORIES = [
  'Platform Polybag',
  'Garment Cover',
  'Tags & Labels',
  'Tape & Stickers',
  'Inserts & Cards',
  'Other',
];

const PACKAGING_PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon'];
const PACKAGING_UNITS = ['pcs', 'rolls', 'meters', 'sheets'];

const packagingItemSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Packaging item name is required'],
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      enum: PACKAGING_CATEGORIES,
      required: true,
      default: 'Other',
    },
    platform: {
      type: String,
      enum: PACKAGING_PLATFORMS,
      default: 'All',
    },
    unit: {
      type: String,
      enum: PACKAGING_UNITS,
      default: 'pcs',
    },
    currentStock: {
      type: Number,
      default: 0,
      min: [0, 'Current stock cannot be negative'],
    },
    lowStockThreshold: {
      type: Number,
      default: 50,
      min: 0,
    },
    lastBundleCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastBundleQty: {
      type: Number,
      default: 1,
      min: 1,
    },
    costPerUnit: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

module.exports = createModel('PackagingItem', packagingItemSchema);
module.exports.PACKAGING_CATEGORIES = PACKAGING_CATEGORIES;
module.exports.PACKAGING_PLATFORMS = PACKAGING_PLATFORMS;
module.exports.PACKAGING_UNITS = PACKAGING_UNITS;
