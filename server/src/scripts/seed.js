require('dotenv').config();
const mongoose = require('mongoose');
const brand = require('../config/brand');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const { seedDemoWorkspace } = require('../utils/seedDemoData');

async function runSeed() {
  const force = process.argv.includes('--force');
  await connectDB();

  let user = await User.findOne({ email: brand.demoEmail });
  if (!user) {
    user = await User.create({
      name: brand.demoName,
      email: brand.demoEmail,
      password: `demo_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      businessName: brand.defaultBusinessName,
      brandName: brand.defaultBrandName,
      gstNumber: brand.demoGstin,
      isDemo: true,
      defaultBufferSettings: {
        packagingCostPerOrder: 7.5,
        returnBufferPct: 12,
        targetMarginPct: 20,
      },
    });
  } else if (!user.isDemo) {
    user.isDemo = true;
    await user.save();
  }

  const result = await seedDemoWorkspace(user, { force });
  if (result.seeded) {
    console.log(`Seeded ${brand.appName} demo workspace for ${brand.demoEmail}`);
  } else {
    console.log(
      `Demo workspace already populated for ${brand.demoEmail}. Pass --force to reset.`
    );
  }
}

runSeed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
