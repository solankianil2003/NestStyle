const mongoose = require('mongoose');

mongoose.set('bufferCommands', false);

let cachedPromise = null;
let dbWarningLogged = false;

/**
 * Connect to MongoDB using MONGO_URI when configured, or fall back gracefully to in-memory mode.
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    if (!dbWarningLogged) {
      console.warn('[AI Studio] MONGO_URI not set — running with in-memory data store');
      dbWarningLogged = true;
    }
    return null;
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
        serverSelectionTimeoutMS: 5000,
      })
      .then((m) => m.connection)
      .catch((err) => {
        cachedPromise = null;
        if (process.env.NODE_ENV === 'test') {
          throw err;
        }
        console.warn('MongoDB not connected — running with in-memory data store:', err.message);
        return null;
      });
  }
  return cachedPromise;
}

module.exports = { connectDB };
