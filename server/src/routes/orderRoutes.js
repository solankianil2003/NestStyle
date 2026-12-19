const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const StockMovement = require('../models/StockMovement');
const ReturnHold = require('../models/ReturnHold');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function resolvePackagingConsumption(userId, platform, packingRecipeId, unitMultiplier = 1) {
  const consumedPackaging = [];
  let packagingCostTotal = 0;
  let resolvedRecipeId = null;

  if (packingRecipeId === 'none') {
    return { resolvedRecipeId, consumedPackaging, packagingCostTotal };
  }

  if (typeof packingRecipeId === 'string' && packingRecipeId.startsWith('pkg:')) {
    const pkgId = packingRecipeId.slice(4);
    if (mongoose.isValidObjectId(pkgId)) {
      const pkg = await PackagingItem.findOne({ _id: pkgId, user: userId });
      if (pkg) {
        const qty = round2(unitMultiplier);
        const unitCost = Number(pkg.costPerUnit) || 0;
        packagingCostTotal = round2(qty * unitCost);
        consumedPackaging.push({
          packagingItem: pkg._id,
          name: pkg.name,
          quantity: qty,
          unitCostAtSale: unitCost,
        });
      }
    }
    return { resolvedRecipeId, consumedPackaging, packagingCostTotal };
  }

  let recipe = null;
  if (mongoose.isValidObjectId(packingRecipeId)) {
    recipe = await PackingRecipe.findOne({
      _id: packingRecipeId,
      user: userId,
    }).populate('items.packagingItem');
  } else if (!packingRecipeId) {
    recipe = await PackingRecipe.findOne({
      user: userId,
      platform,
      isDefaultForPlatform: true,
    }).populate('items.packagingItem');
    if (!recipe) {
      recipe = await PackingRecipe.findOne({ user: userId, platform })
        .sort({ createdAt: -1 })
        .populate('items.packagingItem');
    }
  }

  if (recipe) {
    resolvedRecipeId = recipe._id;
    for (const entry of recipe.items || []) {
      const pkg = entry.packagingItem;
      if (!pkg) continue;
      const perOrderQty = Number(entry.quantityPerOrder) || 0;
      if (perOrderQty <= 0) continue;
      const totalPkgQty = round2(unitMultiplier * perOrderQty);
      const unitCost = Number(pkg.costPerUnit) || 0;
      packagingCostTotal = round2(packagingCostTotal + totalPkgQty * unitCost);
      consumedPackaging.push({
        packagingItem: pkg._id,
        name: pkg.name,
        quantity: totalPkgQty,
        unitCostAtSale: unitCost,
      });
    }
    return { resolvedRecipeId, consumedPackaging, packagingCostTotal };
  }

  if (!packingRecipeId) {
    let polybag = await PackagingItem.findOne({
      user: userId,
      category: 'Platform Polybag',
      platform,
      currentStock: { $gt: 0 },
    }).sort({ currentStock: -1 });

    if (!polybag) {
      polybag = await PackagingItem.findOne({
        user: userId,
        category: 'Platform Polybag',
        platform: 'All',
        currentStock: { $gt: 0 },
      }).sort({ currentStock: -1 });
    }

    if (!polybag) {
      polybag = await PackagingItem.findOne({
        user: userId,
        category: 'Platform Polybag',
        currentStock: { $gt: 0 },
      }).sort({ currentStock: -1 });
    }

    if (polybag) {
      const totalPkgQty = round2(unitMultiplier);
      const unitCost = Number(polybag.costPerUnit) || 0;
      packagingCostTotal = round2(totalPkgQty * unitCost);
      consumedPackaging.push({
        packagingItem: polybag._id,
        name: polybag.name,
        quantity: totalPkgQty,
        unitCostAtSale: unitCost,
      });
    }
  }

  return { resolvedRecipeId, consumedPackaging, packagingCostTotal };
}

const PREFIX_MAP = {
  Meesho: 'MEE',
  Flipkart: 'FLK',
  Amazon: 'AMZ',
  'Offline/Other': 'OFF',
};

async function generateBatchRef(userId, platform, dateInput, mode = 'dispatch') {
  const d = dateInput ? new Date(dateInput) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const ymd = safeDate.toISOString().slice(0, 10).replace(/-/g, '');
  const platPrefix = PREFIX_MAP[platform] || 'ORD';
  const basePrefix = mode === 'return' ? `RET-${platPrefix}-${ymd}` : `${platPrefix}-${ymd}`;
  const count = await Order.countDocuments({
    user: userId,
    orderNumber: new RegExp(`^${escapeRegex(basePrefix)}-`),
  });
  let seq = count + 1;
  let candidate = `${basePrefix}-${String(seq).padStart(2, '0')}`;
  while (await Order.exists({ user: userId, orderNumber: candidate })) {
    seq += 1;
    candidate = `${basePrefix}-${String(seq).padStart(2, '0')}`;
  }
  return candidate;
}

async function rollbackStockDeduction(userId, receipt) {
  if (!receipt) return;
  const { productDeductions = [], pkgDeductions = [], movementIds = [] } = receipt;

  if (productDeductions.length > 0) {
    const prodIds = [...new Set(productDeductions.map((d) => String(d.productId)))];
    const prodDocs = await Product.find({ _id: { $in: prodIds }, user: userId });
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));

    for (const d of productDeductions) {
      const prod = prodMap.get(String(d.productId));
      const variant = prod?.variants.id(d.variantId);
      if (variant) {
        variant.stock = round2((Number(variant.stock) || 0) + Number(d.qty));
      }
    }
    await Promise.all(Array.from(prodMap.values()).map((p) => p.save()));
  }

  if (pkgDeductions.length > 0) {
    const pkgIds = [...new Set(pkgDeductions.map((d) => String(d.packagingItemId)))];
    const pkgDocs = await PackagingItem.find({ _id: { $in: pkgIds }, user: userId });
    const pkgMap = new Map(pkgDocs.map((p) => [String(p._id), p]));

    for (const d of pkgDeductions) {
      const pkg = pkgMap.get(String(d.packagingItemId));
      if (pkg) {
        pkg.currentStock = round2((Number(pkg.currentStock) || 0) + Number(d.qty));
      }
    }
    await Promise.all(Array.from(pkgMap.values()).map((p) => p.save()));
  }

  if (movementIds.length > 0) {
    await StockMovement.deleteMany({ user: userId, _id: { $in: movementIds } });
  }
}

