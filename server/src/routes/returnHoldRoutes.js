const express = require('express');
const mongoose = require('mongoose');
const ReturnHold = require('../models/ReturnHold');
const Product = require('../models/Product');
const Order = require('../models/Order');
const StockMovement = require('../models/StockMovement');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

router.get('/', async (req, res, next) => {
  try {
    const query = { user: req.user._id };
    const statusParam = String(req.query.status || '').trim();
    if (statusParam === 'ACTIVE') {
      query.status = { $in: ['Pending QC', 'Needs Wash'] };
    } else if (
      ['Pending QC', 'Needs Wash', 'Restocked', 'Damaged'].includes(statusParam)
    ) {
      query.status = statusParam;
    }

    const [itemsRaw, allUserHolds, userProducts] = await Promise.all([
      ReturnHold.find(query).sort({ returnDate: -1, createdAt: -1 }),
      ReturnHold.find({ user: req.user._id }).select('status qty remainingQty'),
      Product.find({ user: req.user._id }).select('_id imageUrl'),
    ]);

    const productImageMap = new Map(
      userProducts.map((p) => [String(p._id), p.imageUrl || ''])
    );

    const items = itemsRaw.map((doc) => {
      const obj = doc.toObject ? doc.toObject() : { ...doc };
      return {
        ...obj,
        productImageUrl: productImageMap.get(String(obj.product)) || '',
      };
    });

    const summary = allUserHolds.reduce(
      (acc, h) => {
        const rem = Number(h.remainingQty ?? h.qty) || 0;
        const total = Number(h.qty) || 0;
        if (h.status === 'Pending QC') {
          acc.pendingQcQty += rem;
          acc.activeHoldQty += rem;
        } else if (h.status === 'Needs Wash') {
          acc.washHoldQty += rem;
          acc.activeHoldQty += rem;
        } else if (h.status === 'Restocked') {
          acc.restockedQty += total;
        } else if (h.status === 'Damaged') {
          acc.damagedQty += total;
        }
        return acc;
      },
      {
        pendingQcQty: 0,
        washHoldQty: 0,
        activeHoldQty: 0,
        restockedQty: 0,
        damagedQty: 0,
      }
    );

    return res.json({ items, summary });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/resolve', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid return hold ID.' });
    }

    const hold = await ReturnHold.findOne({ _id: req.params.id, user: req.user._id });
    if (!hold) {
      return res.status(404).json({ error: 'Return hold item not found.' });
    }

    if (!['Pending QC', 'Needs Wash'].includes(hold.status) || hold.remainingQty <= 0) {
      return res.status(400).json({ error: `Return hold is already resolved (${hold.status}).` });
    }

    const action = String(req.body.action || '').trim().toUpperCase();
    if (!['ADD_TO_STOCK', 'MOVE_TO_WASH', 'WASHED_ADD_TO_STOCK', 'MARK_DAMAGED'].includes(action)) {
      return res.status(400).json({
        error:
          'Invalid action. Expected ADD_TO_STOCK, MOVE_TO_WASH, WASHED_ADD_TO_STOCK, or MARK_DAMAGED.',
      });
    }

    const resolveQty =
      req.body.qty !== undefined && req.body.qty !== ''
        ? Number(req.body.qty)
        : Number(hold.remainingQty);

    if (!Number.isFinite(resolveQty) || resolveQty < 1 || resolveQty > hold.remainingQty) {
      return res.status(400).json({
        error: `Quantity must be between 1 and ${hold.remainingQty}.`,
      });
    }

    let resolvedHold = hold;

    if (action === 'ADD_TO_STOCK' || action === 'WASHED_ADD_TO_STOCK') {
      const product = await Product.findOne({ _id: hold.product, user: req.user._id });
      if (!product) {
        return res.status(404).json({ error: 'Associated product was not found.' });
      }
      const variant = product.variants.id(hold.variantId);
      if (!variant) {
        return res.status(404).json({ error: 'Associated product color/size variant was not found.' });
      }

      variant.stock = round2((Number(variant.stock) || 0) + resolveQty);
      await product.save();

      await StockMovement.create({
        user: req.user._id,
        productId: product._id,
        activityDate: new Date(),
        itemType: 'ProductVariant',
        itemName: `${product.title} (${variant.color} / ${variant.size})`,
        skuOrCategory: variant.sku,
        color: variant.color || hold.color || '',
        changeType: 'Return Restock',
        delta: resolveQty,
        balanceAfter: variant.stock,
        unitCost: Number(variant.costPrice) || hold.unitCost || 0,
        sizeBreakdown: `${variant.size}: +${resolveQty}`,
        note: `${action === 'WASHED_ADD_TO_STOCK' ? 'Washed & Restocked' : 'QC Approved Restock'} (${hold.platform} ${hold.returnType})`,
      });

      if (resolveQty === hold.remainingQty) {
        hold.remainingQty = 0;
        hold.status = 'Restocked';
        hold.resolvedAt = new Date();
        await hold.save();
      } else {
        hold.qty = Math.max(0, hold.qty - resolveQty);
        hold.remainingQty = Math.max(0, hold.remainingQty - resolveQty);
        await hold.save();
        resolvedHold = await ReturnHold.create({
          user: hold.user,
          product: hold.product,
          variantId: hold.variantId,
          order: hold.order,
          orderNumber: hold.orderNumber,
          platform: hold.platform,
          returnType: hold.returnType,
          returnDate: hold.returnDate,
          sku: hold.sku,
          productTitle: hold.productTitle,
          color: hold.color,
          size: hold.size,
          qty: resolveQty,
          remainingQty: 0,
          unitCost: hold.unitCost,
          sunkPackagingCost: 0,
          returnPenaltyFee: 0,
          status: 'Restocked',
          resolvedAt: new Date(),
          notes: hold.notes,
        });
      }

      if (hold.order) {
        const linkedOrder = await Order.findOne({ _id: hold.order, user: req.user._id });
        if (linkedOrder) {
          linkedOrder.returnRestocked = true;
          if (!linkedOrder.returnBreakdown) {
            linkedOrder.returnBreakdown = { totalReturnedQty: 0, goodQty: 0, damagedQty: 0 };
          }
          linkedOrder.returnBreakdown.goodQty =
            (Number(linkedOrder.returnBreakdown.goodQty) || 0) + resolveQty;
          await linkedOrder.save();
        }
      }
    } else if (action === 'MOVE_TO_WASH') {
      if (resolveQty === hold.remainingQty) {
        hold.status = 'Needs Wash';
        await hold.save();
      } else {
        hold.qty = Math.max(0, hold.qty - resolveQty);
        hold.remainingQty = Math.max(0, hold.remainingQty - resolveQty);
        await hold.save();
        resolvedHold = await ReturnHold.create({
          user: hold.user,
          product: hold.product,
          variantId: hold.variantId,
          order: hold.order,
          orderNumber: hold.orderNumber,
          platform: hold.platform,
          returnType: hold.returnType,
          returnDate: hold.returnDate,
          sku: hold.sku,
          productTitle: hold.productTitle,
          color: hold.color,
          size: hold.size,
          qty: resolveQty,
          remainingQty: resolveQty,
          unitCost: hold.unitCost,
          sunkPackagingCost: 0,
          returnPenaltyFee: 0,
          status: 'Needs Wash',
          notes: hold.notes,
        });
      }
    } else if (action === 'MARK_DAMAGED') {
      const damagedGarmentLoss = round2(resolveQty * (Number(hold.unitCost) || 0));

      if (resolveQty === hold.remainingQty) {
        hold.remainingQty = 0;
        hold.status = 'Damaged';
        hold.resolvedAt = new Date();
        await hold.save();
      } else {
        hold.qty = Math.max(0, hold.qty - resolveQty);
        hold.remainingQty = Math.max(0, hold.remainingQty - resolveQty);
        await hold.save();
        resolvedHold = await ReturnHold.create({
          user: hold.user,
          product: hold.product,
          variantId: hold.variantId,
          order: hold.order,
          orderNumber: hold.orderNumber,
          platform: hold.platform,
          returnType: hold.returnType,
          returnDate: hold.returnDate,
          sku: hold.sku,
          productTitle: hold.productTitle,
          color: hold.color,
          size: hold.size,
          qty: resolveQty,
          remainingQty: 0,
          unitCost: hold.unitCost,
          sunkPackagingCost: 0,
          returnPenaltyFee: 0,
          status: 'Damaged',
          resolvedAt: new Date(),
          notes: hold.notes,
        });
      }

      if (hold.order) {
        const linkedOrder = await Order.findOne({ _id: hold.order, user: req.user._id });
        if (linkedOrder) {
          linkedOrder.financials.netProfit = round2(
            (Number(linkedOrder.financials?.netProfit) || 0) - damagedGarmentLoss
          );
          if (!linkedOrder.returnBreakdown) {
            linkedOrder.returnBreakdown = { totalReturnedQty: 0, goodQty: 0, damagedQty: 0 };
          }
          linkedOrder.returnBreakdown.damagedQty =
            (Number(linkedOrder.returnBreakdown.damagedQty) || 0) + resolveQty;
          await linkedOrder.save();
        }
      }
    }

    return res.json({ item: resolvedHold, hold });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
