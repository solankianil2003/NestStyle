const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const PARTNER_PERMISSIONS = ['read', 'edit'];

const workspacePartnerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    partnerEmail: {
      type: String,
      required: [true, 'Partner email is required'],
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
      index: true,
    },
    partnerUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    partnerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    permission: {
      type: String,
      enum: PARTNER_PERMISSIONS,
      default: 'read',
    },
  },
  { timestamps: true }
);

workspacePartnerSchema.index({ owner: 1, partnerEmail: 1 }, { unique: true });

module.exports = createModel('WorkspacePartner', workspacePartnerSchema);
module.exports.PARTNER_PERMISSIONS = PARTNER_PERMISSIONS;
