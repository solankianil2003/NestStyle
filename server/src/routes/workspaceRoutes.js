const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const StockMovement = require('../models/StockMovement');
const Order = require('../models/Order');
const ReturnHold = require('../models/ReturnHold');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const SupplierPayment = require('../models/SupplierPayment');
const WorkspacePartner = require('../models/WorkspacePartner');
const brand = require('../config/brand');
const { clearUserWorkspaceData } = require('../utils/clearUserWorkspaceData');
const {
  protect,
  requireWorkspaceOwner,
  DEMO_RESTRICTED_MSG,
} = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

async function getSharedWorkspacesForUser(authUser) {
  if (!authUser?._id) return [];
  const emailLower = String(authUser.email || '').trim().toLowerCase();
  const memberships = await WorkspacePartner.find({
    $or: [{ partnerUser: authUser._id }, { partnerEmail: emailLower }],
  }).sort({ createdAt: -1 });

  const list = [];
  for (const m of memberships) {
    if (String(m.owner) === String(authUser._id)) continue;
    const ownerDoc = await User.findById(m.owner).select(
      'name email businessName brandName gstNumber isDemo'
    );
    if (!ownerDoc) continue;
    list.push({
      connectionId: String(m._id),
      ownerId: String(ownerDoc._id),
      ownerName: ownerDoc.name,
      ownerEmail: ownerDoc.email,
      businessName: ownerDoc.businessName || brand.defaultBusinessName,
      brandName: ownerDoc.brandName || brand.defaultBrandName,
      permission: m.permission === 'edit' ? 'edit' : 'read',
      connectedAt: m.createdAt,
    });
  }
  return list;
}

function stripDangerousKeys(value, depth = 0) {
  if (depth > 8) return undefined;
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
      continue;
    }
    clean[k] = stripDangerousKeys(v, depth + 1);
  }
  return clean;
}

function toPlainDocs(docs) {
  return (docs || []).map((doc) => {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.__v;
    delete obj.user;
    return obj;
  });
}

