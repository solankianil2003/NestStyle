const appName = process.env.APP_NAME || 'SellerDesk';
const csvSlug = String(process.env.CSV_PREFIX || appName)
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

module.exports = {
  appName,
  appTagline: process.env.APP_TAGLINE || 'E-Commerce Seller ERP',
  serviceSlug: process.env.SERVICE_SLUG || `${csvSlug || 'sellerdesk'}-api`,
  csvPrefix: csvSlug || 'sellerdesk',
  defaultBusinessName: process.env.DEFAULT_BUSINESS_NAME || 'Demo Apparel Co.',
  defaultBrandName: process.env.DEFAULT_BRAND_NAME || 'UrbanFit',
  demoEmail: process.env.DEMO_EMAIL || 'demo@sellerdesk.in',
  demoName: process.env.DEMO_NAME || 'Rahul Verma',
  demoGstin: process.env.DEMO_GSTIN || '24ABCDE1234F1Z5',
  sampleEmailDomain: process.env.SAMPLE_EMAIL_DOMAIN || 'example.com',
};
