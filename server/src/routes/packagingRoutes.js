const express = require('express');
const mongoose = require('mongoose');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const StockMovement = require('../models/StockMovement');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const round4 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 10000) / 10000;

const STARTER_KIT_ITEMS = [
  {
    name: 'Meesho Courier Polybag (10x12)',
    category: 'Platform Polybag',
    platform: 'Meesho',
    unit: 'pcs',
    lowStockThreshold: 100,
    notes: 'Tamper-proof outer courier pouch for Meesho orders',
  },
  {
    name: 'Flipkart Courier Polybag (10x12)',
    category: 'Platform Polybag',
    platform: 'Flipkart',
    unit: 'pcs',
    lowStockThreshold: 100,
    notes: 'Flipkart branded/standard tamper-proof mailer bag',
  },
  {
    name: 'Amazon Courier Polybag (10x12)',
    category: 'Platform Polybag',
    platform: 'Amazon',
    unit: 'pcs',
    lowStockThreshold: 100,
    notes: 'Amazon Easy Ship / Self Ship courier bag',
  },
  {
    name: 'Inner Transparent PP Bag (10x14)',
    category: 'Garment Cover',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 150,
    notes: 'Folded garment protection pouch before outer polybag',
  },
  {
    name: 'Brand Woven Neck Label',
    category: 'Tags & Labels',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 200,
    notes: 'Stitched brand neck label',
  },
  {
    name: 'Brand Hang Tag',
    category: 'Tags & Labels',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 200,
    notes: 'Printed brand MRP & care hang tag',
  },
  {
    name: 'Tagging Nylon Pins (Loop / Gun)',
    category: 'Tags & Labels',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 500,
    notes: 'Fastener pins for attaching brand hang tags',
  },
  {
    name: 'Size Stickers (S / M / L / XL / XXL)',
    category: 'Tape & Stickers',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 200,
    notes: 'Outer garment cover size indicator sticker',
  },
  {
    name: 'Brand Thank You & Review Card',
    category: 'Inserts & Cards',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 150,
    notes: 'Brand insert card placed inside garment pouch',
  },
  {
    name: 'BOPP Packing Tape (2 inch / 65m)',
    category: 'Tape & Stickers',
    platform: 'All',
    unit: 'rolls',
    lowStockThreshold: 5,
    notes: 'Transparent / brown sealing tape roll',
  },
  {
    name: 'Thermal Shipping Label (4x6)',
    category: 'Tags & Labels',
    platform: 'All',
    unit: 'pcs',
    lowStockThreshold: 200,
    notes: '4x6 inch thermal shipping sticker / stationery print',
  },
];

function computeSummary(items) {
  let totalStockValue = 0;
  let lowStockCount = 0;
  for (const it of items) {
    const qty = Number(it.currentStock) || 0;
    const cpu = Number(it.costPerUnit) || 0;
    const threshold = Number(it.lowStockThreshold ?? 50);
    totalStockValue += qty * cpu;
    if (qty <= threshold) lowStockCount += 1;
  }
  return {
    totalItems: items.length,
    totalStockValue: round2(totalStockValue),
    lowStockCount,
  };
}

/**
 * GET /api/packaging
 */
