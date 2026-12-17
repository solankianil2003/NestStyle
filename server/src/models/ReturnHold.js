const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const RETURN_HOLD_STATUSES = ['Pending QC', 'Needs Wash', 'Restocked', 'Damaged'];
const RETURN_HOLD_TYPES = ['RTO', 'Customer Return'];
const RETURN_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

const returnHoldSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    orderNumber: {
      type: String,
      default: '',
      trim: true,
    },
    platform: {
      type: String,
      enum: RETURN_PLATFORMS,
      required: true,
    },
    returnType: {
      type: String,
      enum: RETURN_HOLD_TYPES,
      required: true,
    },
    returnDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    sku: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    productTitle: {
      type: String,
      required: true,
      trim: true,
    },
    color: {
      type: String,
      default: '',
      trim: true,
    },
    size: {
      type: String,
      default: '',
      trim: true,
    },
    qty: {
      type: Number,
      required: true,
      min: [1, 'Hold quantity must be at least 1'],
    },
    remainingQty: {
      type: Number,
      required: true,
      min: 0,
    },
    unitCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    sunkPackagingCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    returnPenaltyFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: RETURN_HOLD_STATUSES,
      default: 'Pending QC',
      index: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
  },
  { timestamps: true }
);

returnHoldSchema.index({ user: 1, status: 1, returnDate: -1 });

module.exports = createModel('ReturnHold', returnHoldSchema);
module.exports.RETURN_HOLD_STATUSES = RETURN_HOLD_STATUSES;
module.exports.RETURN_HOLD_TYPES = RETURN_HOLD_TYPES;
