const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const WorkspacePartner = require('../models/WorkspacePartner');

const TEST_ONLY_JWT_SECRET = 'test_only_jwt_secret_minimum_24_chars_long';
const DEMO_RESTRICTED_MSG =
  'Action disabled on the shared demo account. Create a free account to edit profile or delete records.';

let ephemeralSecret = null;

function validateJwtConfig() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'test') {
    return secret.length >= 24 ? secret : TEST_ONLY_JWT_SECRET;
  }
  if (!secret || secret.length < 24) {
    if (!ephemeralSecret) {
      ephemeralSecret = crypto.randomBytes(32).toString('hex');
      console.warn('[SellerDesk] JWT_SECRET not set — generated ephemeral session secret');
    }
    return ephemeralSecret;
  }
  return secret;
}

function getJwtSecret() {
  return validateJwtConfig();
}

function signToken(userId) {
  return jwt.sign({ id: String(userId) }, getJwtSecret(), { expiresIn: '7d' });
}

async function linkPendingPartnerInvites(user) {
  if (!user?._id || !user?.email) return;
  const emailLower = String(user.email).trim().toLowerCase();
  const pending = await WorkspacePartner.find({ partnerEmail: emailLower });
  for (const row of pending) {
    let changed = false;
    if (!row.partnerUser || String(row.partnerUser) !== String(user._id)) {
      row.partnerUser = user._id;
      changed = true;
    }
    if (!row.partnerName && user.name) {
      row.partnerName = user.name;
      changed = true;
    }
    if (changed) {
      await row.save();
    }
  }
}

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const authUser = await User.findById(decoded.id).select('-password');
    if (!authUser) {
      return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
    }

    await linkPendingPartnerInvites(authUser);

    const requestedWorkspaceId = String(req.headers['x-workspace-id'] || '').trim();
    let workspaceUser = authUser;
    let workspaceRole = 'owner';
    let canEditWorkspace = true;

    if (requestedWorkspaceId && requestedWorkspaceId !== String(authUser._id)) {
      if (!mongoose.isValidObjectId(requestedWorkspaceId)) {
        return res.status(400).json({
          error: 'Invalid workspace ID requested.',
          code: 'WORKSPACE_ACCESS_REVOKED',
        });
      }

      const partnership = await WorkspacePartner.findOne({
        owner: requestedWorkspaceId,
        $or: [
          { partnerUser: authUser._id },
          { partnerEmail: String(authUser.email).toLowerCase() },
        ],
      });

      if (!partnership) {
        return res.status(403).json({
          error: 'You do not have access to this connected partner shop.',
          code: 'WORKSPACE_ACCESS_REVOKED',
        });
      }

      const ownerDoc = await User.findById(requestedWorkspaceId).select('-password');
      if (!ownerDoc) {
        return res.status(404).json({
          error: 'Connected shop account no longer exists.',
          code: 'WORKSPACE_ACCESS_REVOKED',
        });
      }

      workspaceUser = ownerDoc;
      workspaceRole = partnership.permission === 'edit' ? 'partner-edit' : 'partner-read';
      canEditWorkspace = partnership.permission === 'edit';
    }

    if (workspaceUser.isDemo || authUser.isDemo) {
      const method = req.method.toUpperCase();
      if (
        process.env.DEMO_READ_ONLY === 'true' &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
      ) {
        return res.status(403).json({
          error: 'Demo mode is read-only. Create a free account to save changes.',
        });
      }
      if (
        method === 'DELETE' ||
        (method === 'PUT' && req.originalUrl.startsWith('/api/auth/'))
      ) {
        return res.status(403).json({ error: DEMO_RESTRICTED_MSG });
      }
    }

    const method = req.method.toUpperCase();
    const isSelfLeaveRoute =
      method === 'DELETE' && req.originalUrl.startsWith('/api/workspace/leave/');

    if (!canEditWorkspace && !isSelfLeaveRoute && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return res.status(403).json({
        error: 'Read-only partner mode: Ask the shop owner to turn on Allow Edit for your account.',
        code: 'PARTNER_READ_ONLY',
      });
    }

    req.authUser = authUser;
    req.user = workspaceUser;
    req.workspaceRole = workspaceRole;
    req.canEditWorkspace = canEditWorkspace;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function requireWorkspaceOwner(req, res, next) {
  if (req.workspaceRole !== 'owner') {
    return res.status(403).json({
      error: 'Only the shop owner can perform this account action. Switch back to your own shop first.',
    });
  }
  return next();
}

module.exports = {
  protect,
  requireWorkspaceOwner,
  linkPendingPartnerInvites,
  signToken,
  validateJwtConfig,
  DEMO_RESTRICTED_MSG,
};
