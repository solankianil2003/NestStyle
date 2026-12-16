const express = require('express');
const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GET /api/expenses
 */
router.get('/', async (req, res, next) => {
  try {
    const query = { user: req.user._id };

    if (req.query.category && req.query.category !== 'All') {
      query.category = req.query.category;
    }
    if (req.query.platform && req.query.platform !== 'All') {
      query.platform = req.query.platform;
    }
    if (req.query.from || req.query.to) {
      query.expenseDate = {};
      if (req.query.from) query.expenseDate.$gte = new Date(req.query.from);
      if (req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        query.expenseDate.$lte = end;
      }
    }
    if (req.query.search && String(req.query.search).trim()) {
      const rx = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      query.$or = [{ title: rx }, { vendorName: rx }, { invoiceNumber: rx }];
    }

    const expenses = await Expense.find(query).sort({ expenseDate: -1, createdAt: -1 });

    const summary = expenses.reduce(
      (acc, exp) => {
        const amt = Number(exp.amount) || 0;
        const itc = Number(exp.gstInputCredit) || 0;

        acc.totalExpenses = round2(acc.totalExpenses + amt);
        acc.totalGstItc = round2(acc.totalGstItc + itc);
        acc.categoryBreakdown[exp.category] = round2(
          (acc.categoryBreakdown[exp.category] || 0) + amt
        );

        if (exp.category === 'Garment Purchase') {
          acc.garmentSpend = round2(acc.garmentSpend + amt);
        } else if (exp.category === 'Packaging Purchase') {
          acc.packagingSpend = round2(acc.packagingSpend + amt);
        } else {
          acc.adsAndOpsSpend = round2(acc.adsAndOpsSpend + amt);
        }
        return acc;
      },
      {
        totalExpenses: 0,
        garmentSpend: 0,
        packagingSpend: 0,
        adsAndOpsSpend: 0,
        totalGstItc: 0,
        categoryBreakdown: {},
      }
    );

    return res.json({ expenses, summary });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/expenses
 */
router.post('/', async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    const amount = Number(req.body.amount);

    if (!title) {
      return res.status(400).json({ error: 'Expense / bill title is required.' });
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'Valid non-negative amount is required.' });
    }

    const expense = await Expense.create({
      user: req.user._id,
      title,
      category: req.body.category || 'Other',
      platform: req.body.platform || 'All',
      amount: round2(amount),
      gstInputCredit: Math.max(0, round2(req.body.gstInputCredit || 0)),
      vendorName: String(req.body.vendorName || '').trim(),
      invoiceNumber: String(req.body.invoiceNumber || '').trim(),
      paymentMode: req.body.paymentMode || 'UPI',
      expenseDate: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
      notes: String(req.body.notes || '').trim(),
    });

    return res.status(201).json({ expense });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/expenses/:id
 */
router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid expense ID.' });
    }

    const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id });
    if (!expense) {
      return res.status(404).json({ error: 'Expense not found.' });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Title cannot be empty.' });
      expense.title = title;
    }
    if (req.body.category !== undefined) expense.category = req.body.category;
    if (req.body.platform !== undefined) expense.platform = req.body.platform;
    if (req.body.amount !== undefined) {
      const amt = Number(req.body.amount);
      if (!Number.isFinite(amt) || amt < 0) {
        return res.status(400).json({ error: 'Amount must be non-negative.' });
      }
      expense.amount = round2(amt);
    }
    if (req.body.gstInputCredit !== undefined) {
      expense.gstInputCredit = Math.max(0, round2(req.body.gstInputCredit || 0));
    }
    if (req.body.vendorName !== undefined) {
      expense.vendorName = String(req.body.vendorName || '').trim();
    }
    if (req.body.invoiceNumber !== undefined) {
      expense.invoiceNumber = String(req.body.invoiceNumber || '').trim();
    }
    if (req.body.paymentMode !== undefined) expense.paymentMode = req.body.paymentMode;
    if (req.body.expenseDate !== undefined) {
      expense.expenseDate = new Date(req.body.expenseDate);
    }
    if (req.body.notes !== undefined) expense.notes = String(req.body.notes || '').trim();

    await expense.save();
    return res.json({ expense });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/expenses/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid expense ID.' });
    }
    const deleted = await Expense.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Expense not found.' });
    }
    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
