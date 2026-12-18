const express = require('express');
const mongoose = require('mongoose');
const Settlement = require('../models/Settlement');
const Order = require('../models/Order');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

const PLAT_PREFIX = {
  Meesho: 'MEE',
  Flipkart: 'FLK',
  Amazon: 'AMZ',
  'Offline/Other': 'OFF',
};

function generatePayoutRef(platform, dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const ymd = safeDate.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${PLAT_PREFIX[platform] || 'PAY'}-PAY-${ymd}-${rand}`;
}

function computeNetProfitForOrder(order, settlementAmt, useActual) {
  const fin = order.financials || {};
  const gst = Number(fin.gstAmount) || 0;
  const prodCost = Number(fin.productCostTotal) || 0;
  const packCost = Number(fin.packagingCostTotal) || 0;
  const penalty = Number(fin.returnPenaltyFee) || 0;
  const baseAmt = Number(settlementAmt) || 0;

  if (order.status === 'RTO (Courier Return)' || order.status === 'Customer Return') {
    const totalQty = (order.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
    const damagedQty = Number(order.returnBreakdown?.damagedQty) || 0;
    const damagedCost =
      order.returnRestocked === false
        ? prodCost
        : totalQty > 0 && damagedQty > 0
          ? round2((prodCost * damagedQty) / totalQty)
          : 0;

    return useActual
      ? round2(baseAmt - gst - damagedCost - packCost - penalty)
      : round2(-(damagedCost + packCost + penalty));
  }

  if (order.status === 'Cancelled') {
    return 0;
  }

  return baseAmt > 0 ? round2(baseAmt - gst - prodCost - packCost) : 0;
}

/**
 * GET /api/settlements
 */
router.get('/', async (req, res, next) => {
  try {
    const [settlements, unsettledDelivered] = await Promise.all([
      Settlement.find({ user: req.user._id })
        .populate('linkedOrders.order', 'orderNumber platform status orderDate')
        .sort({ settlementDate: -1, createdAt: -1 }),
      Order.find({
        user: req.user._id,
        status: 'Delivered',
        settlementStatus: 'Unsettled',
      }).select('financials.expectedSettlement'),
    ]);

    let totalBankReceived = 0;
    let totalTdsDeducted = 0;
    let totalAdsOrPenalty = 0;

    for (const s of settlements) {
      totalBankReceived = round2(totalBankReceived + (Number(s.totalAmount) || 0));
      totalTdsDeducted = round2(totalTdsDeducted + (Number(s.tdsDeducted) || 0));
      totalAdsOrPenalty = round2(
        totalAdsOrPenalty + (Number(s.adsOrPenaltyDeduction) || 0)
      );
    }

    const pendingReceivable = round2(
      unsettledDelivered.reduce(
        (sum, ord) => sum + (Number(ord.financials?.expectedSettlement) || 0),
        0
      )
    );

    return res.json({
      settlements,
      summary: {
        totalBankReceived,
        pendingReceivable,
        unsettledDeliveredCount: unsettledDelivered.length,
        totalTdsDeducted,
        totalAdsOrPenalty,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/settlements/unsettled-orders?platform=Meesho
 */
router.get('/unsettled-orders', async (req, res, next) => {
  try {
    const query = {
      user: req.user._id,
      settlementStatus: 'Unsettled',
      status: { $ne: 'Cancelled' },
    };

    if (req.query.platform && req.query.platform !== 'All') {
      query.platform = req.query.platform;
    }

    const orders = await Order.find(query).sort({ orderDate: -1, createdAt: -1 });
    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/settlements
 */
router.post('/', async (req, res, next) => {
  try {
    const platform = req.body.platform;
    const settlementDate = req.body.settlementDate
      ? new Date(req.body.settlementDate)
      : new Date();
    const rawRef = String(req.body.settlementRef || '').trim();
    const settlementRef = rawRef || generatePayoutRef(platform, settlementDate);
    const totalAmount = Number(req.body.totalAmount);

    if (!['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'].includes(platform)) {
      return res.status(400).json({ error: 'Valid marketplace platform is required.' });
    }
    if (req.body.totalAmount === '' || req.body.totalAmount === undefined || !Number.isFinite(totalAmount)) {
      return res.status(400).json({ error: 'Valid bank credited amount is required.' });
    }

    const rawLinked = Array.isArray(req.body.linkedOrders) ? req.body.linkedOrders : [];
    const orderIds = rawLinked.map((r) => r.orderId).filter(Boolean);

    for (const id of orderIds) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ error: 'Invalid order reference in linkedOrders.' });
      }
    }

    const uniqueOrderIds = [...new Set(orderIds.map(String))];
    if (uniqueOrderIds.length !== orderIds.length) {
      return res.status(400).json({ error: 'Duplicate order IDs cannot be linked in one payout.' });
    }

    const orderDocs =
      uniqueOrderIds.length > 0
        ? await Order.find({ _id: { $in: uniqueOrderIds }, user: req.user._id })
        : [];

    if (orderDocs.length !== uniqueOrderIds.length) {
      return res.status(404).json({ error: 'One or more linked orders were not found.' });
    }

    const orderMap = new Map(orderDocs.map((o) => [String(o._id), o]));
    const linkedOrdersDocs = [];

    for (const row of rawLinked) {
      const ord = orderMap.get(String(row.orderId));
      if (ord.settlementStatus === 'Settled') {
        return res.status(400).json({
          error: `Order #${ord.orderNumber} is already settled in another payout.`,
        });
      }
      const settledAmt = Number(row.settledAmount);
      if (!Number.isFinite(settledAmt)) {
        return res.status(400).json({
          error: `Invalid settled amount for Order #${ord.orderNumber}.`,
        });
      }

      ord.settlementStatus = 'Settled';
      ord.financials.actualSettlement = round2(settledAmt);
      ord.financials.netProfit = computeNetProfitForOrder(ord, settledAmt, true);

      linkedOrdersDocs.push({
        order: ord._id,
        orderNumber: ord.orderNumber,
        settledAmount: round2(settledAmt),
      });
    }

    if (orderDocs.length > 0) {
      await Promise.all(orderDocs.map((o) => o.save()));
    }

    const settlement = await Settlement.create({
      user: req.user._id,
      platform,
      settlementRef,
      settlementDate,
      totalAmount: round2(totalAmount),
      tdsDeducted: Math.max(0, round2(req.body.tdsDeducted || 0)),
      adsOrPenaltyDeduction: Math.max(0, round2(req.body.adsOrPenaltyDeduction || 0)),
      linkedOrders: linkedOrdersDocs,
      notes: String(req.body.notes || '').trim(),
    });

    await settlement.populate('linkedOrders.order', 'orderNumber platform status orderDate');
    return res.status(201).json({ settlement });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/settlements/:id
 * Reverts linked Orders to Unsettled and deletes settlement.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid settlement ID.' });
    }

    const settlement = await Settlement.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!settlement) {
      return res.status(404).json({ error: 'Settlement record not found.' });
    }

    const linkedOrderIds = (settlement.linkedOrders || []).map((l) => l.order);
    if (linkedOrderIds.length > 0) {
      const orders = await Order.find({ _id: { $in: linkedOrderIds }, user: req.user._id });
      for (const ord of orders) {
        ord.settlementStatus = 'Unsettled';
        ord.financials.actualSettlement = 0;
        ord.financials.netProfit = computeNetProfitForOrder(
          ord,
          ord.financials.expectedSettlement,
          false
        );
      }
      await Promise.all(orders.map((o) => o.save()));
    }

    await Settlement.deleteOne({ _id: settlement._id });
    return res.json({ ok: true, id: String(settlement._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
