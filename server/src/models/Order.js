const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const ORDER_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
const ORDER_STATUSES = [
  'Pending',
  'Packed/Dispatched',
  'Delivered',
  'RTO (Courier Return)',
  'Customer Return',
  'Cancelled',
];

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    sku: {
      type: String,
      required: true,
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
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    unitCostAtSale: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const consumedPackagingSchema = new mongoose.Schema(
  {
    packagingItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PackagingItem',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unitCostAtSale: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    orderNumber: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    platform: {
      type: String,
      enum: ORDER_PLATFORMS,
      required: true,
    },
    orderDate: {
      type: Date,
      default: Date.now,
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    customerCity: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    customerState: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Order must contain at least one SKU item',
      },
    },
    packingRecipe: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PackingRecipe',
      default: null,
    },
    consumedPackaging: {
      type: [consumedPackagingSchema],
      default: [],
    },
    financials: {
      sellingPrice: { type: Number, default: 0, min: 0 },
      expectedSettlement: { type: Number, default: 0 },
      actualSettlement: { type: Number, default: 0 },
      gstAmount: { type: Number, default: 0, min: 0 },
      productCostTotal: { type: Number, default: 0, min: 0 },
      packagingCostTotal: { type: Number, default: 0, min: 0 },
      returnPenaltyFee: { type: Number, default: 0, min: 0 },
      netProfit: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Packed/Dispatched',
    },
    stockDeducted: {
      type: Boolean,
      default: false,
    },
    returnRestocked: {
      type: Boolean,
      default: false,
    },
    settlementStatus: {
      type: String,
      enum: ['Unsettled', 'Settled'],
      default: 'Unsettled',
    },
    entryMode: {
      type: String,
      enum: ['single', 'daily-dispatch', 'daily-return'],
      default: 'single',
    },
    returnBreakdown: {
      totalReturnedQty: { type: Number, default: 0, min: 0 },
      goodQty: { type: Number, default: 0, min: 0 },
      damagedQty: { type: Number, default: 0, min: 0 },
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

const PREFIX_MAP = {
  Meesho: 'MEE',
  Flipkart: 'FLK',
  Amazon: 'AMZ',
  'Offline/Other': 'OFF',
};

orderSchema.pre('validate', function autoGenerateBatchNumber(next) {
  if (!this.orderNumber) {
    const d = this.orderDate ? new Date(this.orderDate) : new Date();
    const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
    const platPrefix = PREFIX_MAP[this.platform] || 'ORD';
    const modePrefix = this.entryMode === 'daily-return' ? 'RET-' : '';
    const rand = Math.floor(10 + Math.random() * 90);
    this.orderNumber = `${modePrefix}${platPrefix}-${ymd}-${rand}`;
  }
  next();
});

orderSchema.index({ user: 1, orderNumber: 1 });

module.exports = createModel('Order', orderSchema);
module.exports.ORDER_PLATFORMS = ORDER_PLATFORMS;
module.exports.ORDER_STATUSES = ORDER_STATUSES;
