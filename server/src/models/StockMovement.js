const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const stockMovementSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  itemType: {
    type: String,
    enum: ['ProductVariant', 'PackagingItem'],
    required: true,
  },
  itemName: {
    type: String,
    required: true,
    trim: true,
  },
  skuOrCategory: {
    type: String,
    default: '',
    trim: true,
  },
  color: {
    type: String,
    default: '',
    trim: true,
  },
  changeType: {
    type: String,
    enum: [
      'Restock',
      'Manufacturer Inward',
      'Wastage/Damage',
      'Manual Adjustment',
      'Order Dispatch',
      'Return QC Hold',
      'Return Restock',
    ],
    required: true,
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    default: null,
    index: true,
  },
  activityDate: {
    type: Date,
    default: null,
  },
  sizeBreakdown: {
    type: String,
    default: '',
    trim: true,
  },
  delta: {
    type: Number,
    required: true,
  },
  balanceAfter: {
    type: Number,
    required: true,
  },
  unitCost: {
    type: Number,
    default: 0,
  },
  note: {
    type: String,
    default: '',
    trim: true,
    maxlength: 300,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

module.exports = createModel('StockMovement', stockMovementSchema);
