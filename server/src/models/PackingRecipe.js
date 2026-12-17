const mongoose = require('mongoose');
const { createModel } = require('../config/inMemoryModel');

const RECIPE_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

const recipeItemSchema = new mongoose.Schema(
  {
    packagingItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PackagingItem',
      required: true,
    },
    quantityPerOrder: {
      type: Number,
      required: true,
      min: [0.01, 'Quantity per order must be positive'],
    },
  },
  { _id: false }
);

const packingRecipeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: RECIPE_PLATFORMS,
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Recipe name is required'],
      trim: true,
      maxlength: 140,
    },
    items: {
      type: [recipeItemSchema],
      default: [],
    },
    isDefaultForPlatform: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = createModel('PackingRecipe', packingRecipeSchema);
module.exports.RECIPE_PLATFORMS = RECIPE_PLATFORMS;
