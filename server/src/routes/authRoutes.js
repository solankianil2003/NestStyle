const express = require('express');
const User = require('../models/User');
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

module.exports = router;
