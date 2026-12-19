const express = require('express');
const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const Product = require('../models/Product');
const SupplierPayment = require('../models/SupplierPayment');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function normalizeKey(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

router.get('/', async (req, res, next) => {
  try {
    const [purchaseExpenses, products, khataDocs] = await Promise.all([
      Expense.find({
        user: req.user._id,
        category: { $in: ['Garment Purchase', 'Packaging Purchase'] },
      }).sort({ expenseDate: -1, createdAt: -1 }),
      Product.find({ user: req.user._id }).select('supplierName title purchaseDate'),
      SupplierPayment.find({ user: req.user._id }).sort({ paymentDate: -1, createdAt: -1 }),
    ]);

    const supplierMap = new Map();

    const ensureSupplier = (rawName) => {
      const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ');
      if (!cleanName) return null;
      const key = normalizeKey(cleanName);
      if (!supplierMap.has(key)) {
        supplierMap.set(key, {
          supplierKey: key,
          supplierName: cleanName,
          totalPurchases: 0,
          totalPaid: 0,
          balanceDue: 0,
          billCount: 0,
          paymentCount: 0,
          lastActivityDate: null,
          ledger: [],
        });
      }
      return supplierMap.get(key);
    };

    const touchDate = (bucket, d) => {
      if (!d) return;
      const ts = new Date(d).getTime();
      if (!Number.isFinite(ts)) return;
      if (!bucket.lastActivityDate || ts > new Date(bucket.lastActivityDate).getTime()) {
        bucket.lastActivityDate = new Date(ts).toISOString();
      }
    };

    for (const p of products) {
      if (p.supplierName && String(p.supplierName).trim()) {
        ensureSupplier(p.supplierName);
      }
    }

    for (const exp of purchaseExpenses) {
      const vendor = String(exp.vendorName || '').trim();
      if (!vendor) continue;
      const bucket = ensureSupplier(vendor);
      if (!bucket) continue;

      const amt = Math.max(0, Number(exp.amount) || 0);
      bucket.totalPurchases = round2(bucket.totalPurchases + amt);
      bucket.billCount += 1;
      touchDate(bucket, exp.expenseDate || exp.createdAt);

      bucket.ledger.push({
        id: `exp-${String(exp._id)}`,
        rawId: String(exp._id),
        source: 'expense',
        entryType: 'bill',
        title: exp.title,
        category: exp.category,
        amount: amt,
        gstInputCredit: Number(exp.gstInputCredit) || 0,
        date: exp.expenseDate || exp.createdAt,
        paymentMode: exp.paymentMode || 'UPI',
        reference: exp.invoiceNumber || '',
        notes: exp.notes || '',
        deletable: false,
      });
    }

    for (const doc of khataDocs) {
      const bucket = ensureSupplier(doc.supplierName);
      if (!bucket) continue;
      const amt = Math.max(0, Number(doc.amount) || 0);
      const type = doc.entryType || 'payment';

      if (type === 'payment') {
        bucket.totalPaid = round2(bucket.totalPaid + amt);
        bucket.paymentCount += 1;
      } else {
        bucket.totalPurchases = round2(bucket.totalPurchases + amt);
        bucket.billCount += 1;
      }
      touchDate(bucket, doc.paymentDate || doc.createdAt);

      bucket.ledger.push({
        id: String(doc._id),
        rawId: String(doc._id),
        source: 'khata',
        entryType: type,
        title:
          type === 'payment'
            ? 'Payment Sent to Supplier'
            : type === 'opening_due'
              ? 'Opening / Old Udhar Balance'
              : 'Supplier Purchase Bill',
        category: 'Khata',
        amount: amt,
        gstInputCredit: 0,
        date: doc.paymentDate || doc.createdAt,
        paymentMode: doc.paymentMode || 'UPI',
        reference: doc.reference || '',
        notes: doc.notes || '',
        deletable: true,
      });
    }

    const suppliers = Array.from(supplierMap.values())
      .map((s) => {
        const balanceDue = round2(s.totalPurchases - s.totalPaid);
        const sortedLedger = [...s.ledger].sort(
          (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
        );
        return {
          ...s,
          balanceDue,
          ledger: sortedLedger,
        };
      })
      .sort((a, b) => b.balanceDue - a.balanceDue || b.totalPurchases - a.totalPurchases);

    const summary = suppliers.reduce(
      (acc, s) => {
        acc.totalPurchases = round2(acc.totalPurchases + s.totalPurchases);
        acc.totalPaid = round2(acc.totalPaid + s.totalPaid);
        acc.totalDue = round2(acc.totalDue + Math.max(0, s.balanceDue));
        if (s.balanceDue > 0.01) acc.suppliersWithDue += 1;
        return acc;
      },
      {
        totalSuppliers: suppliers.length,
        totalPurchases: 0,
        totalPaid: 0,
        totalDue: 0,
        suppliersWithDue: 0,
      }
    );

    return res.json({ suppliers, summary });
  } catch (err) {
    return next(err);
  }
});

router.post('/transactions', async (req, res, next) => {
  try {
    const supplierName = String(req.body.supplierName || '').trim().replace(/\s+/g, ' ');
    const amount = Number(req.body.amount);
    const entryType = ['payment', 'bill', 'opening_due'].includes(req.body.entryType)
      ? req.body.entryType
      : 'payment';

    if (!supplierName) {
      return res.status(400).json({ error: 'Supplier or factory name is required.' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than zero.' });
    }

    const doc = await SupplierPayment.create({
      user: req.user._id,
      supplierName,
      entryType,
      amount: round2(amount),
      paymentDate: req.body.paymentDate ? new Date(req.body.paymentDate) : new Date(),
      paymentMode: req.body.paymentMode || 'UPI',
      reference: String(req.body.reference || '').trim(),
      notes: String(req.body.notes || '').trim(),
    });

    return res.status(201).json({ transaction: doc });
  } catch (err) {
    return next(err);
  }
});

router.delete('/transactions/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid transaction ID.' });
    }
    const deleted = await SupplierPayment.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Khata entry not found.' });
    }
    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
