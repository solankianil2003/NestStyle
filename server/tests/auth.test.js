const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectTestDB, disconnectTestDB } = require('./helpers/testDb');
const app = require('../src/app');
const brand = require('../src/config/brand');
const User = require('../src/models/User');

test('Auth API: register, duplicate rejection, login, me, change-password, and profile update', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `test_${Date.now()}@${brand.sampleEmailDomain}`;
  let createdId = null;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.dbConnected, true);

    // 2. Register user with defaults
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: brand.demoName,
        email: testEmail,
        password: 'password123',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token);
    assert.equal(regData.user.businessName, brand.defaultBusinessName);
    assert.equal(regData.user.brandName, brand.defaultBrandName);
    assert.equal(regData.user.password, undefined);
    createdId = regData.user.id;

    // 3. Duplicate email rejected
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate',
        email: testEmail,
        password: 'password123',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 4. Invalid login rejected
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'wrongpass' }),
    });
    assert.equal(badLoginRes.status, 401);

    // 5. Valid login succeeds
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.ok(loginData.token);

    // 6. Protected GET /api/auth/me rejects missing token & accepts Bearer token
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.user.email, testEmail);

    // 7. PUT /api/auth/profile updates business details, GSTIN & buffer settings
    const putRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({
        name: 'Rahul V.',
        businessName: 'UrbanApparels LLP',
        brandName: 'UrbanFit Active',
        gstNumber: '24ABCDE1234F1Z5',
        defaultBufferSettings: {
          packagingCostPerOrder: 14,
          returnBufferPct: 18,
          targetMarginPct: 24,
        },
      }),
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();
    assert.equal(putData.user.businessName, 'UrbanApparels LLP');
    assert.equal(putData.user.brandName, 'UrbanFit Active');
    assert.equal(putData.user.gstNumber, '24ABCDE1234F1Z5');
    assert.equal(putData.user.defaultBufferSettings.packagingCostPerOrder, 14);
    assert.equal(putData.user.defaultBufferSettings.returnBufferPct, 18);
    assert.equal(putData.user.defaultBufferSettings.targetMarginPct, 24);

    // 8. PUT /api/auth/change-password validates current password and updates
    const badPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword123',
      }),
    });
    assert.equal(badPwRes.status, 400);

    const okPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'password123',
        newPassword: 'newpassword123',
      }),
    });
    assert.equal(okPwRes.status, 200);

    const reLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'newpassword123' }),
    });
    assert.equal(reLoginRes.status, 200);
  } finally {
    if (createdId) {
      await User.deleteOne({ _id: createdId });
    }
    await new Promise((resolve) => srv.close(resolve));
    await disconnectTestDB();
  }
});