router.get('/', async (req, res, next) => {
  try {
    const items = await PackagingItem.find({ user: req.user._id }).sort({
      category: 1,
      name: 1,
    });
    return res.json({
      items,
      summary: computeSummary(items),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/packaging/starter-kit
 * Idempotently creates common Indian e-commerce micro-packaging items with 0 stock.
 */
router.post('/starter-kit', async (req, res, next) => {
  try {
    const existing = await PackagingItem.find({ user: req.user._id }).select('name');
    const existingNames = new Set(existing.map((x) => x.name.trim().toLowerCase()));

    const toCreate = STARTER_KIT_ITEMS.filter(
      (item) => !existingNames.has(item.name.trim().toLowerCase())
    ).map((item) => ({
      ...item,
      user: req.user._id,
      currentStock: 0,
      lastBundleCost: 0,
      lastBundleQty: 1,
      costPerUnit: 0,
    }));

    if (toCreate.length > 0) {
      await PackagingItem.insertMany(toCreate);
    }

    const items = await PackagingItem.find({ user: req.user._id }).sort({
      category: 1,
      name: 1,
    });

    return res.status(201).json({
      addedCount: toCreate.length,
      items,
      summary: computeSummary(items),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/packaging/auto-kits
 * Idempotently ensures starter packaging items exist AND creates default
 * Packing Kits for Meesho, Flipkart, and Amazon if a platform has none yet.
 */
router.post('/auto-kits', async (req, res, next) => {
  try {
    const existingItems = await PackagingItem.find({ user: req.user._id });
    const existingNames = new Set(existingItems.map((x) => x.name.trim().toLowerCase()));

    const toCreate = STARTER_KIT_ITEMS.filter(
      (item) => !existingNames.has(item.name.trim().toLowerCase())
    ).map((item) => ({
      ...item,
      user: req.user._id,
      currentStock: 0,
      lastBundleCost: 0,
      lastBundleQty: 1,
      costPerUnit: 0,
    }));

    if (toCreate.length > 0) {
      await PackagingItem.insertMany(toCreate);
    }

    const allItems = await PackagingItem.find({ user: req.user._id }).sort({
      category: 1,
      name: 1,
    });

    const findItem = (keyword, platformFilter = null) =>
      allItems.find((it) => {
        const nameMatch = it.name.toLowerCase().includes(keyword.toLowerCase());
        if (!nameMatch) return false;
        return platformFilter ? it.platform === platformFilter : true;
      });

    const stockedMatch = (keyword, platformFilter = null) =>
      allItems.find((it) => {
        const nameMatch = it.name.toLowerCase().includes(keyword.toLowerCase());
        if (!nameMatch) return false;
        if (platformFilter && it.platform !== platformFilter) return false;
        return Number(it.currentStock) > 0;
      });

    const innerBag = stockedMatch('inner transparent pp bag');
    const neckLabel = stockedMatch('woven neck label');
    const hangTag = stockedMatch('hang tag');
    const tagPins = stockedMatch('tagging nylon pins');
    const sizeSticker = stockedMatch('size stickers');
    const tapeRoll = stockedMatch('bopp packing tape');
    const thermalLabel = stockedMatch('thermal shipping label');

    const commonEntries = [
      innerBag && { packagingItem: innerBag._id, quantityPerOrder: 1 },
      neckLabel && { packagingItem: neckLabel._id, quantityPerOrder: 1 },
      hangTag && { packagingItem: hangTag._id, quantityPerOrder: 1 },
      tagPins && { packagingItem: tagPins._id, quantityPerOrder: 1 },
      sizeSticker && { packagingItem: sizeSticker._id, quantityPerOrder: 1 },
      thermalLabel && { packagingItem: thermalLabel._id, quantityPerOrder: 1 },
      tapeRoll && { packagingItem: tapeRoll._id, quantityPerOrder: 0.02 },
    ].filter(Boolean);

    const existingRecipes = await PackingRecipe.find({ user: req.user._id }).select('platform');
    const platformsWithRecipe = new Set(existingRecipes.map((r) => r.platform));

    const kitsToCreate = [];
    for (const plat of ['Meesho', 'Flipkart', 'Amazon']) {
      if (platformsWithRecipe.has(plat)) continue;
      const platBag =
        allItems.find(
          (it) =>
            it.category === 'Platform Polybag' &&
            it.platform === plat &&
            Number(it.currentStock) > 0
        ) ||
        allItems.find(
          (it) =>
            it.category === 'Platform Polybag' &&
            it.platform === 'All' &&
            Number(it.currentStock) > 0
        ) ||
        findItem('courier polybag', plat) ||
        findItem('polybag', plat);
      const kitItems = [
        platBag && { packagingItem: platBag._id, quantityPerOrder: 1 },
        ...commonEntries,
      ].filter(Boolean);

      if (kitItems.length > 0) {
        kitsToCreate.push({
          user: req.user._id,
          platform: plat,
          name: `${plat} Standard Garment Pack`,
          items: kitItems,
          isDefaultForPlatform: true,
        });
      }
    }

    if (kitsToCreate.length > 0) {
      await PackingRecipe.insertMany(kitsToCreate);
    }

    const recipes = await PackingRecipe.find({ user: req.user._id })
      .populate('items.packagingItem')
      .sort({ platform: 1, isDefaultForPlatform: -1, createdAt: -1 });

    return res.status(201).json({
      addedItemsCount: toCreate.length,
      addedKitsCount: kitsToCreate.length,
      items: allItems,
      summary: computeSummary(allItems),
      recipes,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/packaging
 */
router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Packaging item name is required.' });
    }

    const currentStock = Math.max(0, Number(req.body.currentStock) || 0);
    const lowStockThreshold = Math.max(0, Number(req.body.lowStockThreshold ?? 50));
    const lastBundleQty = Math.max(1, Number(req.body.lastBundleQty) || 1);
    const lastBundleCost = Math.max(0, Number(req.body.lastBundleCost) || 0);

    let costPerUnit =
      req.body.costPerUnit !== undefined && req.body.costPerUnit !== ''
        ? Math.max(0, Number(req.body.costPerUnit) || 0)
        : round4(lastBundleCost / lastBundleQty);

    if (lastBundleCost > 0 && (!req.body.costPerUnit || Number(req.body.costPerUnit) === 0)) {
      costPerUnit = round4(lastBundleCost / lastBundleQty);
    }

    const item = await PackagingItem.create({
      user: req.user._id,
      name,
      category: req.body.category || 'Other',
      platform: req.body.platform || 'All',
      unit: req.body.unit || 'pcs',
      currentStock,
      lowStockThreshold,
      lastBundleCost,
      lastBundleQty,
      costPerUnit,
      notes: String(req.body.notes || '').trim(),
    });

    if (currentStock > 0) {
      await StockMovement.create({
        user: req.user._id,
        itemType: 'PackagingItem',
        itemName: item.name,
        skuOrCategory: `${item.category} (${item.platform})`,
        changeType: 'Restock',
        delta: currentStock,
        balanceAfter: currentStock,
        unitCost: costPerUnit,
        note: 'Initial packaging stock',
      });
    }

    return res.status(201).json({ item });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/packaging/:id
 */
router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid packaging item ID.' });
    }

    const item = await PackagingItem.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) {
      return res.status(404).json({ error: 'Packaging item not found.' });
    }

    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Item name cannot be empty.' });
      item.name = name;
    }
    if (req.body.category !== undefined) item.category = req.body.category;
    if (req.body.platform !== undefined) item.platform = req.body.platform;
    if (req.body.unit !== undefined) item.unit = req.body.unit;
    if (req.body.lowStockThreshold !== undefined) {
      item.lowStockThreshold = Math.max(0, Number(req.body.lowStockThreshold) || 0);
    }
    if (req.body.notes !== undefined) item.notes = String(req.body.notes || '').trim();

    const prevStock = Number(item.currentStock) || 0;
    let stockDelta = 0;
    if (req.body.currentStock !== undefined && req.body.currentStock !== '') {
      const nextStock = Math.max(0, round2(Number(req.body.currentStock) || 0));
      stockDelta = round2(nextStock - prevStock);
      item.currentStock = nextStock;
    }

    if (req.body.lastBundleQty !== undefined) {
      item.lastBundleQty = Math.max(1, Number(req.body.lastBundleQty) || 1);
    }
    if (req.body.lastBundleCost !== undefined) {
      item.lastBundleCost = Math.max(0, Number(req.body.lastBundleCost) || 0);
    }

    if (req.body.costPerUnit !== undefined && req.body.costPerUnit !== '') {
      item.costPerUnit = Math.max(0, Number(req.body.costPerUnit) || 0);
    } else if (req.body.lastBundleCost !== undefined || req.body.lastBundleQty !== undefined) {
      item.costPerUnit = round4(item.lastBundleCost / item.lastBundleQty);
    }

    await item.save();

    if (stockDelta !== 0) {
      await StockMovement.create({
        user: req.user._id,
        itemType: 'PackagingItem',
        itemName: item.name,
        skuOrCategory: `${item.category} (${item.platform})`,
        changeType: 'Manual Adjustment',
        delta: stockDelta,
        balanceAfter: item.currentStock,
        unitCost: Number(item.costPerUnit) || 0,
        note: 'Packaging item edit stock update',
      });
    }

    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/packaging/:id/stock
 * Mode A (Bundle Purchase): { bundleQty, bundleCost, note? }
 * Mode B (Wastage / Manual Adjustment): { delta, reason?, changeType? }
 */
router.patch('/:id/stock', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid packaging item ID.' });
    }

    const item = await PackagingItem.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) {
      return res.status(404).json({ error: 'Packaging item not found.' });
    }

    const prevStock = Number(item.currentStock) || 0;
    const prevCpu = Number(item.costPerUnit) || 0;

    // Mode A: Bundle purchase
    if (req.body.bundleQty !== undefined && Number(req.body.bundleQty) > 0) {
      const bundleQty = Number(req.body.bundleQty);
      const bundleCost = Math.max(0, Number(req.body.bundleCost) || 0);
      const bundleUnitCost = round4(bundleCost / bundleQty);
      const nextStock = round2(prevStock + bundleQty);

      if (bundleCost > 0) {
        item.costPerUnit =
          prevStock > 0 && prevCpu > 0
            ? round4((prevStock * prevCpu + bundleCost) / nextStock)
            : bundleUnitCost;
      }

      item.currentStock = nextStock;
      item.lastBundleQty = bundleQty;
      item.lastBundleCost = bundleCost;

      await item.save();

      const movement = await StockMovement.create({
        user: req.user._id,
        itemType: 'PackagingItem',
        itemName: item.name,
        skuOrCategory: `${item.category} (${item.platform})`,
        changeType: 'Restock',
        delta: bundleQty,
        balanceAfter: nextStock,
        unitCost: bundleUnitCost,
        note:
          String(req.body.note || '').trim() ||
          `Bundle purchase: ${bundleQty} ${item.unit} for ₹${bundleCost}`,
      });

      return res.json({ item, movement });
    }

    // Mode B: Wastage / Manual delta
    const delta = Number(req.body.delta);
    if (!Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({
        error: 'Provide either a positive bundleQty or a non-zero delta adjustment.',
      });
    }

    const nextStock = round2(prevStock + delta);
    if (nextStock < 0) {
      return res.status(400).json({
        error: `Cannot deduct ${Math.abs(delta)} ${item.unit} — only ${prevStock} ${item.unit} left.`,
      });
    }

    item.currentStock = nextStock;
    await item.save();

    const changeType =
      req.body.changeType === 'Wastage/Damage' || delta < 0
        ? req.body.changeType || 'Wastage/Damage'
        : 'Manual Adjustment';

    const movement = await StockMovement.create({
      user: req.user._id,
      itemType: 'PackagingItem',
      itemName: item.name,
      skuOrCategory: `${item.category} (${item.platform})`,
      changeType,
      delta,
      balanceAfter: nextStock,
      unitCost: prevCpu,
      note: String(req.body.reason || req.body.note || '').trim(),
    });

    return res.json({ item, movement });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/packaging/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid packaging item ID.' });
    }
    const deleted = await PackagingItem.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Packaging item not found.' });
    }

    // Cleanly remove deleted packaging item from any saved recipes
    await PackingRecipe.updateMany(
      { user: req.user._id },
      { $pull: { items: { packagingItem: deleted._id } } }
    );

    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
