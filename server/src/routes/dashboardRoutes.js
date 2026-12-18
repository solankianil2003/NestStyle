const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const StockMovement = require('../models/StockMovement');
const ReturnHold = require('../models/ReturnHold');
const brand = require('../config/brand');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function getPeriodStartDate(period) {
  const daysMap = { '7d': 7, '30d': 30, '90d': 90 };
  const days = daysMap[period];
  if (!days) return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
}

function escapeCsv(val) {
  let s = String(val ?? '');
  const isNegativeNumber = /^-\d+(\.\d+)?$/.test(s);
  if (!isNegativeNumber && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDateIso(d) {
  if (!d) return '';
  return new Date(d).toISOString().slice(0, 10);
}

/**
 * GET /api/dashboard/overview?period=7d|30d|90d|all
 */
router.get('/overview', async (req, res, next) => {
  try {
    const period = ['7d', '30d', '90d', 'all'].includes(req.query.period)
      ? req.query.period
      : 'all';
    const startDate = getPeriodStartDate(period);

    const orderDateFilter = startDate ? { orderDate: { $gte: startDate } } : {};
    const expenseDateFilter = startDate ? { expenseDate: { $gte: startDate } } : {};
    const settlementDateFilter = startDate ? { settlementDate: { $gte: startDate } } : {};
    const restockedHoldFilter = startDate
      ? {
          user: req.user._id,
          status: 'Restocked',
          $or: [
            { resolvedAt: { $gte: startDate } },
            { resolvedAt: null, returnDate: { $gte: startDate } },
          ],
        }
      : { user: req.user._id, status: 'Restocked' };

    const [
      orders,
      unsettledDeliveredOrders,
      expenses,
      settlements,
      restockedHolds,
      products,
      packagingItems,
      recipesRaw,
      recentOrders,
      recentMovements,
      activeHolds,
      inTransitCount,
    ] = await Promise.all([
      Order.find({ user: req.user._id, ...orderDateFilter }).sort({ orderDate: 1 }),
      Order.find({
        user: req.user._id,
        status: 'Delivered',
        settlementStatus: 'Unsettled',
      }).select('financials.expectedSettlement'),
      Expense.find({ user: req.user._id, ...expenseDateFilter }),
      Settlement.find({ user: req.user._id, ...settlementDateFilter }),
      ReturnHold.find(restockedHoldFilter).select('platform qty unitCost resolvedAt returnDate'),
      Product.find({ user: req.user._id, isActive: { $ne: false } }).sort({ title: 1 }),
      PackagingItem.find({ user: req.user._id }).sort({ name: 1 }),
      PackingRecipe.find({ user: req.user._id }).populate('items.packagingItem'),
      Order.find({ user: req.user._id }).sort({ orderDate: -1, createdAt: -1 }).limit(6),
      StockMovement.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(5),
      ReturnHold.find({
        user: req.user._id,
        status: { $in: ['Pending QC', 'Needs Wash'] },
      }).select('status remainingQty qty'),
      Order.countDocuments({
        user: req.user._id,
        status: { $in: ['Pending', 'Packed/Dispatched'] },
      }),
    ]);

    // 1. Cash-Accurate Order Aggregates, Platform Breakdown & Activity Trend
    const platforms = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
    const platformMap = new Map(
      platforms.map((p) => [
        p,
        {
          platform: p,
          dispatchedUnits: 0,
          deliveredUnits: 0,
          returnUnits: 0,
          totalOrders: 0,
          deliveredCount: 0,
          returnCount: 0,
          returnRatePct: 0,
          dispatchedGarmentCost: 0,
          restockedReturnCost: 0,
          garmentCostUsed: 0,
          totalPackagingCost: 0,
          extraExpenses: 0,
          bankReceived: 0,
          totalSettlement: 0,
          realProfit: 0,
          netProfit: 0,
        },
      ])
    );

    const trendMap = new Map();
    const ensureDayEntry = (dayKey) => {
      if (!trendMap.has(dayKey)) {
        trendMap.set(dayKey, {
          date: dayKey,
          ordersCount: 0,
          dispatchedUnits: 0,
          bankReceived: 0,
          stockOutCost: 0,
          revenue: 0,
          netProfit: 0,
        });
      }
      return trendMap.get(dayKey);
    };

    let dispatchedGarmentCost = 0;
    let packagingUsedCost = 0;
    let totalDispatchedUnits = 0;
    let totalDeliveredUnits = 0;
    let totalReturnedUnits = 0;
    let totalRevenue = 0;
    let totalGstCollected = 0;

    for (const o of orders) {
      if (o.status === 'Cancelled') continue;

      const fin = o.financials || {};
      const prodCost = Number(fin.productCostTotal) || 0;
      const packCost = Number(fin.packagingCostTotal) || 0;
      const sellingPrice = Number(fin.sellingPrice) || 0;
      const gstAmt = Number(fin.gstAmount) || 0;
      const itemQty = (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
      const isReturn =
        o.status === 'RTO (Courier Return)' || o.status === 'Customer Return';
      const isDispatchOutflow = o.entryMode !== 'daily-return' && o.status !== 'Pending';
      const countsAsActiveSale = !isReturn && o.entryMode !== 'daily-return';

      if (countsAsActiveSale) {
        totalRevenue = round2(totalRevenue + sellingPrice);
        totalGstCollected = round2(totalGstCollected + gstAmt);
      }

      if (isDispatchOutflow) {
        dispatchedGarmentCost = round2(dispatchedGarmentCost + prodCost);
        packagingUsedCost = round2(packagingUsedCost + packCost);
        totalDispatchedUnits += itemQty;
      }
      if (o.status === 'Delivered') {
        totalDeliveredUnits += itemQty;
      }
      if (isReturn) {
        totalReturnedUnits += itemQty;
      }

      const pBucket = platformMap.get(o.platform);
      if (pBucket) {
        if (isDispatchOutflow) {
          pBucket.dispatchedUnits += itemQty;
          pBucket.totalOrders += itemQty;
          pBucket.dispatchedGarmentCost = round2(pBucket.dispatchedGarmentCost + prodCost);
          pBucket.totalPackagingCost = round2(pBucket.totalPackagingCost + packCost);
        }
        if (o.status === 'Delivered') {
          pBucket.deliveredUnits += itemQty;
          pBucket.deliveredCount += itemQty;
        }
        if (isReturn) {
          pBucket.returnUnits += itemQty;
          pBucket.returnCount += itemQty;
        }
      }

      const dayKey = formatDateIso(o.orderDate) || formatDateIso(o.createdAt);
      const dayEntry = ensureDayEntry(dayKey);
      if (isDispatchOutflow) {
        dayEntry.ordersCount += 1;
        dayEntry.dispatchedUnits += itemQty;
        dayEntry.stockOutCost = round2(dayEntry.stockOutCost + prodCost + packCost);
      }
      if (countsAsActiveSale) {
        dayEntry.revenue = round2(dayEntry.revenue + sellingPrice);
      }
    }

    // Restocked return cost (only Restocked ReturnHold entries offset dispatched garment cost)
    let restockedReturnCost = 0;
    for (const h of restockedHolds) {
      const val = round2((Number(h.qty) || 0) * (Number(h.unitCost) || 0));
      restockedReturnCost = round2(restockedReturnCost + val);
      const pBucket = platformMap.get(h.platform);
      if (pBucket) {
        pBucket.restockedReturnCost = round2(pBucket.restockedReturnCost + val);
      }
    }
    const netGarmentCostUsed = Math.max(0, round2(dispatchedGarmentCost - restockedReturnCost));

    // 2. Expenses & Lump-Sum Bank Settlements (without COGS or TDS/Ads double-counting)
    let extraExpenses = 0;
    let totalStockPurchases = 0;
    let totalGstItc = 0;

    for (const exp of expenses) {
      const amt = Number(exp.amount) || 0;
      totalGstItc = round2(totalGstItc + (Number(exp.gstInputCredit) || 0));
      if (exp.category === 'Garment Purchase' || exp.category === 'Packaging Purchase') {
        totalStockPurchases = round2(totalStockPurchases + amt);
      } else {
        extraExpenses = round2(extraExpenses + amt);
        const pBucket = platformMap.get(exp.platform);
        if (pBucket) {
          pBucket.extraExpenses = round2(pBucket.extraExpenses + amt);
        }
      }
    }

    let totalBankReceived = 0;
    let totalTdsDeducted = 0;
    let settlementDeductions = 0;

    for (const s of settlements) {
      const bankAmt = Number(s.totalAmount) || 0;
      totalBankReceived = round2(totalBankReceived + bankAmt);
      totalTdsDeducted = round2(totalTdsDeducted + (Number(s.tdsDeducted) || 0));
      settlementDeductions = round2(
        settlementDeductions + (Number(s.adsOrPenaltyDeduction) || 0)
      );

      const pBucket = platformMap.get(s.platform);
      if (pBucket) {
        pBucket.bankReceived = round2(pBucket.bankReceived + bankAmt);
        pBucket.totalSettlement = pBucket.bankReceived;
      }

      const dayKey = formatDateIso(s.settlementDate) || formatDateIso(s.createdAt);
      const dayEntry = ensureDayEntry(dayKey);
      dayEntry.bankReceived = round2(dayEntry.bankReceived + bankAmt);
    }

    const platformPerformance = Array.from(platformMap.values()).map((row) => {
      const garmentUsed = Math.max(
        0,
        round2(row.dispatchedGarmentCost - row.restockedReturnCost)
      );
      const platProfit = round2(
        row.bankReceived - garmentUsed - row.totalPackagingCost - row.extraExpenses
      );
      return {
        ...row,
        garmentCostUsed: garmentUsed,
        realProfit: platProfit,
        netProfit: platProfit,
        returnRatePct:
          row.dispatchedUnits > 0
            ? round2((row.returnUnits / row.dispatchedUnits) * 100)
            : row.returnUnits > 0
              ? 100
              : 0,
      };
    });

    const trendSeries = Array.from(trendMap.values())
      .map((pt) => ({
        ...pt,
        netProfit: round2(pt.bankReceived - pt.stockOutCost),
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    const hasBankPayouts = totalBankReceived > 0;
    const operatingOverheads = extraExpenses;
    const trueNetProfit = round2(
      totalBankReceived - netGarmentCostUsed - packagingUsedCost - extraExpenses
    );
    const cashflowNet = round2(totalBankReceived - (totalStockPurchases + extraExpenses));
    const grossOrderProfit = round2(totalBankReceived - netGarmentCostUsed - packagingUsedCost);

    const pendingReceivable = round2(
      unsettledDeliveredOrders.reduce(
        (sum, ord) => sum + (Number(ord.financials?.expectedSettlement) || 0),
        0
      )
    );

    // 3. Live Inventory Valuation & Low Stock Alerts
    let garmentStockUnits = 0;
    let garmentStockValue = 0;
    const lowStockProducts = [];

    for (const prod of products) {
      for (const v of prod.variants || []) {
        const qty = Number(v.stock) || 0;
        const cost = Number(v.costPrice) || 0;
        const threshold = Number(v.lowStockThreshold ?? 5);
        garmentStockUnits += qty;
        garmentStockValue = round2(garmentStockValue + qty * cost);
        if (qty <= threshold) {
          lowStockProducts.push({
            productId: prod._id,
            productTitle: prod.title,
            variantId: v._id,
            sku: v.sku,
            color: v.color,
            size: v.size,
            stock: qty,
            lowStockThreshold: threshold,
          });
        }
      }
    }

    let packagingStockValue = 0;
    const lowStockPackaging = [];

    for (const pkg of packagingItems) {
      const qty = Number(pkg.currentStock) || 0;
      const cpu = Number(pkg.costPerUnit) || 0;
      const threshold = Number(pkg.lowStockThreshold ?? 50);
      packagingStockValue = round2(packagingStockValue + qty * cpu);
      if (qty <= threshold) {
        lowStockPackaging.push({
          id: pkg._id,
          name: pkg.name,
          category: pkg.category,
          platform: pkg.platform,
          currentStock: qty,
          unit: pkg.unit,
          lowStockThreshold: threshold,
        });
      }
    }

    // 4. Packing Recipes & Calculator Defaults
    const recipes = recipesRaw.map((doc) => {
      const obj = doc.toObject();
      const validItems = (obj.items || []).filter((it) => it.packagingItem);
      const totalPackagingCostPerOrder = round2(
        validItems.reduce(
          (sum, it) =>
            sum + (Number(it.packagingItem.costPerUnit) || 0) * (Number(it.quantityPerOrder) || 0),
          0
        )
      );
      return {
        _id: obj._id,
        platform: obj.platform,
        name: obj.name,
        isDefaultForPlatform: obj.isDefaultForPlatform,
        totalPackagingCostPerOrder,
      };
    });

    const defaultBufPackCost = Number(
      req.user.defaultBufferSettings?.packagingCostPerOrder ?? 7.5
    );
    const stockedPolybags = packagingItems.filter(
      (pkg) => pkg.category === 'Platform Polybag' && (Number(pkg.currentStock) || 0) > 0
    );
    const pickBestPolybag = (list) =>
      list.reduce(
        (best, item) =>
          !best || (Number(item.currentStock) || 0) > (Number(best.currentStock) || 0)
            ? item
            : best,
        null
      );
    const platformPackagingCost = {};
    for (const plat of platforms) {
      const platRecipes = recipes.filter((r) => r.platform === plat);
      const chosenRecipe = platRecipes.find((r) => r.isDefaultForPlatform) || platRecipes[0];
      if (chosenRecipe) {
        platformPackagingCost[plat] = chosenRecipe.totalPackagingCostPerOrder;
      } else {
        const platPolybag =
          pickBestPolybag(stockedPolybags.filter((p) => p.platform === plat)) ||
          pickBestPolybag(stockedPolybags.filter((p) => p.platform === 'All')) ||
          pickBestPolybag(stockedPolybags);
        platformPackagingCost[plat] = platPolybag
          ? round2(Number(platPolybag.costPerUnit) || 0)
          : defaultBufPackCost;
      }
    }

    let pendingQcQty = 0;
    let washHoldQty = 0;
    for (const h of activeHolds || []) {
      const rem = Number(h.remainingQty ?? h.qty) || 0;
      if (h.status === 'Pending QC') pendingQcQty += rem;
      else if (h.status === 'Needs Wash') washHoldQty += rem;
    }
    const returnQcHoldQty = pendingQcQty + washHoldQty;

    return res.json({
      period,
      metrics: {
        grossOrderProfit,
        operatingOverheads,
        extraExpenses,
        trueNetProfit,
        cashflowNet,
        hasBankPayouts,
        bankReceived: totalBankReceived,
        dispatchedGarmentCost,
        restockedReturnCost,
        netGarmentCostUsed,
        packagingUsedCost,
        totalDispatchedUnits,
        totalDeliveredUnits,
        totalReturnedUnits,
        totalRevenue,
        totalBankReceived,
        pendingReceivable,
        unsettledDeliveredCount: unsettledDeliveredOrders.length,
        totalStockPurchases,
        totalGstCollected,
        totalGstItc,
        totalTdsDeducted,
        settlementDeductions,
        garmentStockUnits,
        garmentStockValue,
        packagingStockValue,
        totalInventoryValue: round2(garmentStockValue + packagingStockValue),
        returnQcHoldQty,
        pendingQcQty,
        washHoldQty,
        inTransitCount: Number(inTransitCount) || 0,
      },
      platformPerformance,
      trendSeries,
      alerts: {
        lowStockProducts,
        lowStockPackaging,
        unsettledDeliveredCount: unsettledDeliveredOrders.length,
        pendingReceivable,
        returnQcHoldQty,
      },
      recentOrders,
      recentMovements,
      calculatorDefaults: {
        defaultBufferSettings: req.user.defaultBufferSettings || {
          packagingCostPerOrder: 7.5,
          returnBufferPct: 12,
          targetMarginPct: 20,
        },
        recipes,
        platformPackagingCost,
        products: products.map((p) => ({
          _id: p._id,
          title: p.title,
          gstPct: p.gstPct,
          extraTagPackingCost: Number(p.extraTagPackingCost) || 0,
          variants: (p.variants || []).map((v) => ({
            _id: v._id,
            sku: v.sku,
            color: v.color,
            size: v.size,
            costPrice: v.costPrice,
          })),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/dashboard/export/:type
 * Supported types: orders, inventory, packaging, expenses, settlements
 */
router.get('/export/:type', async (req, res, next) => {
  try {
    const type = String(req.params.type || '').toLowerCase();
    const allowed = ['orders', 'inventory', 'packaging', 'expenses', 'settlements'];
    if (!allowed.includes(type)) {
      return res.status(400).json({ error: `Invalid export type "${type}".` });
    }

    let headers = [];
    let rows = [];

    if (type === 'orders') {
      const orders = await Order.find({ user: req.user._id }).sort({ orderDate: -1 });
      headers = [
        'Batch / Order ID',
        'Platform',
        'Date',
        'Entry Type',
        'Status',
        'SKUs & Sizes',
        'Total Qty (pcs)',
        'Garment Cost (INR)',
        'Packaging Cost (INR)',
        'Total Stock+Pack Cost (INR)',
        'Linked Payout Status',
        'Linked Payout Amount (INR)',
        'Notes',
      ];
      rows = orders.map((o) => {
        const fin = o.financials || {};
        const skuSummary = (o.items || [])
          .map((i) => `${i.sku} (${i.color}/${i.size} x${i.quantity})`)
          .join(' | ');
        const totalQty = (o.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
        const garmentCost = Number(fin.productCostTotal) || 0;
        const packCost = Number(fin.packagingCostTotal) || 0;
        return [
          o.orderNumber,
          o.platform,
          formatDateIso(o.orderDate),
          o.entryMode || 'single',
          o.status,
          skuSummary,
          totalQty,
          garmentCost,
          packCost,
          round2(garmentCost + packCost),
          o.settlementStatus,
          fin.actualSettlement || 0,
          o.notes || '',
        ];
      });
    } else if (type === 'inventory') {
      const products = await Product.find({ user: req.user._id }).sort({ title: 1 });
      headers = [
        'Product Title',
        'Brand',
        'Category',
        'HSN',
        'GST %',
        'Supplier',
        'SKU',
        'Color',
        'Size',
        'Cost Price',
        'Extra Tag/Pack Cost',
        'Stock',
        'Low Stock Alert',
        'Stock Value',
      ];
      for (const p of products) {
        for (const v of p.variants || []) {
          rows.push([
            p.title,
            p.brand,
            p.category,
            p.hsnCode,
            p.gstPct,
            p.supplierName || '',
            v.sku,
            v.color,
            v.size,
            v.costPrice,
            Number(p.extraTagPackingCost) || 0,
            v.stock,
            v.lowStockThreshold,
            round2((Number(v.stock) || 0) * (Number(v.costPrice) || 0)),
          ]);
        }
      }
    } else if (type === 'packaging') {
      const items = await PackagingItem.find({ user: req.user._id }).sort({ category: 1, name: 1 });
      headers = [
        'Item Name',
        'Category',
        'Platform',
        'Unit',
        'Current Stock',
        'Low Stock Threshold',
        'Last Bundle Qty',
        'Last Bundle Cost',
        'Cost Per Unit',
        'Stock Value',
        'Notes',
      ];
      rows = items.map((it) => [
        it.name,
        it.category,
        it.platform,
        it.unit,
        it.currentStock,
        it.lowStockThreshold,
        it.lastBundleQty,
        it.lastBundleCost,
        it.costPerUnit,
        round2((Number(it.currentStock) || 0) * (Number(it.costPerUnit) || 0)),
        it.notes || '',
      ]);
    } else if (type === 'expenses') {
      const expenses = await Expense.find({ user: req.user._id }).sort({ expenseDate: -1 });
      headers = [
        'Date',
        'Title',
        'Category',
        'Platform',
        'Amount',
        'GST ITC',
        'Vendor',
        'Invoice No',
        'Payment Mode',
        'Notes',
      ];
      rows = expenses.map((e) => [
        formatDateIso(e.expenseDate),
        e.title,
        e.category,
        e.platform,
        e.amount,
        e.gstInputCredit,
        e.vendorName || '',
        e.invoiceNumber || '',
        e.paymentMode,
        e.notes || '',
      ]);
    } else if (type === 'settlements') {
      const settlements = await Settlement.find({ user: req.user._id }).sort({
        settlementDate: -1,
      });
      headers = [
        'Date',
        'Platform',
        'Bank UTR / Ref',
        'Bank Credited Amount',
        'TDS Deducted',
        'Ads / Penalty Deduction',
        'Linked Orders Count',
        'Linked Order IDs',
        'Notes',
      ];
      rows = settlements.map((s) => [
        formatDateIso(s.settlementDate),
        s.platform,
        s.settlementRef,
        s.totalAmount,
        s.tdsDeducted,
        s.adsOrPenaltyDeduction,
        (s.linkedOrders || []).length,
        (s.linkedOrders || []).map((l) => l.orderNumber).join(' | '),
        s.notes || '',
      ]);
    }

    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) => r.map(escapeCsv).join(',')),
    ];
    const csv = csvLines.join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${brand.csvPrefix}-${type}.csv"`);
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
