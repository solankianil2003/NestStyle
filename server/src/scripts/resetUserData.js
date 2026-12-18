require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const { clearUserWorkspaceData } = require('../utils/clearUserWorkspaceData');

function parseUserIdArg() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('--userId=')) {
      return args[i].slice('--userId='.length).trim();
    }
    if ((args[i] === '--userId' || args[i] === '-u') && args[i + 1]) {
      return String(args[i + 1]).trim();
    }
  }
  return String(process.env.TARGET_USER_ID || '').trim();
}

async function run() {
  const userId = parseUserIdArg();
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error('Provide a valid MongoDB user ID using --userId=<id>');
  }

  const conn = await connectDB();
  if (!conn) {
    throw new Error('MONGO_URI is not configured or database is unreachable.');
  }

  const user = await User.findById(userId).select('name email businessName');
  if (!user) {
    throw new Error(`No user account found with ID ${userId}`);
  }

  const deleted = await clearUserWorkspaceData(user._id);
  console.log(
    JSON.stringify(
      {
        ok: true,
        preservedUser: {
          id: String(user._id),
          email: user.email,
          businessName: user.businessName,
        },
        deleted,
      },
      null,
      2
    )
  );
}

run()
  .catch((err) => {
    console.error('Reset failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
