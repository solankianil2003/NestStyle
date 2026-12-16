const express = require('express');
const StockMovement = require('../models/StockMovement');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

/**
 * GET /api/stock-movements?limit=50&itemType=...
 */
router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const query = { user: req.user._id };

    if (req.query.itemType === 'ProductVariant' || req.query.itemType === 'PackagingItem') {
      query.itemType = req.query.itemType;
    }

    const movements = await StockMovement.find(query)
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.json({ movements });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
