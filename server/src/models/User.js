const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const brand = require('../config/brand');
const { createModel } = require('../config/inMemoryModel');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Owner name is required'],
    trim: true,
    maxlength: 80,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 6,
  },
  businessName: {
    type: String,
    default: () => brand.defaultBusinessName,
    trim: true,
    maxlength: 100,
  },
  brandName: {
    type: String,
    default: () => brand.defaultBrandName,
    trim: true,
    maxlength: 100,
  },
  gstNumber: {
    type: String,
    default: '',
    trim: true,
    uppercase: true,
    maxlength: 20,
  },
  defaultBufferSettings: {
    packagingCostPerOrder: { type: Number, default: 7.5, min: 0 },
    returnBufferPct: { type: Number, default: 12, min: 0, max: 100 },
    targetMarginPct: { type: Number, default: 20, min: 0, max: 100 },
  },
  isDemo: {
    type: Boolean,
    default: false,
  },
  recoveryPinHash: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    businessName: this.businessName || brand.defaultBusinessName,
    brandName: this.brandName || brand.defaultBrandName,
    gstNumber: this.gstNumber || '',
    defaultBufferSettings: {
      packagingCostPerOrder: this.defaultBufferSettings?.packagingCostPerOrder ?? 7.5,
      returnBufferPct: this.defaultBufferSettings?.returnBufferPct ?? 12,
      targetMarginPct: this.defaultBufferSettings?.targetMarginPct ?? 20,
    },
    isDemo: Boolean(this.isDemo),
    hasRecoveryPin: Boolean(this.recoveryPinHash),
    createdAt: this.createdAt,
  };
};

module.exports = createModel('User', userSchema);
