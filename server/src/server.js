require('dotenv').config();
const { validateJwtConfig } = require('./middleware/auth');

validateJwtConfig();

const app = require('./app');
const brand = require('./config/brand');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`${brand.appName} API running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to connect to MongoDB:', err.message);
      process.exit(1);
    });
}

module.exports = app;
