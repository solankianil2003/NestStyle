const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectTestDB, disconnectTestDB } = require('./helpers/testDb');
const app = require('../src/app');
const brand = require('../src/config/brand');
const User = require('../src/models/User');
const WorkspacePartner = require('../src/models/WorkspacePartner');
const { clearUserWorkspaceData } = require('../src/utils/clearUserWorkspaceData');

test('Workspace API: backup export, account shift restore, partner read-only and allow-edit permissions', async () => {
  await connectTestDB();
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const ownerEmail = `owner_${suffix}@${brand.sampleEmailDomain}`;
  const partnerEmail = `partner_${suffix}@${brand.sampleEmailDomain}`;
  const shiftEmail = `shift_${suffix}@${brand.sampleEmailDomain}`;

  let ownerId = null;
  let partnerId = null;
  let shiftId = null;

  try {
    const regOwnerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Shop Owner',
        email: ownerEmail,
        password: 'password123',
        businessName: 'Main Garments',
        brandName: 'MainFit',
      }),
    });
    assert.equal(regOwnerRes.status, 201);
    const ownerAuth = await regOwnerRes.json();
    ownerId = ownerAuth.user.id;

    const regPartnerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Team Partner',
        email: partnerEmail,
        password: 'password123',
        businessName: 'Partner Own',
        brandName: 'PartnerBrand',
      }),
    });
    assert.equal(regPartnerRes.status, 201);
    const partnerAuth = await regPartnerRes.json();
    partnerId = partnerAuth.user.id;

    const regShiftRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Shift Account',
        email: shiftEmail,
        password: 'password123',
        businessName: 'New Target Co',
        brandName: 'NewFit',
      }),
    });
    assert.equal(regShiftRes.status, 201);
    const shiftAuth = await regShiftRes.json();
    shiftId = shiftAuth.user.id;

    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerAuth.token}`,
      },
      body: JSON.stringify({
        title: 'Cargo Track Pant',
        costPrice: 170,
        colorSizes: [{ color: 'Black', sizes: { M: 10, L: 15 } }],
      }),
    });
    assert.equal(prodRes.status, 201);

    const expRes = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerAuth.token}`,
      },
      body: JSON.stringify({
        title: 'Thermal Label Roll',
        category: 'Packaging Purchase',
        amount: 350,
      }),
    });
    assert.equal(expRes.status, 201);

    const backupRes = await fetch(`${baseUrl}/api/workspace/backup`, {
      headers: { Authorization: `Bearer ${ownerAuth.token}` },
    });
    assert.equal(backupRes.status, 200);
    const backupJson = await backupRes.json();
    assert.equal(backupJson.format, 'sellerdesk-backup');
    assert.equal(backupJson.data.products.length, 1);
    assert.equal(backupJson.data.expenses.length, 1);

    const restoreRes = await fetch(`${baseUrl}/api/workspace/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${shiftAuth.token}`,
      },
      body: JSON.stringify({
        backup: backupJson,
        mode: 'replace',
        applyProfileSettings: true,
      }),
    });
    assert.equal(restoreRes.status, 200);
    const restoreData = await restoreRes.json();
    assert.equal(restoreData.ok, true);
    assert.equal(restoreData.importedCounts.products, 1);
    assert.equal(restoreData.importedCounts.expenses, 1);
    assert.equal(restoreData.user.brandName, 'MainFit');

    const shiftProdsRes = await fetch(`${baseUrl}/api/products`, {
      headers: { Authorization: `Bearer ${shiftAuth.token}` },
    });
    assert.equal(shiftProdsRes.status, 200);
    const shiftProds = await shiftProdsRes.json();
    assert.equal(shiftProds.products.length, 1);
    assert.notEqual(String(shiftProds.products[0]._id), String(backupJson.data.products[0]._id));

    const connectRes = await fetch(`${baseUrl}/api/workspace/partners`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerAuth.token}`,
      },
      body: JSON.stringify({
        email: partnerEmail,
        permission: 'read',
      }),
    });
    assert.equal(connectRes.status, 201);
    const connectData = await connectRes.json();
    const partnershipId = connectData.partner.id;
    assert.equal(connectData.partner.permission, 'read');

    const partnerMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
    });
    assert.equal(partnerMeRes.status, 200);
    const partnerMe = await partnerMeRes.json();
    assert.equal(partnerMe.workspaceRole, 'partner-read');
    assert.equal(partnerMe.canEditWorkspace, false);
    assert.equal(partnerMe.sharedWorkspaces.length, 1);

    const partnerDashRes = await fetch(`${baseUrl}/api/dashboard/overview?period=all`, {
      headers: {
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
    });
    assert.equal(partnerDashRes.status, 200);

    const blockedExpRes = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
      body: JSON.stringify({ title: 'Should Fail', category: 'Other', amount: 10 }),
    });
    assert.equal(blockedExpRes.status, 403);

    const blockedBackupRes = await fetch(`${baseUrl}/api/workspace/backup`, {
      headers: {
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
    });
    assert.equal(blockedBackupRes.status, 403);

    const toggleRes = await fetch(`${baseUrl}/api/workspace/partners/${partnershipId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerAuth.token}`,
      },
      body: JSON.stringify({ permission: 'edit' }),
    });
    assert.equal(toggleRes.status, 200);
    const toggleData = await toggleRes.json();
    assert.equal(toggleData.partner.permission, 'edit');

    const partnerExpRes = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
      body: JSON.stringify({ title: 'Partner Logged Tape', category: 'Other', amount: 90 }),
    });
    assert.equal(partnerExpRes.status, 201);

    const blockedOwnerProfileRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
      body: JSON.stringify({ businessName: 'Hijacked' }),
    });
    assert.equal(blockedOwnerProfileRes.status, 403);

    const revokeRes = await fetch(`${baseUrl}/api/workspace/partners/${partnershipId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerAuth.token}` },
    });
    assert.equal(revokeRes.status, 200);

    const revokedCheckRes = await fetch(`${baseUrl}/api/dashboard/overview?period=all`, {
      headers: {
        Authorization: `Bearer ${partnerAuth.token}`,
        'X-Workspace-Id': ownerId,
      },
    });
    assert.equal(revokedCheckRes.status, 403);
    const revokedJson = await revokedCheckRes.json();
    assert.equal(revokedJson.code, 'WORKSPACE_ACCESS_REVOKED');
  } finally {
    if (ownerId) {
      await clearUserWorkspaceData(ownerId);
      await WorkspacePartner.deleteMany({ owner: ownerId });
      await User.deleteOne({ _id: ownerId });
    }
    if (partnerId) {
      await clearUserWorkspaceData(partnerId);
      await User.deleteOne({ _id: partnerId });
    }
    if (shiftId) {
      await clearUserWorkspaceData(shiftId);
      await User.deleteOne({ _id: shiftId });
    }
    await new Promise((resolve) => srv.close(resolve));
    await disconnectTestDB();
  }
});
