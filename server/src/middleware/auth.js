const jwt = require('jsonwebtoken');
const User = require('../models/User');

const TEST_ONLY_JWT_SECRET = 'test_only_jwt_secret_minimum_24_chars_long';
const DEMO_RESTRICTED_MSG =
  'Action disabled on the shared demo account. Create a free account to edit profile or delete records.';

function validateJwtConfig() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'test') {
    return secret.length >= 24 ? secret : TEST_ONLY_JWT_SECRET;
  }
  if (!secret || secret.length < 24) {
    throw new Error(
      'FATAL: JWT_SECRET environment variable must be set and at least 24 characters long.'
    );
  }
  return secret;
}

function getJwtSecret() {
  return validateJwtConfig();
}

function signToken(userId) {
  return jwt.sign({ id: String(userId) }, getJwtSecret(), { expiresIn: '7d' });
}

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
    }

    if (user.isDemo) {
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

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

module.exports = { protect, signToken, validateJwtConfig, DEMO_RESTRICTED_MSG };