function formatPartnerEntry(row, userDoc = null) {
  return {
    id: String(row._id),
    partnerEmail: row.partnerEmail,
    partnerName: userDoc?.name || row.partnerName || '',
    partnerRegistered: Boolean(userDoc || row.partnerUser),
    permission: row.permission === 'edit' ? 'edit' : 'read',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

router.get('/summary', async (req, res, next) => {
  try {
    const ownerPartnersRaw = await WorkspacePartner.find({ owner: req.authUser._id }).sort({
      createdAt: -1,
    });

    const partners = [];
    for (const p of ownerPartnersRaw) {
      let partnerUserDoc = null;
      if (p.partnerUser) {
        partnerUserDoc = await User.findById(p.partnerUser).select('name email');
      }
      if (!partnerUserDoc) {
        partnerUserDoc = await User.findOne({ email: p.partnerEmail }).select('name email');
      }
      partners.push(formatPartnerEntry(p, partnerUserDoc));
    }

    const [
      sharedWithMe,
      products,
      packagingItems,
      packingRecipes,
      stockMovements,
      orders,
      returnHolds,
      expenses,
      settlements,
      supplierPayments,
    ] = await Promise.all([
      getSharedWorkspacesForUser(req.authUser),
      Product.countDocuments({ user: req.user._id }),
      PackagingItem.countDocuments({ user: req.user._id }),
      PackingRecipe.countDocuments({ user: req.user._id }),
      StockMovement.countDocuments({ user: req.user._id }),
      Order.countDocuments({ user: req.user._id }),
      ReturnHold.countDocuments({ user: req.user._id }),
      Expense.countDocuments({ user: req.user._id }),
      Settlement.countDocuments({ user: req.user._id }),
      SupplierPayment.countDocuments({ user: req.user._id }),
    ]);

    return res.json({
      workspaceRole: req.workspaceRole,
      canEditWorkspace: req.canEditWorkspace,
      partners,
      sharedWithMe,
      recordCounts: {
        products,
        packagingItems,
        packingRecipes,
        stockMovements,
        orders,
        returnHolds,
        expenses,
        settlements,
        supplierPayments,
        totalRecords:
          products +
          packagingItems +
          packingRecipes +
          stockMovements +
          orders +
          returnHolds +
          expenses +
          settlements +
          supplierPayments,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/partners', requireWorkspaceOwner, async (req, res, next) => {
  try {
    if (req.authUser.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }

    const partnerEmail = String(req.body.email || req.body.partnerEmail || '')
      .trim()
      .toLowerCase();
    const partnerNameInput = String(req.body.name || req.body.partnerName || '').trim().slice(0, 80);
    const permission = req.body.permission === 'edit' ? 'edit' : 'read';

    if (!/^\S+@\S+\.\S+$/.test(partnerEmail)) {
      return res.status(400).json({ error: 'Please enter a valid partner email address.' });
    }
    if (partnerEmail === String(req.authUser.email).toLowerCase()) {
      return res.status(400).json({ error: 'You cannot add your own email as a partner.' });
    }

    const existing = await WorkspacePartner.findOne({
      owner: req.authUser._id,
      partnerEmail,
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: 'This partner email is already connected to your shop.' });
    }

    const existingUser = await User.findOne({ email: partnerEmail }).select('name email');

    const created = await WorkspacePartner.create({
      owner: req.authUser._id,
      partnerEmail,
      partnerUser: existingUser ? existingUser._id : null,
      partnerName: existingUser?.name || partnerNameInput,
      permission,
    });

    return res.status(201).json({
      partner: formatPartnerEntry(created, existingUser),
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/partners/:id', requireWorkspaceOwner, async (req, res, next) => {
  try {
    if (req.authUser.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid partner connection ID.' });
    }

    const permission = req.body.permission === 'edit' ? 'edit' : req.body.permission === 'read' ? 'read' : '';
    if (!permission) {
      return res.status(400).json({ error: 'Permission must be "read" or "edit".' });
    }

    const doc = await WorkspacePartner.findOne({
      _id: req.params.id,
      owner: req.authUser._id,
    });
    if (!doc) {
      return res.status(404).json({ error: 'Partner connection not found.' });
    }

    doc.permission = permission;
    await doc.save();

    const partnerUserDoc = doc.partnerUser
      ? await User.findById(doc.partnerUser).select('name email')
      : await User.findOne({ email: doc.partnerEmail }).select('name email');

    return res.json({
      partner: formatPartnerEntry(doc, partnerUserDoc),
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/partners/:id', requireWorkspaceOwner, async (req, res, next) => {
  try {
    if (req.authUser.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid partner connection ID.' });
    }

    const deleted = await WorkspacePartner.findOneAndDelete({
      _id: req.params.id,
      owner: req.authUser._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Partner connection not found.' });
    }

    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/leave/:ownerId', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.ownerId)) {
      return res.status(400).json({ error: 'Invalid shop owner ID.' });
    }

    const deleted = await WorkspacePartner.findOneAndDelete({
      owner: req.params.ownerId,
      $or: [
        { partnerUser: req.authUser._id },
        { partnerEmail: String(req.authUser.email).toLowerCase() },
      ],
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Shared shop connection not found.' });
    }

    return res.json({ ok: true, ownerId: String(req.params.ownerId) });
  } catch (err) {
    return next(err);
  }
});

router.get('/backup', async (req, res, next) => {
  try {
    if (!req.canEditWorkspace) {
      return res.status(403).json({
        error: 'Read-only partner mode: Ask the owner for Allow Edit access or backup copy.',
      });
    }

    const targetUserId = req.user._id;
    const [
      products,
      packagingItems,
      packingRecipes,
      stockMovements,
      orders,
      returnHolds,
      expenses,
      settlements,
      supplierPayments,
    ] = await Promise.all([
      Product.find({ user: targetUserId }).sort({ createdAt: 1 }),
      PackagingItem.find({ user: targetUserId }).sort({ createdAt: 1 }),
      PackingRecipe.find({ user: targetUserId }).sort({ createdAt: 1 }),
      StockMovement.find({ user: targetUserId }).sort({ createdAt: 1 }),
      Order.find({ user: targetUserId }).sort({ orderDate: 1, createdAt: 1 }),
      ReturnHold.find({ user: targetUserId }).sort({ returnDate: 1, createdAt: 1 }),
      Expense.find({ user: targetUserId }).sort({ expenseDate: 1, createdAt: 1 }),
      Settlement.find({ user: targetUserId }).sort({ settlementDate: 1, createdAt: 1 }),
      SupplierPayment.find({ user: targetUserId }).sort({ paymentDate: 1, createdAt: 1 }),
    ]);

    const payload = {
      format: 'sellerdesk-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      sourceAccount: {
        businessName: req.user.businessName || brand.defaultBusinessName,
        brandName: req.user.brandName || brand.defaultBrandName,
        gstNumber: req.user.gstNumber || '',
        defaultBufferSettings: {
          packagingCostPerOrder: req.user.defaultBufferSettings?.packagingCostPerOrder ?? 7.5,
          returnBufferPct: req.user.defaultBufferSettings?.returnBufferPct ?? 12,
          targetMarginPct: req.user.defaultBufferSettings?.targetMarginPct ?? 20,
        },
      },
      data: {
        products: toPlainDocs(products),
        packagingItems: toPlainDocs(packagingItems),
        packingRecipes: toPlainDocs(packingRecipes),
        stockMovements: toPlainDocs(stockMovements),
        orders: toPlainDocs(orders),
        returnHolds: toPlainDocs(returnHolds),
        expenses: toPlainDocs(expenses),
        settlements: toPlainDocs(settlements),
        supplierPayments: toPlainDocs(supplierPayments),
      },
    };

    const brandSlug =
      String(req.user.brandName || brand.csvPrefix || 'shop')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'shop';
    const dateStamp = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${brand.csvPrefix}-backup-${brandSlug}-${dateStamp}.json"`
    );
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    return next(err);
  }
});

router.post('/restore', requireWorkspaceOwner, async (req, res, next) => {
  try {
    if (req.authUser.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }

    const rawBackup = stripDangerousKeys(req.body?.backup || req.body);
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    const applyProfileSettings = Boolean(req.body?.applyProfileSettings);

    if (!rawBackup || typeof rawBackup !== 'object' || !rawBackup.data || typeof rawBackup.data !== 'object') {
      return res.status(400).json({
        error: 'Invalid backup file. Please upload a valid SellerDesk JSON database backup.',
      });
    }

    const data = rawBackup.data;
    const ensureArray = (val) => (Array.isArray(val) ? val : []);
    const srcProducts = ensureArray(data.products);
    const srcPackaging = ensureArray(data.packagingItems);
    const srcRecipes = ensureArray(data.packingRecipes);
    const srcMovements = ensureArray(data.stockMovements);
    const srcOrders = ensureArray(data.orders);
    const srcHolds = ensureArray(data.returnHolds);
    const srcExpenses = ensureArray(data.expenses);
    const srcSettlements = ensureArray(data.settlements);
    const srcSupplierPayments = ensureArray(data.supplierPayments);

    const totalIncoming =
      srcProducts.length +
      srcPackaging.length +
      srcRecipes.length +
      srcMovements.length +
      srcOrders.length +
      srcHolds.length +
      srcExpenses.length +
      srcSettlements.length +
      srcSupplierPayments.length;

    if (totalIncoming === 0 && !applyProfileSettings) {
      return res.status(400).json({ error: 'The selected backup file contains no records to import.' });
    }

    const targetUserId = req.authUser._id;

    if (mode === 'replace') {
      await clearUserWorkspaceData(targetUserId);
    }

    const productIdMap = new Map();
    const variantIdMap = new Map();
    const packagingIdMap = new Map();
    const recipeIdMap = new Map();
    const orderIdMap = new Map();

    const preparedProducts = [];
    for (const p of srcProducts) {
      if (!p || !p.title || !Array.isArray(p.variants) || p.variants.length === 0) continue;
      const newProdId = new mongoose.Types.ObjectId();
      if (p._id) productIdMap.set(String(p._id), newProdId);

      const variants = p.variants
        .filter((v) => v && v.sku && v.color && v.size)
        .map((v) => {
          const newVarId = new mongoose.Types.ObjectId();
          if (v._id) variantIdMap.set(String(v._id), newVarId);
          return {
            _id: newVarId,
            sku: String(v.sku).trim().toUpperCase(),
            color: String(v.color).trim(),
            size: String(v.size).trim(),
            costPrice: Math.max(0, Number(v.costPrice) || 0),
            stock: Math.max(0, Number(v.stock) || 0),
            lowStockThreshold: Math.max(0, Number(v.lowStockThreshold ?? 5)),
          };
        });

      if (variants.length === 0) continue;
      const rawImg = String(p.imageUrl || '').trim();
      const safeImageUrl =
        rawImg.length <= 350000 &&
        (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawImg) ||
          (/^https?:\/\/\S+$/i.test(rawImg) && rawImg.length <= 2048))
          ? rawImg
          : '';
      preparedProducts.push({
        _id: newProdId,
        user: targetUserId,
        title: String(p.title).trim(),
        brand: String(p.brand || req.authUser.brandName || brand.defaultBrandName).trim(),
        category: String(p.category || 'Track Pants').trim(),
        hsnCode: String(p.hsnCode || '6103').trim(),
        gstPct: Math.min(28, Math.max(0, Number(p.gstPct ?? 5))),
        supplierName: String(p.supplierName || '').trim(),
        extraTagPackingCost: Math.max(0, Number(p.extraTagPackingCost) || 0),
        purchaseDate: p.purchaseDate ? new Date(p.purchaseDate) : new Date(),
        imageUrl: safeImageUrl,
        variants,
        isActive: p.isActive !== undefined ? Boolean(p.isActive) : true,
        createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
        updatedAt: p.updatedAt ? new Date(p.updatedAt) : new Date(),
      });
    }

    const preparedPackaging = [];
    for (const pkg of srcPackaging) {
      if (!pkg || !pkg.name) continue;
      const newPkgId = new mongoose.Types.ObjectId();
      if (pkg._id) packagingIdMap.set(String(pkg._id), newPkgId);
      preparedPackaging.push({
        _id: newPkgId,
        user: targetUserId,
        name: String(pkg.name).trim(),
        category: pkg.category || 'Other',
        platform: pkg.platform || 'All',
        unit: pkg.unit || 'pcs',
        currentStock: Math.max(0, Number(pkg.currentStock) || 0),
        lowStockThreshold: Math.max(0, Number(pkg.lowStockThreshold ?? 50)),
        lastBundleCost: Math.max(0, Number(pkg.lastBundleCost) || 0),
        lastBundleQty: Math.max(1, Number(pkg.lastBundleQty) || 1),
        costPerUnit: Math.max(0, Number(pkg.costPerUnit) || 0),
        notes: String(pkg.notes || '').trim(),
        createdAt: pkg.createdAt ? new Date(pkg.createdAt) : new Date(),
        updatedAt: pkg.updatedAt ? new Date(pkg.updatedAt) : new Date(),
      });
    }

    const preparedRecipes = [];
    for (const rec of srcRecipes) {
      if (!rec || !rec.name || !rec.platform) continue;
      const newRecId = new mongoose.Types.ObjectId();
      if (rec._id) recipeIdMap.set(String(rec._id), newRecId);

      const items = (Array.isArray(rec.items) ? rec.items : [])
        .map((it) => {
          const mappedPkgId = packagingIdMap.get(String(it?.packagingItem || ''));
          if (!mappedPkgId) return null;
          return {
            packagingItem: mappedPkgId,
            quantityPerOrder: Math.max(0.01, Number(it.quantityPerOrder) || 1),
          };
        })
        .filter(Boolean);

      preparedRecipes.push({
        _id: newRecId,
        user: targetUserId,
        platform: rec.platform,
        name: String(rec.name).trim(),
        items,
        isDefaultForPlatform: Boolean(rec.isDefaultForPlatform),
        createdAt: rec.createdAt ? new Date(rec.createdAt) : new Date(),
        updatedAt: rec.updatedAt ? new Date(rec.updatedAt) : new Date(),
      });
    }

    const preparedOrders = [];
    for (const ord of srcOrders) {
      if (!ord || !ord.platform || !Array.isArray(ord.items) || ord.items.length === 0) continue;
      const mappedItems = ord.items.map((it) => ({
        product: productIdMap.get(String(it.product || '')) || new mongoose.Types.ObjectId(),
        variantId: variantIdMap.get(String(it.variantId || '')) || new mongoose.Types.ObjectId(),
        sku: String(it.sku || 'SKU').trim().toUpperCase(),
        productTitle: String(it.productTitle || 'Garment').trim(),
        color: String(it.color || '').trim(),
        size: String(it.size || '').trim(),
        quantity: Math.max(1, Number(it.quantity) || 1),
        unitCostAtSale: Math.max(0, Number(it.unitCostAtSale) || 0),
      }));

      const mappedConsumed = (Array.isArray(ord.consumedPackaging) ? ord.consumedPackaging : [])
        .map((cp) => ({
          packagingItem:
            packagingIdMap.get(String(cp.packagingItem || '')) || new mongoose.Types.ObjectId(),
          name: String(cp.name || 'Packaging').trim(),
          quantity: Math.max(0, Number(cp.quantity) || 0),
          unitCostAtSale: Math.max(0, Number(cp.unitCostAtSale) || 0),
        }));

      const newOrderId = new mongoose.Types.ObjectId();
      if (ord._id) orderIdMap.set(String(ord._id), newOrderId);

      preparedOrders.push({
        _id: newOrderId,
        user: targetUserId,
        orderNumber: String(ord.orderNumber || '').trim(),
        platform: ord.platform,
        orderDate: ord.orderDate ? new Date(ord.orderDate) : new Date(),
        customerName: String(ord.customerName || '').trim(),
        customerCity: String(ord.customerCity || '').trim(),
        customerState: String(ord.customerState || '').trim(),
        items: mappedItems,
        packingRecipe: ord.packingRecipe ? recipeIdMap.get(String(ord.packingRecipe)) || null : null,
        consumedPackaging: mappedConsumed,
        financials: {
          sellingPrice: Math.max(0, Number(ord.financials?.sellingPrice) || 0),
          expectedSettlement: Number(ord.financials?.expectedSettlement) || 0,
          actualSettlement: Number(ord.financials?.actualSettlement) || 0,
          gstAmount: Math.max(0, Number(ord.financials?.gstAmount) || 0),
          productCostTotal: Math.max(0, Number(ord.financials?.productCostTotal) || 0),
          packagingCostTotal: Math.max(0, Number(ord.financials?.packagingCostTotal) || 0),
          returnPenaltyFee: Math.max(0, Number(ord.financials?.returnPenaltyFee) || 0),
          netProfit: Number(ord.financials?.netProfit) || 0,
        },
        status: ord.status || 'Packed/Dispatched',
        stockDeducted: Boolean(ord.stockDeducted),
        returnRestocked: Boolean(ord.returnRestocked),
        settlementStatus: ord.settlementStatus === 'Settled' ? 'Settled' : 'Unsettled',
        entryMode: ['single', 'daily-dispatch', 'daily-return'].includes(ord.entryMode)
          ? ord.entryMode
          : 'single',
        returnBreakdown: {
          totalReturnedQty: Math.max(0, Number(ord.returnBreakdown?.totalReturnedQty) || 0),
          goodQty: Math.max(0, Number(ord.returnBreakdown?.goodQty) || 0),
          damagedQty: Math.max(0, Number(ord.returnBreakdown?.damagedQty) || 0),
        },
        notes: String(ord.notes || '').trim(),
        createdAt: ord.createdAt ? new Date(ord.createdAt) : new Date(),
        updatedAt: ord.updatedAt ? new Date(ord.updatedAt) : new Date(),
      });
    }

    const preparedMovements = [];
    for (const mov of srcMovements) {
      if (!mov || !mov.itemType || !mov.itemName || !mov.changeType) continue;
      preparedMovements.push({
        _id: new mongoose.Types.ObjectId(),
        user: targetUserId,
        itemType: mov.itemType,
        itemName: String(mov.itemName).trim(),
        skuOrCategory: String(mov.skuOrCategory || '').trim(),
        color: String(mov.color || '').trim(),
        changeType: mov.changeType,
        productId: mov.productId ? productIdMap.get(String(mov.productId)) || null : null,
        activityDate: mov.activityDate ? new Date(mov.activityDate) : null,
        sizeBreakdown: String(mov.sizeBreakdown || '').trim(),
        delta: Number(mov.delta) || 0,
        balanceAfter: Number(mov.balanceAfter) || 0,
        unitCost: Number(mov.unitCost) || 0,
        note: String(mov.note || '').trim(),
        createdAt: mov.createdAt ? new Date(mov.createdAt) : new Date(),
      });
    }

    const preparedHolds = [];
    for (const h of srcHolds) {
      if (!h || !h.platform || !h.returnType || !h.productTitle) continue;
      preparedHolds.push({
        _id: new mongoose.Types.ObjectId(),
        user: targetUserId,
        product: productIdMap.get(String(h.product || '')) || new mongoose.Types.ObjectId(),
        variantId: variantIdMap.get(String(h.variantId || '')) || new mongoose.Types.ObjectId(),
        order: h.order ? orderIdMap.get(String(h.order)) || null : null,
        orderNumber: String(h.orderNumber || '').trim(),
        platform: h.platform,
        returnType: h.returnType,
        returnDate: h.returnDate ? new Date(h.returnDate) : new Date(),
        sku: String(h.sku || '').trim().toUpperCase(),
        productTitle: String(h.productTitle).trim(),
        color: String(h.color || '').trim(),
        size: String(h.size || '').trim(),
        qty: Math.max(1, Number(h.qty) || 1),
        remainingQty: Math.max(0, Number(h.remainingQty ?? h.qty) || 0),
        unitCost: Math.max(0, Number(h.unitCost) || 0),
        sunkPackagingCost: Math.max(0, Number(h.sunkPackagingCost) || 0),
        returnPenaltyFee: Math.max(0, Number(h.returnPenaltyFee) || 0),
        status: h.status || 'Pending QC',
        resolvedAt: h.resolvedAt ? new Date(h.resolvedAt) : null,
        notes: String(h.notes || '').trim(),
        createdAt: h.createdAt ? new Date(h.createdAt) : new Date(),
        updatedAt: h.updatedAt ? new Date(h.updatedAt) : new Date(),
      });
    }

    const preparedExpenses = [];
    for (const exp of srcExpenses) {
      if (!exp || !exp.title || !exp.category) continue;
      preparedExpenses.push({
        _id: new mongoose.Types.ObjectId(),
        user: targetUserId,
        title: String(exp.title).trim(),
        category: exp.category,
        platform: exp.platform || 'All',
        amount: Math.max(0, Number(exp.amount) || 0),
        gstInputCredit: Math.max(0, Number(exp.gstInputCredit) || 0),
        vendorName: String(exp.vendorName || '').trim(),
        invoiceNumber: String(exp.invoiceNumber || '').trim(),
        paymentMode: exp.paymentMode || 'UPI',
        expenseDate: exp.expenseDate ? new Date(exp.expenseDate) : new Date(),
        notes: String(exp.notes || '').trim(),
        createdAt: exp.createdAt ? new Date(exp.createdAt) : new Date(),
        updatedAt: exp.updatedAt ? new Date(exp.updatedAt) : new Date(),
      });
    }

    const preparedSettlements = [];
    for (const s of srcSettlements) {
      if (!s || !s.platform) continue;
      const linkedOrders = (Array.isArray(s.linkedOrders) ? s.linkedOrders : []).map((lo) => ({
        order: orderIdMap.get(String(lo.order || '')) || new mongoose.Types.ObjectId(),
        orderNumber: String(lo.orderNumber || '').trim() || 'ORD',
        settledAmount: Number(lo.settledAmount) || 0,
      }));

      preparedSettlements.push({
        _id: new mongoose.Types.ObjectId(),
        user: targetUserId,
        platform: s.platform,
        settlementRef: String(s.settlementRef || '').trim(),
        settlementDate: s.settlementDate ? new Date(s.settlementDate) : new Date(),
        totalAmount: Number(s.totalAmount) || 0,
        tdsDeducted: Math.max(0, Number(s.tdsDeducted) || 0),
        adsOrPenaltyDeduction: Math.max(0, Number(s.adsOrPenaltyDeduction) || 0),
        linkedOrders,
        notes: String(s.notes || '').trim(),
        createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
        updatedAt: s.updatedAt ? new Date(s.updatedAt) : new Date(),
      });
    }

    const preparedSupplierPayments = [];
    for (const sp of srcSupplierPayments) {
      if (!sp || !sp.supplierName) continue;
      preparedSupplierPayments.push({
        _id: new mongoose.Types.ObjectId(),
        user: targetUserId,
        supplierName: String(sp.supplierName).trim(),
        entryType: ['payment', 'bill', 'opening_due'].includes(sp.entryType)
          ? sp.entryType
          : 'payment',
        amount: Math.max(0, Number(sp.amount) || 0),
        paymentDate: sp.paymentDate ? new Date(sp.paymentDate) : new Date(),
        paymentMode: sp.paymentMode || 'UPI',
        reference: String(sp.reference || '').trim(),
        notes: String(sp.notes || '').trim(),
        createdAt: sp.createdAt ? new Date(sp.createdAt) : new Date(),
        updatedAt: sp.updatedAt ? new Date(sp.updatedAt) : new Date(),
      });
    }

    if (preparedProducts.length > 0) await Product.insertMany(preparedProducts);
    if (preparedPackaging.length > 0) await PackagingItem.insertMany(preparedPackaging);
    if (preparedRecipes.length > 0) await PackingRecipe.insertMany(preparedRecipes);
    if (preparedOrders.length > 0) await Order.insertMany(preparedOrders);
    if (preparedMovements.length > 0) await StockMovement.insertMany(preparedMovements);
    if (preparedHolds.length > 0) await ReturnHold.insertMany(preparedHolds);
    if (preparedExpenses.length > 0) await Expense.insertMany(preparedExpenses);
    if (preparedSettlements.length > 0) await Settlement.insertMany(preparedSettlements);
    if (preparedSupplierPayments.length > 0) {
      await SupplierPayment.insertMany(preparedSupplierPayments);
    }

    let updatedUser = req.authUser;
    if (applyProfileSettings && rawBackup.sourceAccount && typeof rawBackup.sourceAccount === 'object') {
      const fullOwnerDoc = await User.findById(req.authUser._id);
      if (fullOwnerDoc) {
        const src = rawBackup.sourceAccount;
        if (src.businessName && String(src.businessName).trim()) {
          fullOwnerDoc.businessName = String(src.businessName).trim().slice(0, 100);
        }
        if (src.brandName && String(src.brandName).trim()) {
          fullOwnerDoc.brandName = String(src.brandName).trim().slice(0, 100);
        }
        if (src.gstNumber !== undefined) {
          const cleanGst = String(src.gstNumber || '').trim().toUpperCase();
          if (!cleanGst || GSTIN_REGEX.test(cleanGst)) {
            fullOwnerDoc.gstNumber = cleanGst;
          }
        }
        if (src.defaultBufferSettings && typeof src.defaultBufferSettings === 'object') {
          const pkg = Number(src.defaultBufferSettings.packagingCostPerOrder);
          const ret = Number(src.defaultBufferSettings.returnBufferPct);
          const mgn = Number(src.defaultBufferSettings.targetMarginPct);
          if (Number.isFinite(pkg) && pkg >= 0) {
            fullOwnerDoc.defaultBufferSettings.packagingCostPerOrder = pkg;
          }
          if (Number.isFinite(ret) && ret >= 0 && ret <= 100) {
            fullOwnerDoc.defaultBufferSettings.returnBufferPct = ret;
          }
          if (Number.isFinite(mgn) && mgn >= 0 && mgn <= 100) {
            fullOwnerDoc.defaultBufferSettings.targetMarginPct = mgn;
          }
        }
        await fullOwnerDoc.save();
        updatedUser = fullOwnerDoc;
      }
    }

    const importedCounts = {
      products: preparedProducts.length,
      packagingItems: preparedPackaging.length,
      packingRecipes: preparedRecipes.length,
      stockMovements: preparedMovements.length,
      orders: preparedOrders.length,
      returnHolds: preparedHolds.length,
      expenses: preparedExpenses.length,
      settlements: preparedSettlements.length,
      supplierPayments: preparedSupplierPayments.length,
    };
    importedCounts.totalImported = Object.values(importedCounts).reduce((s, n) => s + n, 0);

    return res.json({
      ok: true,
      mode,
      importedCounts,
      user: updatedUser.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.getSharedWorkspacesForUser = getSharedWorkspacesForUser;
