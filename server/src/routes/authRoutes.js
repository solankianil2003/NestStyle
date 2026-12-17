const express = require('express');
const User = require('../models/User');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const Order = require('../models/Order');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const ReturnHold = require('../models/ReturnHold');
const StockMovement = require('../models/StockMovement');
const { protect, signToken } = require('../middleware/auth');

const router = express.Router();

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/**
 * POST /api/auth/register
 */
router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const businessName = String(req.body.businessName || '').trim() || 'NextStyle';
    const brandName = String(req.body.brandName || '').trim() || 'NestStyle';
    const gstNumber = String(req.body.gstNumber || '').trim().toUpperCase();

    if (!name) {
      return res.status(400).json({ error: 'Owner name is required.' });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (gstNumber && !GSTIN_REGEX.test(gstNumber)) {
      return res.status(400).json({ error: 'GSTIN format looks invalid (expected 15-character GSTIN).' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name,
      email,
      password,
      businessName,
      brandName,
      gstNumber,
    });

    const token = signToken(user._id);
    return res.status(201).json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matched = await user.comparePassword(password);
    if (!matched) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user._id);
    return res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/auth/me
 */
router.get('/me', protect, async (req, res) => {
  return res.json({ user: req.user.toSafeJSON() });
});

/**
 * PUT /api/auth/profile
 */
router.put('/profile', protect, async (req, res, next) => {
  try {
    const name = req.body.name !== undefined ? String(req.body.name).trim() : req.user.name;
    const businessName =
      req.body.businessName !== undefined
        ? String(req.body.businessName).trim()
        : req.user.businessName;
    const brandName =
      req.body.brandName !== undefined ? String(req.body.brandName).trim() : req.user.brandName;
    const gstNumber =
      req.body.gstNumber !== undefined
        ? String(req.body.gstNumber).trim().toUpperCase()
        : req.user.gstNumber;

    if (!name) {
      return res.status(400).json({ error: 'Owner name cannot be empty.' });
    }
    if (!businessName) {
      return res.status(400).json({ error: 'Business name cannot be empty.' });
    }
    if (!brandName) {
      return res.status(400).json({ error: 'Brand name cannot be empty.' });
    }
    if (gstNumber && !GSTIN_REGEX.test(gstNumber)) {
      return res.status(400).json({ error: 'GSTIN format looks invalid (expected 15-character GSTIN).' });
    }

    req.user.name = name;
    req.user.businessName = businessName;
    req.user.brandName = brandName;
    req.user.gstNumber = gstNumber;

    if (req.body.defaultBufferSettings && typeof req.body.defaultBufferSettings === 'object') {
      const buf = req.body.defaultBufferSettings;
      const pkgCost = Number(buf.packagingCostPerOrder);
      const retBuf = Number(buf.returnBufferPct);
      const marginPct = Number(buf.targetMarginPct);

      if (Number.isFinite(pkgCost) && pkgCost >= 0) {
        req.user.defaultBufferSettings.packagingCostPerOrder = pkgCost;
      }
      if (Number.isFinite(retBuf) && retBuf >= 0 && retBuf <= 100) {
        req.user.defaultBufferSettings.returnBufferPct = retBuf;
      }
      if (Number.isFinite(marginPct) && marginPct >= 0 && marginPct <= 100) {
        req.user.defaultBufferSettings.targetMarginPct = marginPct;
      }
    }

    await req.user.save();
    return res.json({ user: req.user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/demo
 * Signs into a dedicated sandbox demo seller account, seeding sample data on first call.
 */
router.post('/demo', async (req, res, next) => {
  try {
    const demoEmail = 'demo@sellerdesk.in';
    let user = await User.findOne({ email: demoEmail });

    if (!user) {
      user = await User.create({
        name: 'Rahul Verma',
        email: demoEmail,
        password: `demo_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        businessName: 'Verma Apparel Co.',
        brandName: 'UrbanFit India',
        gstNumber: '24ABCDE1234F1Z5',
        defaultBufferSettings: {
          packagingCostPerOrder: 7.5,
          returnBufferPct: 12,
          targetMarginPct: 20,
        },
      });
    }

    const existingDemoHolds = await ReturnHold.countDocuments({ user: user._id });
    if (existingDemoHolds === 0) {
      await Promise.all([
        Product.deleteMany({ user: user._id }),
        PackagingItem.deleteMany({ user: user._id }),
        PackingRecipe.deleteMany({ user: user._id }),
        Order.deleteMany({ user: user._id }),
        Expense.deleteMany({ user: user._id }),
        Settlement.deleteMany({ user: user._id }),
        StockMovement.deleteMany({ user: user._id }),
        ReturnHold.deleteMany({ user: user._id }),
      ]);

      const trackPant = await Product.create({
        user: user._id,
        title: '4-Way Lycra Track Pant',
        brand: 'UrbanFit India',
        category: 'Track Pants',
        hsnCode: '6103',
        gstPct: 5,
        supplierName: 'Surat Apparel Mills',
        extraTagPackingCost: 7.5,
        variants: [
          { sku: 'UF-TP-BLK-M', color: 'Black', size: 'M', costPrice: 170, stock: 42, lowStockThreshold: 8 },
          { sku: 'UF-TP-BLK-L', color: 'Black', size: 'L', costPrice: 170, stock: 64, lowStockThreshold: 10 },
          { sku: 'UF-TP-NVY-XL', color: 'Navy', size: 'XL', costPrice: 170, stock: 58, lowStockThreshold: 10 },
          { sku: 'UF-TP-GRY-XXL', color: 'Grey', size: 'XXL', costPrice: 170, stock: 22, lowStockThreshold: 8 },
        ],
      });

      const [mBag, fBag, aBag, ppBag, hangTag, label4x6, thankCard, tapeRoll] =
        await PackagingItem.insertMany([
          {
            user: user._id,
            name: 'Meesho Courier Polybag (10x12)',
            category: 'Platform Polybag',
            platform: 'Meesho',
            unit: 'pcs',
            currentStock: 32,
            lowStockThreshold: 100,
            lastBundleCost: 480,
            lastBundleQty: 200,
            costPerUnit: 2.4,
          },
          {
            user: user._id,
            name: 'Flipkart Courier Polybag (10x12)',
            category: 'Platform Polybag',
            platform: 'Flipkart',
            unit: 'pcs',
            currentStock: 420,
            lowStockThreshold: 100,
            lastBundleCost: 520,
            lastBundleQty: 200,
            costPerUnit: 2.6,
          },
          {
            user: user._id,
            name: 'Amazon Easy Ship Polybag',
            category: 'Platform Polybag',
            platform: 'Amazon',
            unit: 'pcs',
            currentStock: 310,
            lowStockThreshold: 100,
            lastBundleCost: 600,
            lastBundleQty: 200,
            costPerUnit: 3.0,
          },
          {
            user: user._id,
            name: 'Inner Transparent PP Bag (10x14)',
            category: 'Garment Cover',
            platform: 'All',
            unit: 'pcs',
            currentStock: 650,
            lowStockThreshold: 150,
            lastBundleCost: 600,
            lastBundleQty: 500,
            costPerUnit: 1.2,
          },
          {
            user: user._id,
            name: 'Brand Hang Tag & Nylon Pin',
            category: 'Tags & Labels',
            platform: 'All',
            unit: 'pcs',
            currentStock: 540,
            lowStockThreshold: 200,
            lastBundleCost: 900,
            lastBundleQty: 500,
            costPerUnit: 1.8,
          },
          {
            user: user._id,
            name: 'Thermal 4x6 Shipping Label',
            category: 'Tape & Stickers',
            platform: 'All',
            unit: 'pcs',
            currentStock: 85,
            lowStockThreshold: 150,
            lastBundleCost: 450,
            lastBundleQty: 500,
            costPerUnit: 0.9,
          },
          {
            user: user._id,
            name: 'Thank-You Insert Card',
            category: 'Inserts & Cards',
            platform: 'All',
            unit: 'pcs',
            currentStock: 480,
            lowStockThreshold: 150,
            lastBundleCost: 550,
            lastBundleQty: 500,
            costPerUnit: 1.1,
          },
          {
            user: user._id,
            name: 'BOPP Packing Tape Roll (65m)',
            category: 'Tape & Stickers',
            platform: 'All',
            unit: 'rolls',
            currentStock: 12,
            lowStockThreshold: 5,
            lastBundleCost: 420,
            lastBundleQty: 12,
            costPerUnit: 35,
          },
        ]);

      const [meeshoRecipe, flipkartRecipe] = await PackingRecipe.insertMany([
        {
          user: user._id,
          platform: 'Meesho',
          name: 'Meesho Default Single Parcel',
          isDefaultForPlatform: true,
          items: [
            { packagingItem: mBag._id, quantityPerOrder: 1 },
            { packagingItem: ppBag._id, quantityPerOrder: 1 },
            { packagingItem: hangTag._id, quantityPerOrder: 1 },
            { packagingItem: label4x6._id, quantityPerOrder: 1 },
            { packagingItem: thankCard._id, quantityPerOrder: 1 },
          ],
        },
        {
          user: user._id,
          platform: 'Flipkart',
          name: 'Flipkart Standard Apparel Kit',
          isDefaultForPlatform: true,
          items: [
            { packagingItem: fBag._id, quantityPerOrder: 1 },
            { packagingItem: ppBag._id, quantityPerOrder: 1 },
            { packagingItem: hangTag._id, quantityPerOrder: 1 },
            { packagingItem: label4x6._id, quantityPerOrder: 1 },
            { packagingItem: thankCard._id, quantityPerOrder: 1 },
          ],
        },
        {
          user: user._id,
          platform: 'Amazon',
          name: 'Amazon Easy Ship Kit',
          isDefaultForPlatform: true,
          items: [
            { packagingItem: aBag._id, quantityPerOrder: 1 },
            { packagingItem: ppBag._id, quantityPerOrder: 1 },
            { packagingItem: hangTag._id, quantityPerOrder: 1 },
            { packagingItem: label4x6._id, quantityPerOrder: 1 },
            { packagingItem: thankCard._id, quantityPerOrder: 1 },
          ],
        },
      ]);

      const today = new Date();
      const d1 = new Date(today);
      d1.setDate(today.getDate() - 4);
      const d2 = new Date(today);
      d2.setDate(today.getDate() - 2);
      const d3 = new Date(today);
      d3.setDate(today.getDate() - 1);

      const vL = trackPant.variants[1];
      const vXL = trackPant.variants[2];

      const [settledOrder, unsettledOrder, returnOrder] = await Order.insertMany([
        {
          user: user._id,
          orderNumber: 'MEE-DEMO-01',
          platform: 'Meesho',
          orderDate: d1,
          items: [
            {
              product: trackPant._id,
              variantId: vL._id,
              sku: vL.sku,
              productTitle: trackPant.title,
              color: vL.color,
              size: vL.size,
              quantity: 10,
              unitCostAtSale: 170,
            },
          ],
          packingRecipe: meeshoRecipe._id,
          consumedPackaging: [
            { packagingItem: mBag._id, name: mBag.name, quantity: 10, unitCostAtSale: 2.4 },
            { packagingItem: ppBag._id, name: ppBag.name, quantity: 10, unitCostAtSale: 1.2 },
            { packagingItem: hangTag._id, name: hangTag.name, quantity: 10, unitCostAtSale: 1.8 },
            { packagingItem: label4x6._id, name: label4x6.name, quantity: 10, unitCostAtSale: 0.9 },
            { packagingItem: thankCard._id, name: thankCard.name, quantity: 10, unitCostAtSale: 1.1 },
          ],
          financials: {
            sellingPrice: 3190,
            expectedSettlement: 2980,
            actualSettlement: 2980,
            gstAmount: 142,
            productCostTotal: 1700,
            packagingCostTotal: 74,
            returnPenaltyFee: 0,
            netProfit: 1064,
          },
          status: 'Delivered',
          stockDeducted: true,
          settlementStatus: 'Settled',
        },
        {
          user: user._id,
          orderNumber: 'FLK-DEMO-02',
          platform: 'Flipkart',
          orderDate: d2,
          items: [
            {
              product: trackPant._id,
              variantId: vXL._id,
              sku: vXL.sku,
              productTitle: trackPant.title,
              color: vXL.color,
              size: vXL.size,
              quantity: 6,
              unitCostAtSale: 170,
            },
          ],
          packingRecipe: flipkartRecipe._id,
          consumedPackaging: [
            { packagingItem: fBag._id, name: fBag.name, quantity: 6, unitCostAtSale: 2.6 },
            { packagingItem: ppBag._id, name: ppBag.name, quantity: 6, unitCostAtSale: 1.2 },
            { packagingItem: hangTag._id, name: hangTag.name, quantity: 6, unitCostAtSale: 1.8 },
            { packagingItem: label4x6._id, name: label4x6.name, quantity: 6, unitCostAtSale: 0.9 },
            { packagingItem: thankCard._id, name: thankCard.name, quantity: 6, unitCostAtSale: 1.1 },
          ],
          financials: {
            sellingPrice: 1980,
            expectedSettlement: 1788,
            actualSettlement: 0,
            gstAmount: 90,
            productCostTotal: 1020,
            packagingCostTotal: 45.6,
            returnPenaltyFee: 0,
            netProfit: 632.4,
          },
          status: 'Delivered',
          stockDeducted: true,
          settlementStatus: 'Unsettled',
        },
        {
          user: user._id,
          orderNumber: 'RET-MEE-DEMO-03',
          platform: 'Meesho',
          orderDate: d3,
          items: [
            {
              product: trackPant._id,
              variantId: vL._id,
              sku: vL.sku,
              productTitle: trackPant.title,
              color: vL.color,
              size: vL.size,
              quantity: 2,
              unitCostAtSale: 170,
            },
          ],
          financials: {
            sellingPrice: 0,
            expectedSettlement: 0,
            actualSettlement: 0,
            gstAmount: 0,
            productCostTotal: 340,
            packagingCostTotal: 14.8,
            returnPenaltyFee: 145,
            netProfit: -159.8,
          },
          status: 'Customer Return',
          stockDeducted: true,
          returnRestocked: false,
          settlementStatus: 'Unsettled',
        },
      ]);

      await ReturnHold.insertMany([
        {
          user: user._id,
          product: trackPant._id,
          variantId: vL._id,
          order: returnOrder._id,
          orderNumber: returnOrder.orderNumber,
          platform: 'Meesho',
          returnType: 'Customer Return',
          returnDate: d3,
          productTitle: trackPant.title,
          sku: vL.sku,
          color: vL.color,
          size: vL.size,
          qty: 2,
          remainingQty: 2,
          unitCost: 170,
          status: 'Pending QC',
          notes: 'Dusty hem — needs inspection before restock',
        },
        {
          user: user._id,
          product: trackPant._id,
          variantId: vXL._id,
          orderNumber: 'RET-FLK-DEMO-04',
          platform: 'Flipkart',
          returnType: 'RTO',
          returnDate: today,
          productTitle: trackPant.title,
          sku: vXL.sku,
          color: vXL.color,
          size: vXL.size,
          qty: 1,
          remainingQty: 1,
          unitCost: 170,
          status: 'Needs Wash',
          notes: 'Outer pouch torn, light dust on cuff',
        },
      ]);

      await Expense.insertMany([
        {
          user: user._id,
          title: 'Surat Lycra Track Pant Lot (186 pcs)',
          category: 'Garment Purchase',
          platform: 'All',
          amount: 12495,
          gstInputCredit: 595,
          vendorName: 'Surat Apparel Mills',
          invoiceNumber: 'INV-882',
          paymentMode: 'Bank Transfer',
          expenseDate: d1,
        },
        {
          user: user._id,
          title: 'Meesho Polybags 10x12 (500 pcs)',
          category: 'Packaging Purchase',
          platform: 'Meesho',
          amount: 1200,
          gstInputCredit: 180,
          vendorName: 'PrimePack Solutions',
          invoiceNumber: 'PK-214',
          paymentMode: 'UPI',
          expenseDate: d2,
        },
        {
          user: user._id,
          title: 'Local Tempo Transport (Lot Pickup)',
          category: 'Shipping & Transport',
          platform: 'All',
          amount: 450,
          gstInputCredit: 0,
          vendorName: 'City Cargo',
          invoiceNumber: 'TR-44',
          paymentMode: 'Cash',
          expenseDate: d2,
        },
        {
          user: user._id,
          title: 'Stationery Label Prints & Tape Roll',
          category: 'Packaging Purchase',
          platform: 'All',
          amount: 180,
          gstInputCredit: 0,
          vendorName: 'Shree Stationery',
          invoiceNumber: 'ST-09',
          paymentMode: 'UPI',
          expenseDate: d3,
        },
      ]);

      await Settlement.create({
        user: user._id,
        platform: 'Meesho',
        settlementRef: 'UTR-HDFC263509184',
        settlementDate: d2,
        totalAmount: 2980,
        tdsDeducted: 32,
        adsOrPenaltyDeduction: 0,
        linkedOrders: [
          {
            order: settledOrder._id,
            orderNumber: settledOrder.orderNumber,
            settledAmount: 2980,
          },
        ],
        notes: 'Demo reconciled Meesho payout',
      });

      await StockMovement.insertMany([
        {
          user: user._id,
          productId: trackPant._id,
          activityDate: d1,
          itemType: 'ProductVariant',
          itemName: `${trackPant.title} (Lot Inward)`,
          skuOrCategory: 'Lot Inward',
          changeType: 'Manufacturer Inward',
          delta: 186,
          balanceAfter: 186,
          unitCost: 170,
          sizeBreakdown: 'M: +42, L: +64, XL: +58, XXL: +22',
          note: 'Surat Apparel Mills opening lot',
        },
        {
          user: user._id,
          productId: trackPant._id,
          activityDate: d2,
          itemType: 'ProductVariant',
          itemName: `${trackPant.title} (Black / L)`,
          skuOrCategory: vL.sku,
          changeType: 'Order Dispatch',
          delta: -10,
          balanceAfter: 54,
          unitCost: 170,
          sizeBreakdown: 'L: -10',
          note: `Order #${settledOrder.orderNumber} (Meesho)`,
        },
      ]);
      void tapeRoll;
      void unsettledOrder;
    }

    const token = signToken(user._id);
    return res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
