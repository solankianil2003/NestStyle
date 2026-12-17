require('dotenv').config();
const { validateJwtConfig } = require('./middleware/auth');

validateJwtConfig();

const app = require('./app');
const brand = require('./config/brand');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

if (require.main === module) {
  connectDB()
    .catch((err) => {
      console.warn('MongoDB unavailable — continuing with in-memory data store:', err.message);
      return null;
    })
    .finally(() => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`${brand.appName} running on http://0.0.0.0:${PORT}`);
      });
    });
}

module.exports = app;