async function verifyAndDeductStock(userId, order, options = {}) {
  const productIds = [...new Set(order.items.map((it) => String(it.product)))];
  const productDocs = await Product.find({ _id: { $in: productIds }, user: userId });
  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

  const variantTotals = new Map();
  for (const it of order.items) {
    const key = `${it.product}:${it.variantId}`;
    variantTotals.set(key, (variantTotals.get(key) || 0) + Number(it.quantity));
  }

  for (const [key, qtyNeeded] of variantTotals.entries()) {
    const [prodId, varId] = key.split(':');
    const prod = productMap.get(prodId);
    if (!prod) {
      const err = new Error('Referenced product was not found.');
      err.status = 400;
      throw err;
    }
    const variant = prod.variants.id(varId);
    if (!variant) {
      const err = new Error('Referenced SKU variant was not found.');
      err.status = 400;
      throw err;
    }
    if ((Number(variant.stock) || 0) < qtyNeeded) {
      const err = new Error(
        `Insufficient stock for SKU ${variant.sku} (need ${qtyNeeded}, available ${variant.stock}).`
      );
      err.status = 400;
      throw err;
    }
  }

  const pkgIds = [...new Set((order.consumedPackaging || []).map((p) => String(p.packagingItem)))];
  const pkgDocs =
    pkgIds.length > 0 ? await PackagingItem.find({ _id: { $in: pkgIds }, user: userId }) : [];
  const pkgMap = new Map(pkgDocs.map((p) => [String(p._id), p]));

  const pkgTotals = new Map();
  for (const row of order.consumedPackaging || []) {
    const qty = Number(row.quantity) || 0;
    if (qty <= 0) continue;
    const key = String(row.packagingItem);
    pkgTotals.set(key, round2((pkgTotals.get(key) || 0) + qty));
  }

  for (const [pkgId, qtyNeeded] of pkgTotals.entries()) {
    const pkg = pkgMap.get(pkgId);
    if (!pkg) {
      const err = new Error('Referenced packaging item was not found.');
      err.status = 400;
      throw err;
    }
    if ((Number(pkg.currentStock) || 0) < qtyNeeded) {
      const err = new Error(
        `Insufficient packaging stock for "${pkg.name}" (need ${qtyNeeded} ${pkg.unit}, available ${pkg.currentStock} ${pkg.unit}).`
      );
      err.status = 400;
      throw err;
    }
  }

  const movements = [];
  const defaultNote = `Order #${order.orderNumber} (${order.platform})`;

  for (const it of order.items) {
    const prod = productMap.get(String(it.product));
    const variant = prod.variants.id(it.variantId);
    variant.stock = round2((Number(variant.stock) || 0) - Number(it.quantity));
    movements.push({
      user: userId,
      productId: prod._id,
      activityDate: order.orderDate || new Date(),
      itemType: 'ProductVariant',
      itemName: `${prod.title} (${variant.color} / ${variant.size})`,
      skuOrCategory: variant.sku,
      color: variant.color || it.color || '',
      changeType: 'Order Dispatch',
      delta: -Number(it.quantity),
      balanceAfter: variant.stock,
      unitCost: Number(it.unitCostAtSale) || 0,
      sizeBreakdown: `${variant.size}: -${Number(it.quantity)}`,
      note: options.dailyDispatch
        ? `Daily Dispatch (${order.platform} • ${Number(it.quantity)} pcs)`
        : defaultNote,
    });
  }

  for (const row of order.consumedPackaging || []) {
    const qty = Number(row.quantity) || 0;
    if (qty <= 0) continue;
    const pkg = pkgMap.get(String(row.packagingItem));
    pkg.currentStock = round2((Number(pkg.currentStock) || 0) - qty);
    movements.push({
      user: userId,
      itemType: 'PackagingItem',
      itemName: pkg.name,
      skuOrCategory: `${pkg.category} (${pkg.platform})`,
      changeType: 'Order Dispatch',
      delta: -qty,
      balanceAfter: pkg.currentStock,
      unitCost: Number(row.unitCostAtSale) || 0,
      note: options.dailyDispatch
        ? `Daily Dispatch (${order.platform} • ${options.totalUnits || qty} pcs)`
        : defaultNote,
    });
  }

  const productDeductionsByProd = new Map();
  for (const [key, qty] of variantTotals.entries()) {
    const [productId, variantId] = key.split(':');
    if (!productDeductionsByProd.has(productId)) {
      productDeductionsByProd.set(productId, []);
    }
    productDeductionsByProd.get(productId).push({ productId, variantId, qty });
  }

  const appliedProductDeductions = [];
  const appliedPkgDeductions = [];
  let movementIds = [];

  try {
    for (const [prodId, prod] of productMap.entries()) {
      await prod.save();
      appliedProductDeductions.push(...(productDeductionsByProd.get(prodId) || []));
    }

    for (const [pkgId, pkg] of pkgMap.entries()) {
      await pkg.save();
      const qty = pkgTotals.get(pkgId) || 0;
      if (qty > 0) {
        appliedPkgDeductions.push({ packagingItemId: pkgId, qty });
      }
    }

    if (movements.length > 0) {
      const inserted = await StockMovement.insertMany(movements);
      movementIds = inserted.map((m) => m._id);
    }
  } catch (persistErr) {
    await rollbackStockDeduction(userId, {
      productDeductions: appliedProductDeductions,
      pkgDeductions: appliedPkgDeductions,
      movementIds,
    }).catch(() => {});
    throw persistErr;
  }

  return {
    productDeductions: appliedProductDeductions,
    pkgDeductions: appliedPkgDeductions,
    movementIds,
  };
}

async function restoreGarmentStock(userId, items, changeType, note) {
  const productIds = [...new Set(items.map((it) => String(it.product)))];
  const productDocs = await Product.find({ _id: { $in: productIds }, user: userId });
  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));
  const movements = [];

  for (const it of items) {
    const prod = productMap.get(String(it.product));
    if (!prod) continue;
    const variant = prod.variants.id(it.variantId);
    if (!variant) continue;

    const restoredQty = Number(it.quantity) || 0;
    variant.stock = round2((Number(variant.stock) || 0) + restoredQty);
    movements.push({
      user: userId,
      productId: prod._id,
      activityDate: new Date(),
      itemType: 'ProductVariant',
      itemName: `${prod.title} (${variant.color} / ${variant.size})`,
      skuOrCategory: variant.sku,
      color: variant.color || it.color || '',
      changeType,
      delta: restoredQty,
      balanceAfter: variant.stock,
      unitCost: Number(it.unitCostAtSale) || 0,
      sizeBreakdown: `${variant.size}: +${restoredQty}`,
      note,
    });
  }

  await Promise.all(Array.from(productMap.values()).map((p) => p.save()));
  if (movements.length > 0) {
    await StockMovement.insertMany(movements);
  }
}

