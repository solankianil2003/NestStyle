const express = require('express');
const mongoose = require('mongoose');
const PackingRecipe = require('../models/PackingRecipe');
const PackagingItem = require('../models/PackagingItem');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function formatRecipe(doc) {
  const obj = doc.toObject ? doc.toObject() : doc;
  const cleanItems = (obj.items || []).filter((entry) => entry.packagingItem);
  const totalPackagingCostPerOrder = round2(
    cleanItems.reduce((sum, entry) => {
      const cpu = Number(entry.packagingItem?.costPerUnit) || 0;
      const qty = Number(entry.quantityPerOrder) || 0;
      return sum + cpu * qty;
    }, 0)
  );
  return {
    ...obj,
    items: cleanItems,
    totalPackagingCostPerOrder,
  };
}

async function sanitizeAndValidateRecipeItems(userId, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'At least one packaging item is required in a recipe.' };
  }

  const parsed = [];
  const itemIds = [];
  for (const row of rawItems) {
    const pkgId = row.packagingItem?._id || row.packagingItem;
    if (!mongoose.isValidObjectId(pkgId)) {
      return { error: 'Invalid packaging item reference in recipe.' };
    }
    const qty = Number(row.quantityPerOrder);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { error: 'Quantity per order must be greater than 0.' };
    }
    itemIds.push(pkgId);
    parsed.push({ packagingItem: pkgId, quantityPerOrder: qty });
  }

  const ownedCount = await PackagingItem.countDocuments({
    _id: { $in: itemIds },
    user: userId,
  });
  const uniqueIdsCount = new Set(itemIds.map(String)).size;
  if (ownedCount !== uniqueIdsCount) {
    return { error: 'One or more packaging items were not found in your inventory.' };
  }

  return { items: parsed };
}

/**
 * GET /api/packing-recipes
 */
router.get('/', async (req, res, next) => {
  try {
    const docs = await PackingRecipe.find({ user: req.user._id })
      .populate('items.packagingItem')
      .sort({ platform: 1, isDefaultForPlatform: -1, createdAt: -1 });

    return res.json({ recipes: docs.map(formatRecipe) });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/packing-recipes
 */
router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const platform = req.body.platform;
    const isDefault = req.body.isDefaultForPlatform !== false;

    if (!name) return res.status(400).json({ error: 'Recipe name is required.' });
    if (!platform) return res.status(400).json({ error: 'Platform is required.' });

    const validated = await sanitizeAndValidateRecipeItems(req.user._id, req.body.items);
    if (validated.error) return res.status(400).json({ error: validated.error });

    if (isDefault) {
      await PackingRecipe.updateMany(
        { user: req.user._id, platform },
        { $set: { isDefaultForPlatform: false } }
      );
    }

    const recipe = await PackingRecipe.create({
      user: req.user._id,
      platform,
      name,
      items: validated.items,
      isDefaultForPlatform: isDefault,
    });

    await recipe.populate('items.packagingItem');
    return res.status(201).json({ recipe: formatRecipe(recipe) });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/packing-recipes/:id
 */
router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe ID.' });
    }

    const recipe = await PackingRecipe.findOne({ _id: req.params.id, user: req.user._id });
    if (!recipe) return res.status(404).json({ error: 'Packing recipe not found.' });

    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Recipe name cannot be empty.' });
      recipe.name = name;
    }
    if (req.body.platform !== undefined) recipe.platform = req.body.platform;
    if (req.body.items !== undefined) {
      const validated = await sanitizeAndValidateRecipeItems(req.user._id, req.body.items);
      if (validated.error) return res.status(400).json({ error: validated.error });
      recipe.items = validated.items;
    }
    if (req.body.isDefaultForPlatform !== undefined) {
      const isDefault = Boolean(req.body.isDefaultForPlatform);
      if (isDefault) {
        await PackingRecipe.updateMany(
          { user: req.user._id, platform: recipe.platform, _id: { $ne: recipe._id } },
          { $set: { isDefaultForPlatform: false } }
        );
      }
      recipe.isDefaultForPlatform = isDefault;
    }

    await recipe.save();
    await recipe.populate('items.packagingItem');
    return res.json({ recipe: formatRecipe(recipe) });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/packing-recipes/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recipe ID.' });
    }
    const deleted = await PackingRecipe.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) return res.status(404).json({ error: 'Packing recipe not found.' });
    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
