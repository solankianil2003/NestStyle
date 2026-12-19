const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectTestDB, disconnectTestDB } = require('./helpers/testDb');
const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const PackagingItem = require('../src/models/PackagingItem');
const PackingRecipe = require('../src/models/PackingRecipe');
const Order = require('../src/models/Order');
const ReturnHold = require('../src/models/ReturnHold');
const StockMovement = require('../src/models/StockMovement');
const Expense = require('../src/models/Expense');
const Settlement = require('../src/models/Settlement');

test('Phase 5 Dashboard API: Cash-accurate bank payout profit math without double-counting, alerts, and CSV exports', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `dash_${Date.now()}@example.com`;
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

    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'UrbanFit Track Pant, Black Edition',
        variants: [
          {
            sku: 'NS-DASH-BLK-L',
            color: 'Black',
            size: 'L',
            costPrice: 170,
            stock: 10,
            lowStockThreshold: 8,
          },
        ],
      }),
    });
    const { product } = await prodRes.json();
    const variant = product.variants[0];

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

    const dispRes = await fetch(`${baseUrl}/api/orders/daily-dispatch`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        items: [{ productId: product._id, variantId: variant._id, quantity: 3 }],
      }),
    });
    assert.equal(dispRes.status, 201);
    const { order: dispOrder } = await dispRes.json();
    assert.equal(dispOrder.financials.netProfit, 0);

    await fetch(`${baseUrl}/api/orders/${dispOrder._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'Delivered' }),
    });

    const retRes = await fetch(`${baseUrl}/api/orders/daily-return`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        returnType: 'Customer Return',
        items: [{ productId: product._id, variantId: variant._id, qty: 2, initialCondition: 'Pending QC' }],
      }),
    });
    assert.equal(retRes.status, 201);
    const { holds } = await retRes.json();
    const holdId = holds[0]._id;

    await fetch(`${baseUrl}/api/return-holds/${holdId}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'ADD_TO_STOCK', qty: 1 }),
    });
    await fetch(`${baseUrl}/api/return-holds/${holdId}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'MARK_DAMAGED', qty: 1 }),
    });

    const preDash = await (
      await fetch(`${baseUrl}/api/dashboard/overview?period=30d`, { headers: authHeaders })
    ).json();
    assert.equal(preDash.metrics.hasBankPayouts, false);
    assert.equal(preDash.metrics.bankReceived, 0);

    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Saroli Lot Purchase',
        category: 'Garment Purchase',
        amount: 1700,
        gstInputCredit: 85,
      }),
    });
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Meesho Ads',
        category: 'Marketplace Ads',
        platform: 'Meesho',
        amount: 50,
        gstInputCredit: 9,
      }),
    });

    await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        settlementRef: 'UTR-DASH-01',
        totalAmount: 650,
        tdsDeducted: 7,
        adsOrPenaltyDeduction: 15,
        linkedOrders: [],
      }),
    });

    const dashRes = await fetch(`${baseUrl}/api/dashboard/overview?period=30d`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();

    assert.equal(dash.metrics.hasBankPayouts, true);
    assert.equal(dash.metrics.bankReceived, 650);
    assert.equal(dash.metrics.totalBankReceived, 650);
    assert.equal(dash.metrics.dispatchedGarmentCost, 510);
    assert.equal(dash.metrics.restockedReturnCost, 170);
    assert.equal(dash.metrics.netGarmentCostUsed, 340);
    assert.equal(dash.metrics.packagingUsedCost, 12);
    assert.equal(dash.metrics.extraExpenses, 50);
    assert.equal(dash.metrics.trueNetProfit, 248);
    assert.equal(dash.metrics.totalStockPurchases, 1700);
    assert.equal(dash.metrics.cashflowNet, -1100);
    assert.equal(dash.metrics.pendingReceivable, 0);
    assert.equal(dash.metrics.totalGstItc, 94);
    assert.equal(dash.metrics.totalTdsDeducted, 7);

    assert.equal(dash.metrics.garmentStockUnits, 8);
    assert.equal(dash.metrics.garmentStockValue, 1360);
    assert.equal(dash.metrics.packagingStockValue, 28);
    assert.equal(dash.metrics.totalInventoryValue, 1388);

    assert.equal(dash.alerts.lowStockProducts.length, 1);
    assert.equal(dash.alerts.lowStockProducts[0].sku, 'NS-DASH-BLK-L');
    assert.equal(dash.alerts.lowStockPackaging.length, 1);
    assert.equal(dash.alerts.lowStockPackaging[0].name, 'Meesho Bag (10x12)');

    const meeshoRow = dash.platformPerformance.find((p) => p.platform === 'Meesho');
    assert.equal(meeshoRow.dispatchedUnits, 3);
    assert.equal(meeshoRow.deliveredUnits, 3);
    assert.equal(meeshoRow.returnUnits, 2);
    assert.equal(meeshoRow.bankReceived, 650);
    assert.equal(meeshoRow.realProfit, 248);
    assert.equal(dash.trendSeries.length, 1);
    assert.equal(dash.trendSeries[0].dispatchedUnits, 3);
    assert.equal(dash.trendSeries[0].bankReceived, 650);

    for (const exportType of ['orders', 'inventory', 'packaging', 'expenses', 'settlements']) {
      const csvRes = await fetch(`${baseUrl}/api/dashboard/export/${exportType}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
      const body = await csvRes.text();
      if (exportType === 'orders') assert.ok(body.includes(dispOrder.orderNumber));
      if (exportType === 'inventory') {
        assert.ok(body.includes('"UrbanFit Track Pant, Black Edition"'));
      }
      if (exportType === 'packaging') assert.ok(body.includes('Meesho Bag (10x12)'));
      if (exportType === 'expenses') assert.ok(body.includes('Saroli Lot Purchase'));
      if (exportType === 'settlements') assert.ok(body.includes('UTR-DASH-01'));
    }
  } finally {
    if (userId) {
      await Promise.all([
        ReturnHold.deleteMany({ user: userId }),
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
    await disconnectTestDB();
  }
});
