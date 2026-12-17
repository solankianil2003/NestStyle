const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const EXPENSE_CATEGORIES = [
  'Garment Purchase',
  'Packaging Purchase',
  'Marketplace Ads',
  'Shipping & Transport',
  'Office & Utilities',
  'Software & Tools',
  'GST / Tax Payment',
  'Other',
];

const EXPENSE_PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
const PAYMENT_MODES = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Marketplace Deduction'];

const expenseSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      required: true,
    },
    platform: {
      type: String,
      enum: EXPENSE_PLATFORMS,
      default: 'All',
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    gstInputCredit: {
      type: Number,
      default: 0,
      min: 0,
    },
    vendorName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    invoiceNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    paymentMode: {
      type: String,
      enum: PAYMENT_MODES,
      default: 'UPI',
    },
    expenseDate: {
      type: Date,
      default: Date.now,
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

module.exports = createModel('Expense', expenseSchema);
module.exports.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
module.exports.EXPENSE_PLATFORMS = EXPENSE_PLATFORMS;
module.exports.PAYMENT_MODES = PAYMENT_MODES;
