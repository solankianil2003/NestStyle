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
const ReturnHold = require('../src/models/ReturnHold');
const Order = require('../src/models/Order');

test('Phase 2 Inventory API: Products, Packaging Starter Kit & Bundles, Recipes, and StockMovements', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `inv_${Date.now()}@example.com`;
  let userId = null;

  try {
    // Sign up user
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Inventory Tester',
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

    // 1. Create Product with matrix generator (2 colors x 2 sizes = 4 variants)
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: "UrbanFit Men's 4-Way Lycra Track Pant",
        category: 'Track Pants',
        hsnCode: '6103',
        gstPct: 5,
        supplierName: 'Tirupur Mills',
        matrix: {
          skuPrefix: 'NS-TP',
          colors: ['Black', 'Navy'],
          sizes: ['L', 'XL'],
          costPrice: 170,
          targetSellingPrice: 349,
          stock: 20,
          lowStockThreshold: 5,
        },
      }),
    });
    assert.equal(prodRes.status, 201);
    const { product } = await prodRes.json();
    assert.equal(product.variants.length, 4);
    assert.equal(product.totalStock, 80);
    assert.equal(product.totalStockValue, 13600);

    // 2. Quick restock & adjust variant stock
    const targetVariant = product.variants[0];
    const adjRes = await fetch(
      `${baseUrl}/api/products/${product._id}/variants/${targetVariant._id}/stock`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          delta: 10,
          unitCost: 200,
          reason: 'New batch from Tirupur',
        }),
      }
    );
    assert.equal(adjRes.status, 200);
    const adjData = await adjRes.json();
    const updatedVariant = adjData.product.variants.find((v) => v._id === targetVariant._id);
    assert.equal(updatedVariant.stock, 30);
    // Weighted average: (20*170 + 10*200) / 30 = 180
    assert.equal(updatedVariant.costPrice, 180);

    // Prevent negative stock deduction
    const overDeductRes = await fetch(
      `${baseUrl}/api/products/${product._id}/variants/${targetVariant._id}/stock`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ delta: -999, reason: 'Invalid deduct' }),
      }
    );
    assert.equal(overDeductRes.status, 400);

    // 3. Starter Kit packaging items (idempotent)
    const kitRes = await fetch(`${baseUrl}/api/packaging/starter-kit`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(kitRes.status, 201);
    const kitData = await kitRes.json();
    assert.equal(kitData.addedCount, 11);
    assert.equal(kitData.items.length, 11);

    // Calling starter kit again creates 0 duplicates
    const kitRes2 = await fetch(`${baseUrl}/api/packaging/starter-kit`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(kitRes2.status, 201);
    assert.equal((await kitRes2.json()).addedCount, 0);

    // 4. Add bundle purchase to Meesho Polybag (100 pcs for ₹240 -> ₹2.40/pc)
    const meeshoBag = kitData.items.find((i) => i.name.includes('Meesho Courier Polybag'));
    const hangTag = kitData.items.find((i) => i.name.includes('Hang Tag'));
    assert.ok(meeshoBag && hangTag);

    const bundleRes = await fetch(`${baseUrl}/api/packaging/${meeshoBag._id}/stock`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ bundleQty: 100, bundleCost: 240 }),
    });
    assert.equal(bundleRes.status, 200);
    const bundleData = await bundleRes.json();
    assert.equal(bundleData.item.currentStock, 100);
    assert.equal(bundleData.item.costPerUnit, 2.4);

    // Add wastage (-5 pcs)
    const wasteRes = await fetch(`${baseUrl}/api/packaging/${meeshoBag._id}/stock`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        delta: -5,
        changeType: 'Wastage/Damage',
        reason: 'Torn pouch seam',
      }),
    });
    assert.equal(wasteRes.status, 200);
    assert.equal((await wasteRes.json()).item.currentStock, 95);

    // Add bundle for Hang Tag (200 pcs for ₹120 -> ₹0.60/pc)
    await fetch(`${baseUrl}/api/packaging/${hangTag._id}/stock`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ bundleQty: 200, bundleCost: 120 }),
    });

    // 5. Create Platform Packing Recipe for Meesho
    const recipeRes = await fetch(`${baseUrl}/api/packing-recipes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        name: 'Meesho Standard Track Pant Pack',
        isDefaultForPlatform: true,
        items: [
          { packagingItem: meeshoBag._id, quantityPerOrder: 1 },
          { packagingItem: hangTag._id, quantityPerOrder: 1 },
        ],
      }),
    });
    assert.equal(recipeRes.status, 201);
    const { recipe } = await recipeRes.json();
    // 2.40 + 0.60 = ₹3.00 per order
    assert.equal(recipe.totalPackagingCostPerOrder, 3);

    // 6. Verify StockMovement audit logs
    const movRes = await fetch(`${baseUrl}/api/stock-movements?limit=20`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(movRes.status, 200);
    const { movements } = await movRes.json();
    assert.ok(movements.length >= 7); // 4 initial variants + 1 variant restock + 2 packaging bundles + 1 wastage

    // 7. Create Design Lot using simplified colorSizes + auto-generated SKUs + extraTagPackingCost
    const designRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: '4-Way Lycra Track Pant',
        supplierName: 'Surat Wholesale',
        costPrice: 170,
        targetSellingPrice: 298,
        extraTagPackingCost: 12,
        colorSizes: [
          { color: 'Black', sizes: { M: 5, L: 10, XL: 10, XXL: 5 } },
          { color: 'Grey', sizes: { M: 5, L: 10, XL: 10, XXL: 0 } },
        ],
      }),
    });
    assert.equal(designRes.status, 201);
    const { product: designProd } = await designRes.json();
    assert.equal(designProd.extraTagPackingCost, 12);
    assert.equal(designProd.hsnCode, '6103');
    assert.equal(designProd.gstPct, 5);
    // Grey XXL was 0 so only 4 + 3 = 7 variants should be created
    assert.equal(designProd.variants.length, 7);
    assert.equal(designProd.totalStock, 55);
    assert.ok(designProd.variants.every((v) => v.sku.startsWith('DESIGN-')));

    // Update design via PUT colorSizes & confirm matching variant ID/SKU preserved
    const blackMBefore = designProd.variants.find((v) => v.color === 'Black' && v.size === 'M');
    const designEditRes = await fetch(`${baseUrl}/api/products/${designProd._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        title: '4-Way Lycra Track Pant',
        costPrice: 175,
        targetSellingPrice: 305,
        extraTagPackingCost: 14,
        colorSizes: [
          { color: 'Black', sizes: { M: 8, L: 10, XL: 10, XXL: 5 } },
          { color: 'Navy', sizes: { M: 0, L: 10, XL: 10, XXL: 5 } },
        ],
      }),
    });
    assert.equal(designEditRes.status, 200);
    const { product: editedDesign } = await designEditRes.json();
    assert.equal(editedDesign.extraTagPackingCost, 14);
    assert.equal(editedDesign.totalStock, 58);
    const blackMAfter = editedDesign.variants.find((v) => v.color === 'Black' && v.size === 'M');
    assert.equal(blackMAfter._id, blackMBefore._id);
    assert.equal(blackMAfter.sku, blackMBefore.sku);

    // 8. Add Manufacturer Lot (POST /api/products/:id/lots) & verify Product Date Ledger
    const lotRes = await fetch(`${baseUrl}/api/products/${designProd._id}/lots`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        lotDate: '2026-12-16',
        supplierName: 'Surat Mill #2',
        costPrice: 185,
        colorSizes: [{ color: 'Black', sizes: { M: 2, L: 5, XL: 0, XXL: 0 } }],
      }),
    });
    assert.equal(lotRes.status, 201);
    const { product: afterLot } = await lotRes.json();
    assert.equal(afterLot.totalStock, 65);

    const ledgerRes = await fetch(`${baseUrl}/api/products/${designProd._id}/ledger`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(ledgerRes.status, 200);
    const { ledger } = await ledgerRes.json();
    assert.ok(ledger.length >= 2);
    assert.equal(ledger[ledger.length - 1].balanceLeft, 65);

    // 9. Multi-color inventory visibility & Date-Wise Ledger per-color breakdown
    const mcRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Track Pant',
        supplierName: 'Surat Mills',
        purchaseDate: '2026-12-17',
        costPrice: 170,
        colorSizes: [{ color: 'White', sizes: { M: 3, L: 3, XL: 3, XXL: 3 } }],
      }),
    });
    assert.equal(mcRes.status, 201);
    const { product: mcProd } = await mcRes.json();
    assert.equal(mcProd.totalStock, 12);

    const wM = mcProd.variants.find((v) => v.color === 'White' && v.size === 'M');
    const wL = mcProd.variants.find((v) => v.color === 'White' && v.size === 'L');
    const wXL = mcProd.variants.find((v) => v.color === 'White' && v.size === 'XL');
    const wXXL = mcProd.variants.find((v) => v.color === 'White' && v.size === 'XXL');

    const dispRes = await fetch(`${baseUrl}/api/orders/daily-dispatch`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: 'Meesho',
        orderDate: '2026-12-17T12:00:00.000Z',
        items: [
          { productId: mcProd._id, variantId: wM._id, quantity: 1 },
          { productId: mcProd._id, variantId: wL._id, quantity: 2 },
          { productId: mcProd._id, variantId: wXL._id, quantity: 1 },
          { productId: mcProd._id, variantId: wXXL._id, quantity: 1 },
        ],
      }),
    });
    assert.equal(dispRes.status, 201);

    const blackLotRes = await fetch(`${baseUrl}/api/products/${mcProd._id}/lots`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        lotDate: '2026-12-18',
        supplierName: 'Surat Mills',
        costPrice: 170,
        colorSizes: [{ color: 'Black', sizes: { M: 4, L: 2, XL: 3, XXL: 3 } }],
      }),
    });
    assert.equal(blackLotRes.status, 201);
    const { product: mcAfter } = await blackLotRes.json();

    assert.equal(mcAfter.totalStock, 19);
    const whiteStock = mcAfter.colorStocks.find((c) => c.color === 'White');
    const blackStock = mcAfter.colorStocks.find((c) => c.color === 'Black');
    assert.equal(whiteStock?.totalStock, 7);
    assert.equal(blackStock?.totalStock, 12);
    assert.equal(mcAfter.ledger.length, 3);

    const [row1, row2, row3] = mcAfter.ledger;
    assert.equal(row1.activityType, 'LOT_INWARD');
    assert.equal(row1.colorBreakdown[0].color, 'White');
    assert.equal(row1.colorBreakdown[0].balanceAfter, 12);

    assert.equal(row2.activityType, 'DAILY_ORDERS');
    assert.equal(row2.platform, 'Meesho');
    assert.equal(row2.colorBreakdown[0].color, 'White');
    assert.equal(row2.colorBreakdown[0].delta, -5);
    assert.equal(row2.colorBreakdown[0].balanceAfter, 7);
    assert.equal(row2.balanceLeft, 7);

    assert.equal(row3.activityType, 'LOT_INWARD');
    assert.equal(row3.colorBreakdown[0].color, 'Black');
    assert.equal(row3.colorBreakdown[0].delta, 12);
    assert.equal(row3.colorBreakdown[0].balanceAfter, 12);
    assert.equal(row3.balanceAfterByColor.White, 7);
    assert.equal(row3.balanceAfterByColor.Black, 12);
    assert.equal(row3.balanceLeft, 19);
  } finally {
    if (userId) {
      await Promise.all([
        Order.deleteMany({ user: userId }),
        ReturnHold.deleteMany({ user: userId }),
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
