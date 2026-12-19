const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const brand = require('../config/brand');
const { seedDemoWorkspace } = require('../utils/seedDemoData');
const { clearUserWorkspaceData } = require('../utils/clearUserWorkspaceData');
const {
  protect,
  requireWorkspaceOwner,
  linkPendingPartnerInvites,
  signToken,
  DEMO_RESTRICTED_MSG,
} = require('../middleware/auth');
const { getSharedWorkspacesForUser } = require('./workspaceRoutes');

const router = express.Router();

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const businessName = String(req.body.businessName || '').trim() || brand.defaultBusinessName;
    const brandName = String(req.body.brandName || '').trim() || brand.defaultBrandName;
    const gstNumber = String(req.body.gstNumber || '').trim().toUpperCase();
    const recoveryPin = String(req.body.recoveryPin || '').trim();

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
    if (recoveryPin && (recoveryPin.length < 4 || recoveryPin.length > 8)) {
      return res.status(400).json({ error: 'Recovery PIN must be 4 to 8 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const recoveryPinHash = recoveryPin ? await bcrypt.hash(recoveryPin, 10) : '';

    const user = await User.create({
      name,
      email,
      password,
      businessName,
      brandName,
      gstNumber,
      recoveryPinHash,
    });

    await linkPendingPartnerInvites(user);
    const sharedWorkspaces = await getSharedWorkspacesForUser(user);

    const token = signToken(user._id);
    return res.status(201).json({
      token,
      user: user.toSafeJSON(),
      workspaceUser: user.toSafeJSON(),
      workspaceRole: 'owner',
      canEditWorkspace: true,
      sharedWorkspaces,
    });
  } catch (err) {
    return next(err);
  }
});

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

    await linkPendingPartnerInvites(user);
    const sharedWorkspaces = await getSharedWorkspacesForUser(user);

    const token = signToken(user._id);
    return res.json({
      token,
      user: user.toSafeJSON(),
      workspaceUser: user.toSafeJSON(),
      workspaceRole: 'owner',
      canEditWorkspace: true,
      sharedWorkspaces,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', protect, async (req, res, next) => {
  try {
    const authSafe = req.authUser.toSafeJSON();
    const workspaceSafe = req.user.toSafeJSON();
    const sharedWorkspaces = await getSharedWorkspacesForUser(req.authUser);
    return res.json({
      user: authSafe,
      workspaceUser: workspaceSafe,
      workspaceRole: req.workspaceRole,
      canEditWorkspace: req.canEditWorkspace,
      sharedWorkspaces,
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/profile', protect, requireWorkspaceOwner, async (req, res, next) => {
  try {
    const ownerDoc = await User.findById(req.authUser._id);
    if (!ownerDoc) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const name = req.body.name !== undefined ? String(req.body.name).trim() : ownerDoc.name;
    const businessName =
      req.body.businessName !== undefined
        ? String(req.body.businessName).trim()
        : ownerDoc.businessName;
    const brandName =
      req.body.brandName !== undefined ? String(req.body.brandName).trim() : ownerDoc.brandName;
    const gstNumber =
      req.body.gstNumber !== undefined
        ? String(req.body.gstNumber).trim().toUpperCase()
        : ownerDoc.gstNumber;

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

    ownerDoc.name = name;
    ownerDoc.businessName = businessName;
    ownerDoc.brandName = brandName;
    ownerDoc.gstNumber = gstNumber;

    if (req.body.defaultBufferSettings && typeof req.body.defaultBufferSettings === 'object') {
      const buf = req.body.defaultBufferSettings;
      const pkgCost = Number(buf.packagingCostPerOrder);
      const retBuf = Number(buf.returnBufferPct);
      const marginPct = Number(buf.targetMarginPct);

      if (Number.isFinite(pkgCost) && pkgCost >= 0) {
        ownerDoc.defaultBufferSettings.packagingCostPerOrder = pkgCost;
      }
      if (Number.isFinite(retBuf) && retBuf >= 0 && retBuf <= 100) {
        ownerDoc.defaultBufferSettings.returnBufferPct = retBuf;
      }
      if (Number.isFinite(marginPct) && marginPct >= 0 && marginPct <= 100) {
        ownerDoc.defaultBufferSettings.targetMarginPct = marginPct;
      }
    }

    await ownerDoc.save();
    return res.json({ user: ownerDoc.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.put('/change-password', protect, requireWorkspaceOwner, async (req, res, next) => {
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

router.put('/recovery-pin', protect, requireWorkspaceOwner, async (req, res, next) => {
  try {
    if (req.user.isDemo) {
      return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
    }

    const currentPassword = String(req.body.currentPassword || '');
    const recoveryPin = String(req.body.recoveryPin || '').trim();

    if (!currentPassword) {
      return res.status(400).json({ error: 'Account password is required to update recovery PIN.' });
    }
    if (recoveryPin.length < 4 || recoveryPin.length > 8) {
      return res.status(400).json({ error: 'Recovery PIN must be 4 to 8 characters.' });
    }

    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const isMatch = await userDoc.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    userDoc.recoveryPinHash = await bcrypt.hash(recoveryPin, 10);
    await userDoc.save();
    return res.json({ user: userDoc.toSafeJSON(), message: 'Recovery PIN saved.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/forgot-password/reset', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const recoveryPin = String(req.body.recoveryPin || '').trim();
    const newPassword = String(req.body.newPassword || '');

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid account email.' });
    }
    if (!recoveryPin || recoveryPin.length < 4) {
      return res.status(400).json({ error: 'Please enter your 4–8 character Recovery PIN.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    const userDoc = await User.findOne({ email });
    if (!userDoc || userDoc.isDemo || !userDoc.recoveryPinHash) {
      return res.status(400).json({
        error: 'Unable to reset password. Verify your email and that a Recovery PIN is configured.',
      });
    }

    const pinMatched = await bcrypt.compare(recoveryPin, userDoc.recoveryPinHash);
    if (!pinMatched) {
      return res.status(401).json({ error: 'Incorrect Recovery PIN.' });
    }

    userDoc.password = newPassword;
    await userDoc.save();
    return res.json({ ok: true, message: 'Password reset successfully. You can sign in now.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-workspace', protect, requireWorkspaceOwner, async (req, res, next) => {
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
      workspaceUser: user.toSafeJSON(),
      workspaceRole: 'owner',
      canEditWorkspace: true,
      sharedWorkspaces: [],
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
