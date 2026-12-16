const mongoose = require('mongoose');

const SETTLEMENT_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

const linkedOrderSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    settledAmount: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const settlementSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: SETTLEMENT_PLATFORMS,
      required: true,
    },
    settlementRef: {
      type: String,
      required: [true, 'Bank UTR / Reference ID is required'],
      trim: true,
      maxlength: 100,
    },
    settlementDate: {
      type: Date,
      default: Date.now,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Bank credited amount is required'],
    },
    tdsDeducted: {
      type: Number,
      default: 0,
      min: 0,
    },
    adsOrPenaltyDeduction: {
      type: Number,
      default: 0,
      min: 0,
    },
    linkedOrders: {
      type: [linkedOrderSchema],
      default: [],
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

module.exports = mongoose.model('Settlement', settlementSchema);
module.exports.SETTLEMENT_PLATFORMS = SETTLEMENT_PLATFORMS;
