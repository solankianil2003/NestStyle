require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const app = require('../src/app');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const PackagingItem = require('../src/models/PackagingItem');
const PackingRecipe = require('../src/models/PackingRecipe');
const Order = require('../src/models/Order');
const StockMovement = require('../src/models/StockMovement');
const Expense = require('../src/models/Expense');
const Settlement = require('../src/models/Settlement');

test('Phase 5 Dashboard API: Profit math without COGS double-counting, low-stock alerts, and CSV exports', async () => {
  await connectDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `dash_${Date.now()}@nextstyle.in`;
  let userId = null;

  try {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dashboard Tester',
        email: testEmail,
        password: 'password123',
      }),
    });
    assert.equal(regRes.status, 201);
    const { token, user } = await regRes.json();
    userId = user.id;

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 1. Product: 5 pcs in stock, lowStockThreshold = 5 -> triggers low-stock alert after 1 sold!
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'NestStyle Track Pant, Black Edition',
        variants: [
          {
            sku: 'NS-DASH-BLK-L',
            color: 'Black',
            size: 'L',
            costPrice: 170,
            targetSellingPrice: 349,
            stock: 5,
            lowStockThreshold: 5,
          },
        ],
      }),
    });
    const { product } = await prodRes.json();
    const variant = product.variants[0];

    // 2. Packaging: 10 pcs @ ₹4/pc, lowStockThreshold = 15 -> triggers low-stock packaging alert!
    const bagRes = await fetch(`${baseUrl}/api/packaging`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Meesho Bag (10x12)',
        category: 'Platform Polybag',
        platform: 'Meesho',
        currentStock: 10,
        lowStockThreshold: 15,
        lastBundleQty: 10,
        lastBundleCost: 40,
      }),
    });
    const { item: bagItem } = await bagRes.json();

    await fetch(`${baseUrl}/api/packing-recipes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        name: 'Meesho Std',
        isDefaultForPlatform: true,
        items: [{ packagingItem: bagItem._id, quantityPerOrder: 1 }],
      }),
    });

    // 3. Delivered Order on Meesho (selling 349, expected 320, gst 15, garment 170, pack 4)
    // Order netProfit = 320 - 15 - 170 - 4 = 131
    const ordRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-DASH-01',
        platform: 'Meesho',
        status: 'Delivered',
        items: [{ product: product._id, variantId: variant._id, quantity: 1 }],
        sellingPrice: 349,
        expectedSettlement: 320,
        gstAmount: 15,
      }),
    });
    const { order } = await ordRes.json();
    assert.equal(order.financials.netProfit, 131);

    // 4. Expenses:
    // - Garment Purchase ₹850 (MUST NOT double-count against trueNetProfit!)
    // - Marketplace Ads ₹30 (MUST subtract from trueNetProfit!)
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Saroli Lot Purchase',
        category: 'Garment Purchase',
        amount: 850,
        gstInputCredit: 42.5,
      }),
    });
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Meesho Ads',
        category: 'Marketplace Ads',
        platform: 'Meesho',
        amount: 30,
        gstInputCredit: 5.4,
      }),
    });

    // 5. Settlement with ₹10 adsOrPenaltyDeduction
    await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        settlementRef: 'UTR-DASH-01',
        totalAmount: 310,
        tdsDeducted: 3,
        adsOrPenaltyDeduction: 10,
        linkedOrders: [{ orderId: order._id, settledAmount: 320 }],
      }),
    });

    // 6. Check Dashboard Overview
    const dashRes = await fetch(`${baseUrl}/api/dashboard/overview?period=30d`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();

    assert.equal(dash.metrics.grossOrderProfit, 131);
    // Operating Overheads = 30 (Ads expense) + 10 (Settlement ads/penalty) = 40 (excludes 850 Garment Purchase!)
    assert.equal(dash.metrics.operatingOverheads, 40);
    // True Net Profit = 131 - 40 = 91
    assert.equal(dash.metrics.trueNetProfit, 91);
    assert.equal(dash.metrics.totalStockPurchases, 850);
    assert.equal(dash.metrics.totalBankReceived, 310);
    assert.equal(dash.metrics.pendingReceivable, 0);
    assert.equal(dash.metrics.totalGstCollected, 15);
    assert.equal(dash.metrics.totalGstItc, 47.9);
    assert.equal(dash.metrics.totalTdsDeducted, 3);

    // Remaining stock: 4 garments @ 170 = 680; 9 bags @ 4 = 36
    assert.equal(dash.metrics.garmentStockUnits, 4);
    assert.equal(dash.metrics.garmentStockValue, 680);
    assert.equal(dash.metrics.packagingStockValue, 36);
    assert.equal(dash.metrics.totalInventoryValue, 716);

    // Alerts
    assert.equal(dash.alerts.lowStockProducts.length, 1);
    assert.equal(dash.alerts.lowStockProducts[0].sku, 'NS-DASH-BLK-L');
    assert.equal(dash.alerts.lowStockPackaging.length, 1);
    assert.equal(dash.alerts.lowStockPackaging[0].name, 'Meesho Bag (10x12)');

    // Platform breakdown & trend series
    const meeshoRow = dash.platformPerformance.find((p) => p.platform === 'Meesho');
    assert.equal(meeshoRow.totalOrders, 1);
    assert.equal(meeshoRow.deliveredCount, 1);
    assert.equal(dash.trendSeries.length, 1);

    // 7. Verify all 5 CSV exports
    for (const exportType of ['orders', 'inventory', 'packaging', 'expenses', 'settlements']) {
      const csvRes = await fetch(`${baseUrl}/api/dashboard/export/${exportType}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
      const body = await csvRes.text();
      if (exportType === 'orders') assert.ok(body.includes('MSH-DASH-01'));
      if (exportType === 'inventory') {
        // Properly quoted comma in product title
        assert.ok(body.includes('"NestStyle Track Pant, Black Edition"'));
      }
      if (exportType === 'packaging') assert.ok(body.includes('Meesho Bag (10x12)'));
      if (exportType === 'expenses') assert.ok(body.includes('Saroli Lot Purchase'));
      if (exportType === 'settlements') assert.ok(body.includes('UTR-DASH-01'));
    }
  } finally {
    if (userId) {
      await Promise.all([
        Settlement.deleteMany({ user: userId }),
        Expense.deleteMany({ user: userId }),
        Order.deleteMany({ user: userId }),
        Product.deleteMany({ user: userId }),
        PackagingItem.deleteMany({ user: userId }),
        PackingRecipe.deleteMany({ user: userId }),
        StockMovement.deleteMany({ user: userId }),
        User.deleteOne({ _id: userId }),
      ]);
    }
    await new Promise((resolve) => srv.close(resolve));
    await mongoose.disconnect();
  }
});
