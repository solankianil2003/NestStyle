const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectTestDB, disconnectTestDB } = require('./helpers/testDb');
const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const StockMovement = require('../src/models/StockMovement');
const Expense = require('../src/models/Expense');
const Settlement = require('../src/models/Settlement');

test('Phase 4 Finance API: Expenses CRUD + GST ITC & Settlements Order Reconciliation/Revert', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `fin_${Date.now()}@example.com`;
  let userId = null;

  try {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Finance Tester',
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

    // 1. Expense CRUD & Summary
    const exp1Res = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Surat Saroli 4-Way Lycra Lot (30 pcs)',
        category: 'Garment Purchase',
        platform: 'All',
        amount: 5100,
        gstInputCredit: 255,
        vendorName: 'Saroli Mills',
        invoiceNumber: 'INV-881',
        paymentMode: 'Bank Transfer',
      }),
    });
    assert.equal(exp1Res.status, 201);
    const { expense: exp1 } = await exp1Res.json();

    const exp2Res = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Meesho Product Ads Boost',
        category: 'Marketplace Ads',
        platform: 'Meesho',
        amount: 600,
        gstInputCredit: 108,
        paymentMode: 'Marketplace Deduction',
      }),
    });
    assert.equal(exp2Res.status, 201);

    const expListRes = await fetch(`${baseUrl}/api/expenses`, { headers: authHeaders });
    assert.equal(expListRes.status, 200);
    const expList = await expListRes.json();
    assert.equal(expList.expenses.length, 2);
    assert.equal(expList.summary.totalExpenses, 5700);
    assert.equal(expList.summary.garmentSpend, 5100);
    assert.equal(expList.summary.adsAndOpsSpend, 600);
    assert.equal(expList.summary.totalGstItc, 363);

    // Update Expense 1
    const updExpRes = await fetch(`${baseUrl}/api/expenses/${exp1._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ amount: 5200 }),
    });
    assert.equal(updExpRes.status, 200);
    assert.equal((await updExpRes.json()).expense.amount, 5200);

    // 2. Create Delivered Order for Settlement Reconciliation
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'UrbanFit Track Pant',
        variants: [
          { sku: 'NS-FIN-BLK-L', color: 'Black', size: 'L', costPrice: 170, stock: 10 },
        ],
      }),
    });
    const { product } = await prodRes.json();

    const ordRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-FIN-01',
        platform: 'Meesho',
        status: 'Delivered',
        items: [{ product: product._id, variantId: product.variants[0]._id, quantity: 1 }],
        sellingPrice: 349,
        expectedSettlement: 320,
        gstAmount: 15,
      }),
    });
    assert.equal(ordRes.status, 201);
    const { order } = await ordRes.json();
    // Initial netProfit = 320 - 15 - 170 - 0 = 135
    assert.equal(order.financials.netProfit, 135);

    // Verify Unsettled Orders endpoint + pendingReceivable
    const unsettledRes = await fetch(
      `${baseUrl}/api/settlements/unsettled-orders?platform=Meesho`,
      { headers: authHeaders }
    );
    assert.equal(unsettledRes.status, 200);
    assert.equal((await unsettledRes.json()).orders.length, 1);

    const setSummaryBefore = await (
      await fetch(`${baseUrl}/api/settlements`, { headers: authHeaders })
    ).json();
    assert.equal(setSummaryBefore.summary.pendingReceivable, 320);
    assert.equal(setSummaryBefore.summary.unsettledDeliveredCount, 1);

    // 3. Record Bank Settlement linking Order (actual settled = 310, TDS = 5, Ads = 5)
    const setCreateRes = await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        settlementRef: 'UTR20261216001',
        totalAmount: 300,
        tdsDeducted: 5,
        adsOrPenaltyDeduction: 5,
        linkedOrders: [{ orderId: order._id, settledAmount: 310 }],
      }),
    });
    assert.equal(setCreateRes.status, 201);
    const { settlement } = await setCreateRes.json();

    // Order should now be Settled with actualSettlement = 310 & netProfit = 310 - 15 - 170 = 125
    const ordCheck1 = await Order.findById(order._id);
    assert.equal(ordCheck1.settlementStatus, 'Settled');
    assert.equal(ordCheck1.financials.actualSettlement, 310);
    assert.equal(ordCheck1.financials.netProfit, 125);

    // Duplicate settling should return 400
    const dupSetRes = await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        settlementRef: 'UTR-DUP',
        totalAmount: 310,
        linkedOrders: [{ orderId: order._id, settledAmount: 310 }],
      }),
    });
    assert.equal(dupSetRes.status, 400);

    // Pending receivable should now be 0, totalBankReceived = 300
    const setSummaryAfter = await (
      await fetch(`${baseUrl}/api/settlements`, { headers: authHeaders })
    ).json();
    assert.equal(setSummaryAfter.summary.pendingReceivable, 0);
    assert.equal(setSummaryAfter.summary.totalBankReceived, 300);

    // 4. Delete Settlement -> reverts order back to Unsettled & restores netProfit = 135
    const delSetRes = await fetch(`${baseUrl}/api/settlements/${settlement._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delSetRes.status, 200);

    const ordReverted = await Order.findById(order._id);
    assert.equal(ordReverted.settlementStatus, 'Unsettled');
    assert.equal(ordReverted.financials.actualSettlement, 0);
    assert.equal(ordReverted.financials.netProfit, 135);

    // 5. Lump-sum Settlement (no linkedOrders & blank settlementRef auto-generates)
    const lumpRes = await fetch(`${baseUrl}/api/settlements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        totalAmount: 4250,
        linkedOrders: [],
        notes: 'Dec 1-7 weekly payout',
      }),
    });
    assert.equal(lumpRes.status, 201);
    const { settlement: lumpSet } = await lumpRes.json();
    assert.match(lumpSet.settlementRef, /^MEE-PAY-/);
    assert.equal(lumpSet.linkedOrders.length, 0);
    assert.equal(lumpSet.totalAmount, 4250);

    const sumLump = await (await fetch(`${baseUrl}/api/settlements`, { headers: authHeaders })).json();
    assert.equal(sumLump.summary.totalBankReceived, 4250);

    const delLumpRes = await fetch(`${baseUrl}/api/settlements/${lumpSet._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delLumpRes.status, 200);
    const sumAfterDelLump = await (await fetch(`${baseUrl}/api/settlements`, { headers: authHeaders })).json();
    assert.equal(sumAfterDelLump.summary.totalBankReceived, 0);
  } finally {
    if (userId) {
      await Promise.all([
        Settlement.deleteMany({ user: userId }),
        Expense.deleteMany({ user: userId }),
        Order.deleteMany({ user: userId }),
        Product.deleteMany({ user: userId }),
        StockMovement.deleteMany({ user: userId }),
        User.deleteOne({ _id: userId }),
      ]);
    }
    await new Promise((resolve) => srv.close(resolve));
    await disconnectTestDB();
  }
});