async function restorePackagingStock(userId, consumedPackaging, note) {
  const pkgIds = [...new Set((consumedPackaging || []).map((p) => String(p.packagingItem)))];
  if (pkgIds.length === 0) return;

  const pkgDocs = await PackagingItem.find({ _id: { $in: pkgIds }, user: userId });
  const pkgMap = new Map(pkgDocs.map((p) => [String(p._id), p]));
  const movements = [];

  for (const row of consumedPackaging || []) {
    const qty = Number(row.quantity) || 0;
    if (qty <= 0) continue;
    const pkg = pkgMap.get(String(row.packagingItem));
    if (!pkg) continue;

    pkg.currentStock = round2((Number(pkg.currentStock) || 0) + qty);
    movements.push({
      user: userId,
      itemType: 'PackagingItem',
      itemName: pkg.name,
      skuOrCategory: `${pkg.category} (${pkg.platform})`,
      changeType: 'Manual Adjustment',
      delta: qty,
      balanceAfter: pkg.currentStock,
      unitCost: Number(row.unitCostAtSale) || 0,
      note,
    });
  }

  await Promise.all(Array.from(pkgMap.values()).map((p) => p.save()));
  if (movements.length > 0) {
    await StockMovement.insertMany(movements);
  }
}

router.get('/', async (req, res, next) => {
  try {
    const query = { user: req.user._id };

    if (req.query.platform && req.query.platform !== 'All') {
      query.platform = req.query.platform;
    }
    if (req.query.status && req.query.status !== 'All') {
      query.status = req.query.status;
    }
    if (req.query.from || req.query.to) {
      query.orderDate = {};
      if (req.query.from) query.orderDate.$gte = new Date(req.query.from);
      if (req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        query.orderDate.$lte = end;
      }
    }
    if (req.query.search && String(req.query.search).trim()) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      query.$or = [
        { orderNumber: rx },
        { customerName: rx },
        { customerCity: rx },
        { 'items.sku': rx },
        { 'items.productTitle': rx },
      ];
    }

    const [orders, userProducts] = await Promise.all([
      Order.find(query).sort({ orderDate: -1, createdAt: -1 }),
      Product.find({ user: req.user._id }).select('_id imageUrl'),
    ]);
    const productImageMap = new Map(
      userProducts.map((p) => [String(p._id), p.imageUrl || ''])
    );

    const summary = orders.reduce(
      (acc, o) => {
        acc.totalOrders += 1;
        acc.platformBreakdown[o.platform] = (acc.platformBreakdown[o.platform] || 0) + 1;

        const profit = Number(o.financials?.netProfit) || 0;
        const expected = Number(o.financials?.expectedSettlement) || 0;
        const itemQty = (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
        const isReturn =
          o.status === 'RTO (Courier Return)' || o.status === 'Customer Return';

        if (o.status !== 'Cancelled' && o.entryMode !== 'daily-return') {
          acc.dispatchedAndDeliveredPcs += itemQty;
          acc.platformUnitsBreakdown[o.platform] =
            (acc.platformUnitsBreakdown[o.platform] || 0) + itemQty;
        }
        if (o.status === 'Pending' || o.status === 'Packed/Dispatched') {
          acc.inTransitCount += 1;
          acc.inTransitPcs += itemQty;
        }
        if (o.status === 'Delivered') {
          acc.deliveredCount += 1;
          acc.deliveredPcs += itemQty;
          acc.deliveredNetProfit = round2(acc.deliveredNetProfit + profit);
        }
        if (isReturn) {
          acc.returnCount += 1;
          acc.returnedPcs += itemQty;
          acc.totalReturnLoss = round2(acc.totalReturnLoss + Math.abs(Math.min(0, profit)));
        }
        if (o.status !== 'Cancelled') {
          acc.totalExpectedSettlement = round2(acc.totalExpectedSettlement + expected);
          acc.totalNetProfit = round2(acc.totalNetProfit + profit);
        }
        return acc;
      },
      {
        totalOrders: 0,
        dispatchedAndDeliveredPcs: 0,
        inTransitCount: 0,
        inTransitPcs: 0,
        deliveredCount: 0,
        deliveredPcs: 0,
        returnCount: 0,
        returnedPcs: 0,
        returnRatePct: 0,
        returnRatePcsPct: 0,
        totalExpectedSettlement: 0,
        deliveredNetProfit: 0,
        totalNetProfit: 0,
        totalReturnLoss: 0,
        platformBreakdown: {
          Meesho: 0,
          Flipkart: 0,
          Amazon: 0,
          'Offline/Other': 0,
        },
        platformUnitsBreakdown: {
          Meesho: 0,
          Flipkart: 0,
          Amazon: 0,
          'Offline/Other': 0,
        },
      }
    );

    if (summary.totalOrders > 0) {
      summary.returnRatePct = round2((summary.returnCount / summary.totalOrders) * 100);
    }
    if (summary.dispatchedAndDeliveredPcs > 0) {
      summary.returnRatePcsPct = round2(
        (summary.returnedPcs / summary.dispatchedAndDeliveredPcs) * 100
      );
    } else if (summary.returnedPcs > 0) {
      summary.returnRatePcsPct = 100;
    }

    const enrichedOrders = orders.map((doc) => {
      const obj = doc.toObject ? doc.toObject() : { ...doc };
      return {
        ...obj,
        items: (obj.items || []).map((it) => ({
          ...it,
          productImageUrl: productImageMap.get(String(it.product)) || '',
        })),
      };
    });

    return res.json({ orders: enrichedOrders, summary });
  } catch (err) {
    return next(err);
  }
});

