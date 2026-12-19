const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const mongoose = require('mongoose');
const brand = require('./config/brand');
const { connectDB } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const packagingRoutes = require('./routes/packagingRoutes');
const packingRecipeRoutes = require('./routes/packingRecipeRoutes');
const stockMovementRoutes = require('./routes/stockMovementRoutes');
const orderRoutes = require('./routes/orderRoutes');
const returnHoldRoutes = require('./routes/returnHoldRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const settlementRoutes = require('./routes/settlementRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const workspaceRoutes = require('./routes/workspaceRoutes');
const supplierRoutes = require('./routes/supplierRoutes');

const app = express();
const isTestEnv = process.env.NODE_ENV === 'test';
const isProdEnv = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
  })
);

function buildAllowedOrigins() {
  const envOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!isProdEnv) {
    for (const localOrigin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]) {
      if (!envOrigins.includes(localOrigin)) {
        envOrigins.push(localOrigin);
      }
    }
  }
  return envOrigins;
}

const allowedOrigins = buildAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /^https:\/\/[a-z0-9.-]+\.run\.app$/i.test(origin)
      ) {
        return callback(null, true);
      }
      const corsErr = new Error('Origin not allowed by CORS policy');
      corsErr.status = 403;
      return callback(corsErr);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '8mb' }));

const noopLimiter = (_req, _res, next) => next();

const apiLimiter = isTestEnv
  ? noopLimiter
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down and try again shortly.' },
    });

const authStrictLimiter = isTestEnv
  ? noopLimiter
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many authentication attempts. Please wait 15 minutes and retry.' },
    });

const demoLimiter = isTestEnv
  ? noopLimiter
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many demo sign-in attempts. Please wait 15 minutes and retry.' },
    });

app.use('/api', apiLimiter);
app.use('/api/auth/login', authStrictLimiter);
app.use('/api/auth/register', authStrictLimiter);
app.use('/api/auth/forgot-password/reset', authStrictLimiter);
app.use('/api/auth/demo', demoLimiter);

app.use(async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1 && process.env.MONGO_URI) {
      await connectDB();
    }
    return next();
  } catch (err) {
    return next(err);
  }
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: brand.serviceSlug,
    dbConnected: mongoose.connection.readyState === 1,
    memoryMode: mongoose.connection.readyState !== 1,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/packaging', packagingRoutes);
app.use('/api/packing-recipes', packingRecipeRoutes);
app.use('/api/stock-movements', stockMovementRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/return-holds', returnHoldRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/settlements', settlementRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/suppliers', supplierRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use((err, req, res, _next) => {
  if (
    err &&
    (err.name === 'MongooseError' ||
      err.name === 'MongoNetworkError' ||
      (err.message && err.message.includes('buffering timed out')))
  ) {
    console.warn('[SellerDesk] Database offline — returning empty fallback response');
    if (req.method === 'GET') {
      return res.json(req.path.endsWith('s') || req.path.endsWith('s/') ? [] : {});
    }
    return res.status(503).json({ error: 'Service temporarily unavailable (database offline)' });
  }
  if (err && err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed';
    return res.status(400).json({ error: firstMsg });
  }
  const status = err?.status || 500;
  if (status >= 500 && isProdEnv) {
    return res.status(status).json({ error: 'Internal server error' });
  }
  return res.status(status).json({ error: err?.message || 'Internal server error' });
});

module.exports = app;
