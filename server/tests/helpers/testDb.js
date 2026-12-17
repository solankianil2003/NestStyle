require('dotenv').config();
process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const { connectDB } = require('../../src/config/db');

function normalizeUri(uri) {
  return String(uri || '').trim().replace(/\/+$/, '');
}

/**
 * Connects strictly to an isolated TEST_MONGO_URI database.
 * Refuses to run if TEST_MONGO_URI is missing or matches MONGO_URI.
 */
async function connectTestDB() {
  const testUri = String(process.env.TEST_MONGO_URI || '').trim();
  const liveUri = String(process.env.MONGO_URI || '').trim();

  if (!testUri) {
    throw new Error(
      'Refusing to run tests: TEST_MONGO_URI environment variable is not set. Never run tests against live MONGO_URI.'
    );
  }

  if (liveUri && normalizeUri(testUri) === normalizeUri(liveUri)) {
    throw new Error(
      'Refusing to run tests: TEST_MONGO_URI must be different from MONGO_URI so live data cannot be modified.'
    );
  }

  process.env.MONGO_URI = testUri;
  return connectDB(testUri);
}

async function disconnectTestDB() {
  await mongoose.disconnect();
}

module.exports = { connectTestDB, disconnectTestDB };