router.post('/daily-dispatch', async (req, res, next) => {
  try {
    const platform = req.body.platform;
    const rawItems = req.body.items;

    if (!['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'].includes(platform)) {
      return res.status(400).json({ error: 'Valid marketplace platform is required.' });
    }
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: 'Add at least one product SKU to dispatch.' });
    }

    const prodIds = [
      ...new Set(
        rawItems
          .map((i) => i.productId || i.product)
          .filter(mongoose.isValidObjectId)
      ),
    ];
    const prodDocs = await Product.find({ _id: { $in: prodIds }, user: req.user._id });
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));

    const resolvedItems = [];
    let totalUnits = 0;
    let productCostTotal = 0;
    let expectedSettlement = 0;
    let gstAmount = 0;

    for (const row of rawItems) {
      const pid = row.productId || row.product;
      const prod = prodMap.get(String(pid));
      if (!prod) {
        return res.status(400).json({ error: 'One of the selected products was not found.' });
      }
      const variant = prod.variants.id(row.variantId);
      if (!variant) {
        return res.status(400).json({ error: 'Selected SKU variant was not found.' });
      }
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty < 1) {
        return res.status(400).json({ error: 'Dispatch quantity must be at least 1.' });
      }

      const unitCostAtSale = round2(
        (Number(variant.costPrice) || 0) + (Number(prod.extraTagPackingCost) || 0)
      );
      const payoutPerUnit = Math.max(0, Number(row.expectedPayoutPerUnit) || 0);
      const itemGstPct =
        row.gstPct !== undefined && row.gstPct !== ''
          ? Math.max(0, Number(row.gstPct) || 0)
          : Number(prod.gstPct ?? 5);

      const lineSettlement = round2(qty * payoutPerUnit);
      const lineGst =
        itemGstPct > 0 && lineSettlement > 0
          ? round2((lineSettlement * itemGstPct) / (100 + itemGstPct))
          : 0;

      totalUnits += qty;
      productCostTotal = round2(productCostTotal + qty * unitCostAtSale);
      expectedSettlement = round2(expectedSettlement + lineSettlement);
      gstAmount = round2(gstAmount + lineGst);

      resolvedItems.push({
        product: prod._id,
        variantId: variant._id,
        sku: variant.sku,
        productTitle: prod.title,
        color: variant.color,
        size: variant.size,
        quantity: qty,
        unitCostAtSale,
      });
    }

    const {
      resolvedRecipeId,
      consumedPackaging,
      packagingCostTotal,
    } = await resolvePackagingConsumption(
      req.user._id,
      platform,
      req.body.packingRecipeId,
      totalUnits
    );

    const orderDate = req.body.orderDate ? new Date(req.body.orderDate) : new Date();
    const batchRef = await generateBatchRef(req.user._id, platform, orderDate, 'dispatch');
    const netProfit =
      expectedSettlement > 0
        ? round2(expectedSettlement - gstAmount - productCostTotal - packagingCostTotal)
        : 0;

    const orderDraft = {
      user: req.user._id,
      orderNumber: batchRef,
      entryMode: 'daily-dispatch',
      platform,
      orderDate,
      items: resolvedItems,
      packingRecipe: resolvedRecipeId,
      consumedPackaging,
      financials: {
        sellingPrice: expectedSettlement,
        expectedSettlement,
        actualSettlement: 0,
        gstAmount,
        productCostTotal,
        packagingCostTotal,
        returnPenaltyFee: 0,
        netProfit,
      },
      status: 'Packed/Dispatched',
      stockDeducted: false,
      returnRestocked: false,
      notes: String(req.body.notes || '').trim(),
    };

    let deductionReceipt = null;
    try {
      deductionReceipt = await verifyAndDeductStock(req.user._id, orderDraft, {
        dailyDispatch: true,
        totalUnits,
      });
      orderDraft.stockDeducted = true;

      const createdOrder = await Order.create(orderDraft);
      return res.status(201).json({ order: createdOrder, totalUnits });
    } catch (createErr) {
      if (deductionReceipt) {
        await rollbackStockDeduction(req.user._id, deductionReceipt).catch(() => {});
      }
      throw createErr;
    }
  } catch (err) {
    return next(err);
  }
});

