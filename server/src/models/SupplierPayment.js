const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const supplierPaymentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    supplierName: {
      type: String,
      required: [true, 'Supplier / factory name is required'],
      trim: true,
      maxlength: 120,
    },
    entryType: {
      type: String,
      enum: ['payment', 'bill', 'opening_due'],
      default: 'payment',
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: 0,
    },
    paymentDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    paymentMode: {
      type: String,
      enum: ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other'],
      default: 'UPI',
    },
    reference: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
  },
  { timestamps: true }
);

module.exports = createModel('SupplierPayment', supplierPaymentSchema);
