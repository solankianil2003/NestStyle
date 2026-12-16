const mongoose = require('mongoose');

let cachedPromise = null;

/**
 * Connect to MongoDB using MONGO_URI (safe for both local server and Vercel serverless cold starts).
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not configured in environment variables');
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (mongoose.connection.readyState === 0) {
    cachedPromise = null;
  }
  if (!cachedPromise) {
    cachedPromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 10000,
      })
      .then((m) => m.connection)
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}

module.exports = { connectDB };