router.post('/daily-return', async (req, res, next) => {
  try {
    const platform = req.body.platform;
    const rawType = String(req.body.returnType || 'RTO').trim();
    const rawItems = req.body.items;

    if (!['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'].includes(platform)) {
      return res.status(400).json({ error: 'Valid marketplace platform is required.' });
    }

    let normalizedStatus = null;
    let holdReturnType = null;
    if (rawType === 'RTO' || rawType === 'RTO (Courier Return)') {
      normalizedStatus = 'RTO (Courier Return)';
      holdReturnType = 'RTO';
    } else if (rawType === 'Customer Return') {
      normalizedStatus = 'Customer Return';
      holdReturnType = 'Customer Return';
    } else {
      return res.status(400).json({ error: 'returnType must be "RTO" or "Customer Return".' });
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: 'Add at least one returned product SKU.' });
    }

    const penaltyFeePerUnit = Math.max(0, Number(req.body.penaltyFeePerUnit) || 0);

    const prodIds = [
      ...new Set(
        rawItems
          .map((i) => i.productId || i.product)
          .filter(mongoose.isValidObjectId)
      ),
    ];
    const prodDocs = await Product.find({ _id: { $in: prodIds }, user: req.user._id });
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));

    const resolvedItems = [];
    const holdDrafts = [];
    const qcMovements = [];
    let totalReturnedUnits = 0;
    let totalPendingQcQty = 0;
    let totalWashQty = 0;
    let totalDamagedQty = 0;
    let productCostTotal = 0;
    let garmentLoss = 0;

    const returnDate = req.body.returnDate ? new Date(req.body.returnDate) : new Date();
    const batchRef = await generateBatchRef(req.user._id, platform, returnDate, 'return');

    for (const row of rawItems) {
      const pid = row.productId || row.product;
      const prod = prodMap.get(String(pid));
      if (!prod) {
        return res.status(400).json({ error: 'One of the selected products was not found.' });
      }
      const variant = prod.variants.id(row.variantId);
      if (!variant) {
        return res.status(400).json({ error: 'Selected SKU variant was not found.' });
      }

      const qty = Number(row.qty ?? row.totalReturnedQty);
      if (!Number.isFinite(qty) || qty < 1) {
        return res.status(400).json({ error: 'Returned quantity must be at least 1.' });
      }

      const unitCost = round2(
        (Number(variant.costPrice) || 0) + (Number(prod.extraTagPackingCost) || 0)
      );
      totalReturnedUnits += qty;
      productCostTotal = round2(productCostTotal + qty * unitCost);

      resolvedItems.push({
        product: prod._id,
        variantId: variant._id,
        sku: variant.sku,
        productTitle: prod.title,
        color: row.color || variant.color,
        size: row.size || variant.size,
        quantity: qty,
        unitCostAtSale: unitCost,
      });

      const validCond = ['Pending QC', 'Needs Wash', 'Damaged'].includes(row.initialCondition)
        ? row.initialCondition
        : '';

      if (!validCond && row.damagedQty !== undefined && Number(row.damagedQty) > 0) {
        const damagedQty = Math.max(0, Number(row.damagedQty) || 0);
        if (damagedQty > qty) {
          return res.status(400).json({
            error: `Damaged qty (${damagedQty}) cannot exceed total returned qty (${qty}) for ${variant.sku}.`,
          });
        }
        const pendingQty = qty - damagedQty;
        if (pendingQty > 0) {
          totalPendingQcQty += pendingQty;
          holdDrafts.push({
            user: req.user._id,
            product: prod._id,
            variantId: variant._id,
            orderNumber: batchRef,
            platform,
            returnType: holdReturnType,
            returnDate,
            sku: variant.sku,
            productTitle: prod.title,
            color: row.color || variant.color,
            size: row.size || variant.size,
            qty: pendingQty,
            remainingQty: pendingQty,
            unitCost,
            returnPenaltyFee: round2(penaltyFeePerUnit * pendingQty),
            status: 'Pending QC',
            notes: String(req.body.notes || '').trim(),
          });
        }
        if (damagedQty > 0) {
          totalDamagedQty += damagedQty;
          garmentLoss = round2(garmentLoss + damagedQty * unitCost);
          holdDrafts.push({
            user: req.user._id,
            product: prod._id,
            variantId: variant._id,
            orderNumber: batchRef,
            platform,
            returnType: holdReturnType,
            returnDate,
            sku: variant.sku,
            productTitle: prod.title,
            color: row.color || variant.color,
            size: row.size || variant.size,
            qty: damagedQty,
            remainingQty: 0,
            unitCost,
            returnPenaltyFee: round2(penaltyFeePerUnit * damagedQty),
            status: 'Damaged',
            resolvedAt: returnDate,
            notes: String(req.body.notes || '').trim(),
          });
        }
      } else {
        const cond = validCond || 'Pending QC';
        if (cond === 'Damaged') {
          totalDamagedQty += qty;
          garmentLoss = round2(garmentLoss + qty * unitCost);
        } else if (cond === 'Needs Wash') {
          totalWashQty += qty;
        } else {
          totalPendingQcQty += qty;
        }

        holdDrafts.push({
          user: req.user._id,
          product: prod._id,
          variantId: variant._id,
          orderNumber: batchRef,
          platform,
          returnType: holdReturnType,
          returnDate,
          sku: variant.sku,
          productTitle: prod.title,
          color: row.color || variant.color,
          size: row.size || variant.size,
          qty,
          remainingQty: cond === 'Damaged' ? 0 : qty,
          unitCost,
          returnPenaltyFee: round2(penaltyFeePerUnit * qty),
          status: cond,
          resolvedAt: cond === 'Damaged' ? returnDate : null,
          notes: String(req.body.notes || '').trim(),
        });
      }

      qcMovements.push({
        user: req.user._id,
        productId: prod._id,
        activityDate: returnDate,
        itemType: 'ProductVariant',
        itemName: `${prod.title} (${variant.color} / ${variant.size})`,
        skuOrCategory: variant.sku,
        color: row.color || variant.color || '',
        changeType: 'Return QC Hold',
        delta: 0,
        balanceAfter: Number(variant.stock) || 0,
        unitCost,
        sizeBreakdown: `${variant.size}: ${qty} pcs`,
        note: `${normalizedStatus} (${platform}) — held in QC queue #${batchRef}`,
      });
    }

    const {
      resolvedRecipeId: returnRecipeId,
      consumedPackaging,
      packagingCostTotal: sunkPackagingCost,
    } = await resolvePackagingConsumption(
      req.user._id,
      platform,
      undefined,
      totalReturnedUnits
    );

    const totalPenalty = round2(penaltyFeePerUnit * totalReturnedUnits);
    const netProfit = round2(-(garmentLoss + sunkPackagingCost + totalPenalty));

    const createdReturnOrder = await Order.create({
      user: req.user._id,
      orderNumber: batchRef,
      entryMode: 'daily-return',
      platform,
      orderDate: returnDate,
      items: resolvedItems,
      packingRecipe: returnRecipeId || null,
      consumedPackaging,
      financials: {
        sellingPrice: 0,
        expectedSettlement: 0,
        actualSettlement: 0,
        gstAmount: 0,
        productCostTotal,
        packagingCostTotal: sunkPackagingCost,
        returnPenaltyFee: totalPenalty,
        netProfit,
      },
      status: normalizedStatus,
      stockDeducted: false,
      returnRestocked: false,
      returnBreakdown: {
        totalReturnedQty: totalReturnedUnits,
        goodQty: 0,
        damagedQty: totalDamagedQty,
      },
      notes: String(req.body.notes || '').trim(),
    });

    const createdHolds = await ReturnHold.insertMany(
      holdDrafts.map((h) => ({ ...h, order: createdReturnOrder._id }))
    );
    if (qcMovements.length > 0) {
      await StockMovement.insertMany(qcMovements);
    }

    return res.status(201).json({
      order: createdReturnOrder,
      holds: createdHolds,
      summary: {
        totalReturnedQty: totalReturnedUnits,
        pendingQcQty: totalPendingQcQty,
        washHoldQty: totalWashQty,
        goodQty: 0,
        damagedQty: totalDamagedQty,
        garmentLoss,
        sunkPackagingCost,
        totalPenalty,
        totalLoss: Math.abs(netProfit),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const platform = req.body.platform;
    const rawItems = req.body.items;

    if (!['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'].includes(platform)) {
      return res.status(400).json({ error: 'Valid marketplace platform is required.' });
    }
    const orderNumber =
      String(req.body.orderNumber || '').trim() ||
      (await generateBatchRef(req.user._id, platform, req.body.orderDate, 'dispatch'));
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: 'Select at least one SKU item for this order.' });
    }

    const prodIds = [...new Set(rawItems.map((i) => i.product).filter(mongoose.isValidObjectId))];
    const prodDocs = await Product.find({ _id: { $in: prodIds }, user: req.user._id });
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));

    const resolvedItems = [];
    let productCostTotal = 0;

    for (const row of rawItems) {
      const prod = prodMap.get(String(row.product));
      if (!prod) {
        return res.status(400).json({ error: 'One of the selected products was not found.' });
      }
      const variant = prod.variants.id(row.variantId);
      if (!variant) {
        return res.status(400).json({ error: 'Selected color/size variant was not found.' });
      }
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty < 1) {
        return res.status(400).json({ error: 'Order item quantity must be at least 1.' });
      }
      const unitCostAtSale = round2(
        (Number(variant.costPrice) || 0) + (Number(prod.extraTagPackingCost) || 0)
      );
      productCostTotal = round2(productCostTotal + qty * unitCostAtSale);

      resolvedItems.push({
        product: prod._id,
        variantId: variant._id,
        sku: variant.sku,
        productTitle: prod.title,
        color: variant.color,
        size: variant.size,
        quantity: qty,
        unitCostAtSale,
      });
    }

    let resolvedRecipeId = null;
    const consumedPackaging = [];
    let packagingCostTotal = 0;

    if (Array.isArray(req.body.customPackaging)) {
      const pkgIds = req.body.customPackaging
        .map((c) => c.packagingItem?._id || c.packagingItem)
        .filter(mongoose.isValidObjectId);
      const pkgDocs =
        pkgIds.length > 0
          ? await PackagingItem.find({ _id: { $in: pkgIds }, user: req.user._id })
          : [];
      const pkgMap = new Map(pkgDocs.map((p) => [String(p._id), p]));

      for (const row of req.body.customPackaging) {
        const qty = Number(row.quantity) || 0;
        if (qty <= 0) continue;
        const pkg = pkgMap.get(String(row.packagingItem?._id || row.packagingItem));
        if (!pkg) {
          return res.status(400).json({ error: 'One of the selected packaging items was not found.' });
        }
        const unitCost = Number(pkg.costPerUnit) || 0;
        packagingCostTotal = round2(packagingCostTotal + qty * unitCost);
        consumedPackaging.push({
          packagingItem: pkg._id,
          name: pkg.name,
          quantity: qty,
          unitCostAtSale: unitCost,
        });
      }
      if (mongoose.isValidObjectId(req.body.packingRecipeId)) {
        resolvedRecipeId = req.body.packingRecipeId;
      }
    } else {
      const resolvedPkg = await resolvePackagingConsumption(
        req.user._id,
        platform,
        req.body.packingRecipeId,
        1
      );
      resolvedRecipeId = resolvedPkg.resolvedRecipeId;
      consumedPackaging.push(...resolvedPkg.consumedPackaging);
      packagingCostTotal = resolvedPkg.packagingCostTotal;
    }

    const initialStatus = ['Pending', 'Packed/Dispatched', 'Delivered'].includes(req.body.status)
      ? req.body.status
      : 'Packed/Dispatched';

    const sellingPrice = Math.max(0, Number(req.body.sellingPrice) || 0);
    const expectedSettlement = Number(req.body.expectedSettlement) || 0;
    const gstAmount = Math.max(0, Number(req.body.gstAmount) || 0);
    const netProfit =
      expectedSettlement > 0
        ? round2(expectedSettlement - gstAmount - productCostTotal - packagingCostTotal)
        : 0;

    const orderDraft = {
      user: req.user._id,
      orderNumber,
      platform,
      orderDate: req.body.orderDate ? new Date(req.body.orderDate) : new Date(),
      customerName: String(req.body.customerName || '').trim(),
      customerCity: String(req.body.customerCity || '').trim(),
      customerState: String(req.body.customerState || '').trim(),
      items: resolvedItems,
      packingRecipe: resolvedRecipeId,
      consumedPackaging,
      financials: {
        sellingPrice,
        expectedSettlement,
        actualSettlement: initialStatus === 'Delivered' ? expectedSettlement : 0,
        gstAmount,
        productCostTotal,
        packagingCostTotal,
        returnPenaltyFee: 0,
        netProfit,
      },
      status: initialStatus,
      stockDeducted: false,
      returnRestocked: false,
      notes: String(req.body.notes || '').trim(),
    };

    let deductionReceipt = null;
    try {
      if (initialStatus === 'Packed/Dispatched' || initialStatus === 'Delivered') {
        deductionReceipt = await verifyAndDeductStock(req.user._id, orderDraft);
        orderDraft.stockDeducted = true;
      }

      const createdOrder = await Order.create(orderDraft);
      return res.status(201).json({ order: createdOrder });
    } catch (createErr) {
      if (deductionReceipt) {
        await rollbackStockDeduction(req.user._id, deductionReceipt).catch(() => {});
      }
      throw createErr;
    }
  } catch (err) {
    return next(err);
  }
});

