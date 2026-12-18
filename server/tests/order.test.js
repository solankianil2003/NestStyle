const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectTestDB, disconnectTestDB } = require('./helpers/testDb');
const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const PackagingItem = require('../src/models/PackagingItem');
const PackingRecipe = require('../src/models/PackingRecipe');
const StockMovement = require('../src/models/StockMovement');
const Order = require('../src/models/Order');
const ReturnHold = require('../src/models/ReturnHold');

test('Phase 3 Orders API: auto-deduction, insufficient stock guard, RTO restock, damaged Customer Return, and Cancel', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `ord_${Date.now()}@example.com`;
  let userId = null;

  try {
    // Register user
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Orders Tester',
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

    // Setup Product (20 pcs @ ₹170 cost)
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: "UrbanFit Track Pant",
        variants: [
          { sku: 'NS-TP-BLK-L', color: 'Black', size: 'L', costPrice: 170, stock: 20 },
        ],
      }),
    });
    const { product } = await prodRes.json();
    const variant = product.variants[0];

    // Setup Packaging (10 Meesho polybags @ ₹3/pc, 10 Hang Tags @ ₹1/pc)
    const bagRes = await fetch(`${baseUrl}/api/packaging`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Meesho Polybag',
        category: 'Platform Polybag',
        platform: 'Meesho',
        currentStock: 10,
        lastBundleQty: 10,
        lastBundleCost: 30,
      }),
    });
    const { item: bagItem } = await bagRes.json();

    const tagRes = await fetch(`${baseUrl}/api/packaging`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Brand Hang Tag',
        category: 'Tags & Labels',
        platform: 'All',
        currentStock: 10,
        lastBundleQty: 10,
        lastBundleCost: 10,
      }),
    });
    const { item: tagItem } = await tagRes.json();

    // Setup Meesho default recipe (total packaging cost = ₹4/order)
    const recRes = await fetch(`${baseUrl}/api/packing-recipes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        name: 'Meesho Standard Pack',
        isDefaultForPlatform: true,
        items: [
          { packagingItem: bagItem._id, quantityPerOrder: 1 },
          { packagingItem: tagItem._id, quantityPerOrder: 1 },
        ],
      }),
    });
    assert.equal(recRes.status, 201);

    // 1. Negative stock guard: ordering 25 pcs when only 20 exist -> 400 & packaging untouched
    const failOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-FAIL-01',
        platform: 'Meesho',
        items: [{ product: product._id, variantId: variant._id, quantity: 25 }],
        sellingPrice: 349,
        expectedSettlement: 320,
        gstAmount: 15,
      }),
    });
    assert.equal(failOrderRes.status, 400);

    // Confirm bag stock is still 10
    const pkgCheck1 = await (await fetch(`${baseUrl}/api/packaging`, { headers: authHeaders })).json();
    assert.equal(pkgCheck1.items.find((x) => x._id === bagItem._id).currentStock, 10);

    // 2. Create Packed/Dispatched order (2 pcs): deducts 2 garments & 1 bag + 1 tag
    const ord1Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-1001',
        platform: 'Meesho',
        customerName: 'Rohan',
        customerCity: 'Surat',
        items: [{ product: product._id, variantId: variant._id, quantity: 2 }],
        sellingPrice: 698,
        expectedSettlement: 640,
        gstAmount: 30,
      }),
    });
    assert.equal(ord1Res.status, 201);
    const { order: ord1 } = await ord1Res.json();
    assert.equal(ord1.stockDeducted, true);
    assert.equal(ord1.financials.productCostTotal, 340);
    assert.equal(ord1.financials.packagingCostTotal, 4);
    // 640 - 30 - 340 - 4 = 266
    assert.equal(ord1.financials.netProfit, 266);

    // Verify garment stock = 18, bag stock = 9
    const pAfter1 = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(pAfter1.products[0].variants[0].stock, 18);

    // 3. Mark Order 1 as RTO (Courier Return) -> NEVER auto-restocks; held in ReturnHold QC Queue
    const rtoRes = await fetch(`${baseUrl}/api/orders/${ord1._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'RTO (Courier Return)',
        returnPenaltyFee: 0,
      }),
    });
    assert.equal(rtoRes.status, 200);
    const { order: rtoOrder } = await rtoRes.json();
    assert.equal(rtoOrder.returnRestocked, false);
    assert.equal(rtoOrder.financials.netProfit, -4);

    // Sellable stock MUST stay 18 until approved in Return QC Queue
    const pAfterRto = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(pAfterRto.products[0].variants[0].stock, 18);

    // Approve ReturnHold in QC Queue -> ADD_TO_STOCK restores 2 pcs -> 20
    const holdsRes1 = await (await fetch(`${baseUrl}/api/return-holds?status=ACTIVE`, { headers: authHeaders })).json();
    assert.equal(holdsRes1.summary.pendingQcQty, 2);
    const ord1Hold = holdsRes1.items.find((h) => h.order === ord1._id);
    assert.ok(ord1Hold);

    const resolve1Res = await fetch(`${baseUrl}/api/return-holds/${ord1Hold._id}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'ADD_TO_STOCK' }),
    });
    assert.equal(resolve1Res.status, 200);
    const pAfterResolve1 = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(pAfterResolve1.products[0].variants[0].stock, 20);
    const pkgAfterRto = await (await fetch(`${baseUrl}/api/packaging`, { headers: authHeaders })).json();
    assert.equal(pkgAfterRto.items.find((x) => x._id === bagItem._id).currentStock, 9);

    // 4. Create Order 2 (1 pc) -> Damaged Customer Return (restockGarment: false, penalty: 145)
    // Loss = -(170 + 4 + 145) = -319, stock stays 19
    const ord2Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-1002',
        platform: 'Meesho',
        items: [{ product: product._id, variantId: variant._id, quantity: 1 }],
        sellingPrice: 349,
        expectedSettlement: 320,
        gstAmount: 15,
      }),
    });
    const { order: ord2 } = await ord2Res.json();

    const custRetRes = await fetch(`${baseUrl}/api/orders/${ord2._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'Customer Return',
        restockGarment: false,
        returnPenaltyFee: 145,
      }),
    });
    assert.equal(custRetRes.status, 200);
    const { order: damagedRet } = await custRetRes.json();
    assert.equal(damagedRet.returnRestocked, false);
    assert.equal(damagedRet.financials.netProfit, -319);

    // 5. Pending Order -> Packed/Dispatched -> Cancelled restores both garment and packaging
    const ord3Res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        orderNumber: 'MSH-1003',
        platform: 'Meesho',
        status: 'Pending',
        items: [{ product: product._id, variantId: variant._id, quantity: 3 }],
        sellingPrice: 999,
        expectedSettlement: 900,
        gstAmount: 40,
      }),
    });
    const { order: ord3 } = await ord3Res.json();
    assert.equal(ord3.stockDeducted, false);

    // Dispatch it
    const dispRes = await fetch(`${baseUrl}/api/orders/${ord3._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'Packed/Dispatched' }),
    });
    assert.equal((await dispRes.json()).order.stockDeducted, true);

    // Cancel it -> restores 3 garments & 1 bag
    const cancelRes = await fetch(`${baseUrl}/api/orders/${ord3._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    const { order: cancelledOrder } = await cancelRes.json();
    assert.equal(cancelledOrder.stockDeducted, false);
    assert.equal(cancelledOrder.financials.netProfit, 0);

    // 6. GET /api/orders aggregate summary check
    const listRes = await fetch(`${baseUrl}/api/orders`, { headers: authHeaders });
    assert.equal(listRes.status, 200);
    const { summary } = await listRes.json();
    assert.equal(summary.totalOrders, 3);
    assert.equal(summary.returnCount, 2);
    // Return losses: 4 + 319 = 323
    assert.equal(summary.totalReturnLoss, 323);

    // 7. Daily Dispatch (POST /api/orders/daily-dispatch) with auto-generated batch ref
    // Setup 2nd variant & replenish stock/bags first
    const prod2Res = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'UrbanFit Track Pant Grey',
        variants: [
          { sku: 'NS-TP-GRY-XL', color: 'Grey', size: 'XL', costPrice: 170, stock: 15 },
        ],
      }),
    });
    const { product: prod2 } = await prod2Res.json();
    const var2 = prod2.variants[0];

    // Dispatch 5 of Black/L + 3 of Grey/XL = 8 pcs total -> needs 8 bags & 8 tags
    // Stock-only mode (no expectedPayoutPerUnit): netProfit must stay 0 (never fake negative)
    const dailyDispRes = await fetch(`${baseUrl}/api/orders/daily-dispatch`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        orderDate: '2026-12-16',
        items: [
          { productId: product._id, variantId: variant._id, quantity: 5 },
          { productId: prod2._id, variantId: var2._id, quantity: 3 },
        ],
      }),
    });
    assert.equal(dailyDispRes.status, 201);
    const dailyDispData = await dailyDispRes.json();
    assert.equal(dailyDispData.totalUnits, 8);
    assert.match(dailyDispData.order.orderNumber, /^MEE-20261216-/);
    assert.equal(dailyDispData.order.entryMode, 'daily-dispatch');
    // Garment: 8 * 170 = 1360; Pack: 8 * 4 = 32; Payout: 0; Net Profit stays 0
    assert.equal(dailyDispData.order.financials.expectedSettlement, 0);
    assert.equal(dailyDispData.order.financials.gstAmount, 0);
    assert.equal(dailyDispData.order.financials.productCostTotal, 1360);
    assert.equal(dailyDispData.order.financials.packagingCostTotal, 32);
    assert.equal(dailyDispData.order.financials.netProfit, 0);

    // Marking stock-only dispatch Delivered must also keep netProfit at 0
    const markDelRes = await fetch(`${baseUrl}/api/orders/${dailyDispData.order._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'Delivered' }),
    });
    assert.equal(markDelRes.status, 200);
    assert.equal((await markDelRes.json()).order.financials.netProfit, 0);

    // Check variant stocks updated (var1: 19 - 5 = 14, var2: 15 - 3 = 12) and bags = 0
    const prodsAfterDaily = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    const p1Now = prodsAfterDaily.products.find((p) => p._id === product._id);
    const p2Now = prodsAfterDaily.products.find((p) => p._id === prod2._id);
    assert.equal(p1Now.variants[0].stock, 14);
    assert.equal(p2Now.variants[0].stock, 12);

    // 8. Daily Return validation guard: damagedQty > totalReturnedQty -> 400
    const badRetRes = await fetch(`${baseUrl}/api/orders/daily-return`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        returnType: 'Customer Return',
        penaltyFeePerUnit: 145,
        items: [{ productId: product._id, variantId: variant._id, totalReturnedQty: 2, damagedQty: 3 }],
      }),
    });
    assert.equal(badRetRes.status, 400);

    // 9. Daily Return (Customer Return): 3 returned into Pending QC -> 0 auto-restocked!
    // Sunk pack = 3 * 4 = 12; Penalty = 3 * 145 = 435; Initial immediate loss = 447
    const dailyRetRes = await fetch(`${baseUrl}/api/orders/daily-return`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        returnDate: '2026-12-16',
        returnType: 'Customer Return',
        penaltyFeePerUnit: 145,
        items: [
          {
            productId: product._id,
            variantId: variant._id,
            qty: 3,
            initialCondition: 'Pending QC',
          },
        ],
      }),
    });
    assert.equal(dailyRetRes.status, 201);
    const dailyRetData = await dailyRetRes.json();
    assert.match(dailyRetData.order.orderNumber, /^RET-MEE-20261216-/);
    assert.equal(dailyRetData.summary.pendingQcQty, 3);
    assert.equal(dailyRetData.summary.goodQty, 0);
    assert.equal(dailyRetData.summary.totalLoss, 447);
    assert.equal(dailyRetData.order.financials.netProfit, -447);

    // Sellable stock MUST stay 14 (never auto-restocked)
    const prodsAfterRet = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(prodsAfterRet.products.find((p) => p._id === product._id).variants[0].stock, 14);

    // Move 2 pcs to Wash Queue, then Washed & Add to Stock (+2 -> 16), and Mark 1 Damaged
    const custHoldId = dailyRetData.holds[0]._id;
    const washMoveRes = await fetch(`${baseUrl}/api/return-holds/${custHoldId}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'MOVE_TO_WASH', qty: 2 }),
    });
    assert.equal(washMoveRes.status, 200);
    const washedHoldId = (await washMoveRes.json()).item._id;

    // Still 14 while in Wash Hold
    const prodsInWash = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(prodsInWash.products.find((p) => p._id === product._id).variants[0].stock, 14);

    // Washed & Add to Stock -> +2 -> 16
    const washedAddRes = await fetch(`${baseUrl}/api/return-holds/${washedHoldId}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'WASHED_ADD_TO_STOCK' }),
    });
    assert.equal(washedAddRes.status, 200);
    const prodsAfterWash = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(prodsAfterWash.products.find((p) => p._id === product._id).variants[0].stock, 16);

    // Mark remaining 1 pc Damaged -> stock stays 16
    const dmgRes = await fetch(`${baseUrl}/api/return-holds/${custHoldId}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'MARK_DAMAGED' }),
    });
    assert.equal(dmgRes.status, 200);

    // 10. Daily Return (RTO): 2 returned -> held in Pending QC (stock stays 12), then ADD_TO_STOCK -> 14
    const dailyRtoRes = await fetch(`${baseUrl}/api/orders/daily-return`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        returnDate: '2026-12-16',
        returnType: 'RTO',
        penaltyFeePerUnit: 0,
        items: [{ productId: prod2._id, variantId: var2._id, qty: 2, initialCondition: 'Pending QC' }],
      }),
    });
    assert.equal(dailyRtoRes.status, 201);
    const dailyRtoData = await dailyRtoRes.json();
    assert.equal(dailyRtoData.order.status, 'RTO (Courier Return)');
    assert.equal(dailyRtoData.summary.pendingQcQty, 2);
    assert.equal(dailyRtoData.summary.totalLoss, 8);
    assert.equal(dailyRtoData.order.financials.netProfit, -8);

    const prodsHoldRto = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(prodsHoldRto.products.find((p) => p._id === prod2._id).variants[0].stock, 12);

    await fetch(`${baseUrl}/api/return-holds/${dailyRtoData.holds[0]._id}/resolve`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ action: 'ADD_TO_STOCK' }),
    });
    const prodsAfterRto2 = await (await fetch(`${baseUrl}/api/products`, { headers: authHeaders })).json();
    assert.equal(prodsAfterRto2.products.find((p) => p._id === prod2._id).variants[0].stock, 14);

    // 11. Polybag auto-deduction without PackingRecipe + PUT edit stock/cost fix
    // Add 100 polybags for ₹200 -> costPerUnit = ₹2, stock value = ₹200
    const flkBagRes = await fetch(`${baseUrl}/api/packaging`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Polythin 10x12',
        category: 'Platform Polybag',
        platform: 'Flipkart',
        currentStock: 100,
        lastBundleQty: 100,
        lastBundleCost: 200,
      }),
    });
    assert.equal(flkBagRes.status, 201);
    const { item: flkBag } = await flkBagRes.json();
    assert.equal(flkBag.costPerUnit, 2);

    // Dispatch 5 Flipkart orders WITHOUT any Flipkart PackingRecipe -> auto-deducts 5 polybags (100 -> 95)
    const flkDispRes = await fetch(`${baseUrl}/api/orders/daily-dispatch`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Flipkart',
        orderDate: '2026-12-17',
        items: [{ productId: prod2._id, variantId: var2._id, quantity: 5 }],
      }),
    });
    assert.equal(flkDispRes.status, 201);
    const flkDispData = await flkDispRes.json();
    assert.equal(flkDispData.order.financials.packagingCostTotal, 10);
    assert.equal(flkDispData.order.consumedPackaging[0].quantity, 5);

    const pkgCheckAfterFlk = await (await fetch(`${baseUrl}/api/packaging`, { headers: authHeaders })).json();
    const flkBagAfter = pkgCheckAfterFlk.items.find((x) => x._id === flkBag._id);
    assert.equal(flkBagAfter.currentStock, 95);

    // Verify PUT /api/packaging/:id allows updating currentStock + costPerUnit cleanly
    const editFlkRes = await fetch(`${baseUrl}/api/packaging/${flkBag._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        currentStock: 100,
        lastBundleQty: 100,
        lastBundleCost: 200,
      }),
    });
    assert.equal(editFlkRes.status, 200);
    const editFlkData = await editFlkRes.json();
    assert.equal(editFlkData.item.currentStock, 100);
    assert.equal(editFlkData.item.costPerUnit, 2);
  } finally {
    if (userId) {
      await Promise.all([
        ReturnHold.deleteMany({ user: userId }),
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
