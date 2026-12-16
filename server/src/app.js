const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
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

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Ensure MongoDB is connected on Vercel serverless cold starts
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
    service: 'nextstyle-seller-server',
    dbConnected: mongoose.connection.readyState === 1,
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

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

app.use((err, req, res, _next) => {
  if (err && err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed';
    return res.status(400).json({ error: firstMsg });
  }
  const status = err?.status || 500;
  return res.status(status).json({ error: err?.message || 'Internal server error' });
});

module.exports = app;