async function applyOrderStatusTransition(userId, order, nextStatus, body = {}) {
  const validStatuses = [
    'Pending',
    'Packed/Dispatched',
    'Delivered',
    'RTO (Courier Return)',
    'Customer Return',
    'Cancelled',
  ];
  if (!validStatuses.includes(nextStatus)) {
    const err = new Error('Invalid order status.');
    err.status = 400;
    throw err;
  }

  if (
    order.entryMode === 'daily-return' &&
    !['RTO (Courier Return)', 'Customer Return'].includes(nextStatus)
  ) {
    const err = new Error(
      'Daily Return entries cannot be dispatched or cancelled; resolve items in Return QC or delete the return entry.'
    );
    err.status = 400;
    throw err;
  }

  const fin = order.financials;
  const restockGarment = body.restockGarment !== false;
  const returnPenaltyFee = Math.max(0, Number(body.returnPenaltyFee) || 0);

  if (body.notes !== undefined && body.notes !== '') {
    order.notes = String(body.notes || '').trim();
  }

  if (
    (nextStatus === 'Packed/Dispatched' || nextStatus === 'Delivered') &&
    !order.stockDeducted
  ) {
    await verifyAndDeductStock(userId, order);
    order.stockDeducted = true;
    order.status = nextStatus;

    if (nextStatus === 'Delivered' && body.actualSettlement !== undefined) {
      fin.actualSettlement = Number(body.actualSettlement) || 0;
    }
    const payout =
      fin.actualSettlement > 0 ? fin.actualSettlement : Number(fin.expectedSettlement) || 0;
    fin.netProfit =
      payout > 0
        ? round2(
            payout -
              (fin.gstAmount || 0) -
              (fin.productCostTotal || 0) -
              (fin.packagingCostTotal || 0)
          )
        : 0;
  } else if (nextStatus === 'Delivered') {
    order.status = 'Delivered';
    if (body.actualSettlement !== undefined && body.actualSettlement !== '') {
      fin.actualSettlement = Number(body.actualSettlement) || 0;
    }
    const payout =
      fin.actualSettlement > 0 ? fin.actualSettlement : Number(fin.expectedSettlement) || 0;
    fin.netProfit =
      payout > 0
        ? round2(
            payout -
              (fin.gstAmount || 0) -
              (fin.productCostTotal || 0) -
              (fin.packagingCostTotal || 0)
          )
        : 0;
  } else if (nextStatus === 'RTO (Courier Return)' || nextStatus === 'Customer Return') {
    const wasAlreadyReturned =
      order.status === 'RTO (Courier Return)' || order.status === 'Customer Return';
    order.status = nextStatus;
    fin.returnPenaltyFee = returnPenaltyFee;
    fin.gstAmount = 0;

    const initialCond = ['Pending QC', 'Needs Wash', 'Damaged'].includes(body.initialCondition)
      ? body.initialCondition
      : restockGarment === false
        ? 'Damaged'
        : 'Pending QC';

    order.returnRestocked = false;
    const totalReturnQty = (order.items || []).reduce(
      (s, it) => s + (Number(it.quantity) || 0),
      0
    );
    order.returnBreakdown = {
      totalReturnedQty: totalReturnQty,
      goodQty: 0,
      damagedQty: initialCond === 'Damaged' ? totalReturnQty : 0,
    };

    if (initialCond === 'Damaged') {
      fin.netProfit = round2(
        -((fin.productCostTotal || 0) + (fin.packagingCostTotal || 0) + returnPenaltyFee)
      );
    } else {
      fin.netProfit = round2(-((fin.packagingCostTotal || 0) + returnPenaltyFee));
    }

    if (wasAlreadyReturned) {
      const retType = nextStatus === 'RTO (Courier Return)' ? 'RTO' : 'Customer Return';
      await ReturnHold.updateMany(
        { order: order._id, user: userId },
        { $set: { returnType: retType } }
      );
    } else if (order.items?.length) {
      const prodIds = [...new Set(order.items.map((it) => String(it.product)))];
      const prodDocs = await Product.find({ _id: { $in: prodIds }, user: userId });
      const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));
      const retType = nextStatus === 'RTO (Courier Return)' ? 'RTO' : 'Customer Return';

      const holdsToInsert = [];
      const qcMovs = [];
      for (const it of order.items) {
        const prod = prodMap.get(String(it.product));
        const variant = prod?.variants.id(it.variantId);
        const q = Number(it.quantity) || 0;
        holdsToInsert.push({
          user: userId,
          product: it.product,
          variantId: it.variantId,
          order: order._id,
          orderNumber: order.orderNumber,
          platform: order.platform,
          returnType: retType,
          returnDate: new Date(),
          sku: it.sku,
          productTitle: it.productTitle,
          color: it.color,
          size: it.size,
          qty: q,
          remainingQty: initialCond === 'Damaged' ? 0 : q,
          unitCost: Number(it.unitCostAtSale) || 0,
          returnPenaltyFee: 0,
          status: initialCond,
          resolvedAt: initialCond === 'Damaged' ? new Date() : null,
          notes: order.notes || '',
        });
        qcMovs.push({
          user: userId,
          productId: it.product,
          activityDate: new Date(),
          itemType: 'ProductVariant',
          itemName: `${it.productTitle} (${it.color} / ${it.size})`,
          skuOrCategory: it.sku,
          color: it.color || variant?.color || '',
          changeType: 'Return QC Hold',
          delta: 0,
          balanceAfter: Number(variant?.stock) || 0,
          unitCost: Number(it.unitCostAtSale) || 0,
          sizeBreakdown: `${it.size}: ${q} pcs`,
          note: `${nextStatus} — Order #${order.orderNumber} (${initialCond})`,
        });
      }
      await ReturnHold.insertMany(holdsToInsert);
      await StockMovement.insertMany(qcMovs);
    }
  } else if (nextStatus === 'Cancelled') {
    if (order.returnRestocked) {
      const err = new Error(
        'Return QC has already restocked items for this order. Delete the order entry if you need to void it.'
      );
      err.status = 400;
      throw err;
    }
    const wasReturnStatus =
      order.status === 'RTO (Courier Return)' || order.status === 'Customer Return';
    if (wasReturnStatus) {
      await ReturnHold.deleteMany({ order: order._id, user: userId });
    }
    if (order.stockDeducted) {
      await restoreGarmentStock(
        userId,
        order.items,
        'Manual Adjustment',
        `Cancelled Order #${order.orderNumber} (${order.platform})`
      );
      if (!wasReturnStatus) {
        await restorePackagingStock(
          userId,
          order.consumedPackaging,
          `Cancelled Order #${order.orderNumber} (${order.platform})`
        );
      }
      order.stockDeducted = false;
    }
    order.status = 'Cancelled';
    fin.netProfit = 0;
  } else {
    order.status = nextStatus;
  }

  await order.save();
  return order;
}

