const express = require('express');
const User = require('../models/User');
const brand = require('../config/brand');
const { seedDemoWorkspace } = require('../utils/seedDemoData');
const { clearUserWorkspaceData } = require('../utils/clearUserWorkspaceData');
const { protect, signToken, DEMO_RESTRICTED_MSG } = require('../middleware/auth');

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
    const businessName = String(req.body.businessName || '').trim() || brand.defaultBusinessName;
    const brandName = String(req.body.brandName || '').trim() || brand.defaultBrandName;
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
 * PUT /api/auth/change-password
 */
router.put('/change-password', protect, async (req, res, next) => {
  try {
    if (req.user.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }

    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const isMatch = await userDoc.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    userDoc.password = newPassword;
    await userDoc.save();
    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/reset-workspace
 * Clears all products, packaging, recipes, stock movements, orders, return QC holds,
 * expenses, and settlements for the authenticated seller while preserving their User account.
 */
router.post('/reset-workspace', protect, async (req, res, next) => {
  try {
    if (req.user.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }

    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmation = String(req.body.confirmation || '').trim().toUpperCase();

    if (!password) {
      return res.status(400).json({ error: 'Account password is required to confirm reset.' });
    }
    if (confirmation !== 'RESET') {
      return res.status(400).json({ error: 'Type RESET in the confirmation box to proceed.' });
    }

    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const isMatch = await userDoc.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Password is incorrect.' });
    }

    const deleted = await clearUserWorkspaceData(userDoc._id);
    return res.json({
      ok: true,
      message: 'All workspace business data cleared. Your seller account was preserved.',
      deleted,
    });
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
    const demoEmail = brand.demoEmail;
    let user = await User.findOne({ email: demoEmail });

    if (!user) {
      user = await User.create({
        name: brand.demoName,
        email: demoEmail,
        password: `demo_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        businessName: brand.defaultBusinessName,
        brandName: brand.defaultBrandName,
        gstNumber: brand.demoGstin,
        isDemo: true,
        defaultBufferSettings: {
          packagingCostPerOrder: 7.5,
          returnBufferPct: 12,
          targetMarginPct: 20,
        },
      });
    } else if (!user.isDemo) {
      user.isDemo = true;
      await user.save();
    }

    await seedDemoWorkspace(user);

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