function normalizeCsvPlatform(raw, fallback = 'Meesho') {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('meesho')) return 'Meesho';
  if (s.includes('flipkart') || s.includes('shopsy')) return 'Flipkart';
  if (s.includes('amazon')) return 'Amazon';
  if (s.includes('offline') || s.includes('other') || s.includes('website')) return 'Offline/Other';
  return ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'].includes(fallback)
    ? fallback
    : 'Meesho';
}

function normalizeCsvOrderStatus(raw, fallback = 'Packed/Dispatched') {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes('deliver')) return 'Delivered';
  if (s.includes('rto') || s.includes('courier return') || s.includes('undeliver')) {
    return 'RTO (Courier Return)';
  }
  if (s.includes('return') || s.includes('dto') || s.includes('refund')) {
    return 'Customer Return';
  }
  if (s.includes('cancel')) return 'Cancelled';
  if (s.includes('pend') || s.includes('hold') || s.includes('ready to ship')) {
    return 'Pending';
  }
  if (s.includes('ship') || s.includes('dispatch') || s.includes('pack') || s.includes('transit')) {
    return 'Packed/Dispatched';
  }
  return fallback;
}

router.post('/bulk-import', async (req, res, next) => {
  try {
    const rawRows = Array.isArray(req.body.rows) ? req.body.rows : [];
    const defaultPlatform = normalizeCsvPlatform(req.body.defaultPlatform || 'Meesho');
    const deductStock = req.body.deductStock !== false;

    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'Upload at least one CSV row to import.' });
    }
    if (rawRows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 rows can be imported at once.' });
    }

    const [products, existingOrders] = await Promise.all([
      Product.find({ user: req.user._id, isActive: { $ne: false } }),
      Order.find({ user: req.user._id }).select('orderNumber'),
    ]);

    const skuIndex = new Map();
    for (const prod of products) {
      for (const variant of prod.variants || []) {
        const key = String(variant.sku || '').trim().toUpperCase();
        if (key) {
          skuIndex.set(key, { product: prod, variant });
        }
      }
    }

    const existingOrderNums = new Set(
      existingOrders.map((o) => String(o.orderNumber || '').trim().toLowerCase()).filter(Boolean)
    );

    let createdCount = 0;
    let skippedDuplicates = 0;
    const failedRows = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const row = rawRows[i] || {};
      const rowNum = i + 1;
      const skuRaw = String(row.sku || '').trim().toUpperCase();
      const orderNumRaw = String(row.orderNumber || '').trim();
      const qty = Math.max(1, Math.round(Number(row.quantity) || 1));

      if (!skuRaw) {
        failedRows.push({ rowNumber: rowNum, orderNumber: orderNumRaw, sku: '', error: 'Missing SKU' });
        continue;
      }

      const match = skuIndex.get(skuRaw);
      if (!match) {
        failedRows.push({
          rowNumber: rowNum,
          orderNumber: orderNumRaw,
          sku: skuRaw,
          error: `SKU "${skuRaw}" not found in Stock`,
        });
        continue;
      }

      if (orderNumRaw && existingOrderNums.has(orderNumRaw.toLowerCase())) {
        skippedDuplicates += 1;
        continue;
      }

      const platform = normalizeCsvPlatform(row.platform, defaultPlatform);
      const status = normalizeCsvOrderStatus(row.status, 'Packed/Dispatched');
      const parsedDate = row.orderDate ? new Date(row.orderDate) : new Date();
      const orderDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const orderNumber =
        orderNumRaw || (await generateBatchRef(req.user._id, platform, orderDate, 'dispatch'));

      const unitCostAtSale = round2(
        (Number(match.variant.costPrice) || 0) + (Number(match.product.extraTagPackingCost) || 0)
      );
      const productCostTotal = round2(qty * unitCostAtSale);

      const resolvedPkg = await resolvePackagingConsumption(req.user._id, platform, undefined, qty);
      const sellingPrice = Math.max(0, Number(row.sellingPrice) || 0);
      const expectedSettlement = Number(row.expectedSettlement) || 0;
      const gstPct = Number(match.product.gstPct ?? 5);
      const gstAmount =
        sellingPrice > 0 ? round2(sellingPrice - sellingPrice / (1 + gstPct / 100)) : 0;

      const isReturn =
        status === 'RTO (Courier Return)' || status === 'Customer Return';

      const orderDraft = {
        user: req.user._id,
        orderNumber,
        platform,
        orderDate,
        customerName: String(row.customerName || '').trim(),
        customerCity: String(row.customerCity || '').trim(),
        customerState: String(row.customerState || '').trim(),
        items: [
          {
            product: match.product._id,
            variantId: match.variant._id,
            sku: match.variant.sku,
            productTitle: match.product.title,
            color: match.variant.color,
            size: match.variant.size,
            quantity: qty,
            unitCostAtSale,
          },
        ],
        packingRecipe: resolvedPkg.resolvedRecipeId,
        consumedPackaging: resolvedPkg.consumedPackaging,
        financials: {
          sellingPrice,
          expectedSettlement,
          actualSettlement: status === 'Delivered' ? expectedSettlement : 0,
          gstAmount: isReturn ? 0 : gstAmount,
          productCostTotal,
          packagingCostTotal: resolvedPkg.packagingCostTotal,
          returnPenaltyFee: 0,
          netProfit: isReturn
            ? round2(-resolvedPkg.packagingCostTotal)
            : expectedSettlement > 0
              ? round2(
                  expectedSettlement -
                    gstAmount -
                    productCostTotal -
                    resolvedPkg.packagingCostTotal
                )
              : 0,
        },
        status,
        stockDeducted: false,
        returnRestocked: false,
        returnBreakdown: isReturn
          ? { totalReturnedQty: qty, goodQty: 0, damagedQty: 0 }
          : { totalReturnedQty: 0, goodQty: 0, damagedQty: 0 },
        notes: String(row.notes || 'Imported via CSV').trim(),
      };

      try {
        if (deductStock && (status === 'Packed/Dispatched' || status === 'Delivered')) {
          const freshVariant = match.product.variants.id(match.variant._id);
          if ((Number(freshVariant?.stock) || 0) >= qty) {
            await verifyAndDeductStock(req.user._id, orderDraft);
            orderDraft.stockDeducted = true;
            freshVariant.stock = round2((Number(freshVariant.stock) || 0) - qty);
          }
        }

        const created = await Order.create(orderDraft);
        existingOrderNums.add(orderNumber.toLowerCase());

        if (isReturn) {
          const retType = status === 'RTO (Courier Return)' ? 'RTO' : 'Customer Return';
          await ReturnHold.create({
            user: req.user._id,
            product: match.product._id,
            variantId: match.variant._id,
            order: created._id,
            orderNumber: created.orderNumber,
            platform,
            returnType: retType,
            returnDate: orderDate,
            sku: match.variant.sku,
            productTitle: match.product.title,
            color: match.variant.color,
            size: match.variant.size,
            qty,
            remainingQty: qty,
            unitCost: unitCostAtSale,
            returnPenaltyFee: 0,
            status: 'Pending QC',
            notes: created.notes,
          });
        }

        createdCount += 1;
      } catch (rowErr) {
        failedRows.push({
          rowNumber: rowNum,
          orderNumber,
          sku: skuRaw,
          error: rowErr.message || 'Import error',
        });
      }
    }

    return res.status(201).json({
      createdCount,
      skippedDuplicates,
      failedRows,
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/bulk-status', async (req, res, next) => {
  try {
    const rawIds = Array.isArray(req.body.orderIds) ? req.body.orderIds : [];
    const nextStatus = req.body.status;

    if (rawIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one order first.' });
    }
    if (
      ![
        'Pending',
        'Packed/Dispatched',
        'Delivered',
        'RTO (Courier Return)',
        'Customer Return',
        'Cancelled',
      ].includes(nextStatus)
    ) {
      return res.status(400).json({ error: 'Invalid target order status.' });
    }

    const validIds = rawIds.filter(mongoose.isValidObjectId);
    const orders = await Order.find({ _id: { $in: validIds }, user: req.user._id });
    const orderMap = new Map(orders.map((o) => [String(o._id), o]));

    let updatedCount = 0;
    const failed = [];

    for (const id of validIds) {
      const ord = orderMap.get(String(id));
      if (!ord) continue;
      try {
        await applyOrderStatusTransition(req.user._id, ord, nextStatus, req.body);
        updatedCount += 1;
      } catch (err) {
        failed.push({
          id: String(ord._id),
          orderNumber: ord.orderNumber,
          error: err.message || 'Failed to update status',
        });
      }
    }

    return res.json({ updatedCount, failed });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }

    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    await applyOrderStatusTransition(req.user._id, order, req.body.status, req.body);
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }

    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const isReturnOrder =
      order.entryMode === 'daily-return' ||
      order.status === 'RTO (Courier Return)' ||
      order.status === 'Customer Return';

    if (isReturnOrder) {
      const restockedHolds = await ReturnHold.find({
        order: order._id,
        user: req.user._id,
        status: 'Restocked',
      });

      if (restockedHolds.length > 0) {
        const prodIds = [...new Set(restockedHolds.map((h) => String(h.product)))];
        const prodDocs = await Product.find({ _id: { $in: prodIds }, user: req.user._id });
        const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));
        for (const h of restockedHolds) {
          const prod = prodMap.get(String(h.product));
          const variant = prod?.variants.id(h.variantId);
          if (!variant) continue;
          const undoQty = Number(h.qty) || 0;
          if (undoQty > 0) {
            variant.stock = Math.max(0, round2((Number(variant.stock) || 0) - undoQty));
          }
        }
        await Promise.all(Array.from(prodMap.values()).map((p) => p.save()));
      } else {
        const goodQtyTotal = Number(order.returnBreakdown?.goodQty) || 0;
        if (order.returnRestocked && goodQtyTotal > 0 && order.items?.length) {
          const prodIds = [...new Set(order.items.map((it) => String(it.product)))];
          const prodDocs = await Product.find({ _id: { $in: prodIds }, user: req.user._id });
          const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));
          let remainingUndo = goodQtyTotal;
          for (const it of order.items) {
            if (remainingUndo <= 0) break;
            const prod = prodMap.get(String(it.product));
            const variant = prod?.variants.id(it.variantId);
            if (!variant) continue;
            const take = Math.min(remainingUndo, Number(it.quantity) || 0);
            variant.stock = Math.max(0, round2((Number(variant.stock) || 0) - take));
            remainingUndo -= take;
          }
          await Promise.all(Array.from(prodMap.values()).map((p) => p.save()));
        }
      }
      await ReturnHold.deleteMany({ order: order._id, user: req.user._id });
    }

    if (order.stockDeducted && order.entryMode !== 'daily-return') {
      await restoreGarmentStock(
        req.user._id,
        order.items,
        'Manual Adjustment',
        `Deleted Order #${order.orderNumber} (${order.platform})`
      );
      await restorePackagingStock(
        req.user._id,
        order.consumedPackaging,
        `Deleted Order #${order.orderNumber} (${order.platform})`
      );
    }

    await Order.deleteOne({ _id: order._id });
    return res.json({ ok: true, id: String(order._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
