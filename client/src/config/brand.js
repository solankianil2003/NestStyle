const env = import.meta.env || {};

const storagePrefix = env.VITE_STORAGE_PREFIX || 'sellerdesk';

const brand = {
  appName: env.VITE_APP_NAME || 'SellerDesk',
  appTagline: env.VITE_APP_TAGLINE || 'E-Commerce Seller ERP',
  defaultBusinessName: env.VITE_DEFAULT_BUSINESS_NAME || 'Demo Apparel Co.',
  defaultBrandName: env.VITE_DEFAULT_BRAND_NAME || 'UrbanFit',
  supportEmail: env.VITE_SUPPORT_EMAIL || 'support@example.com',
  currencySymbol: env.VITE_CURRENCY_SYMBOL || '₹',
  storagePrefix,
  tokenStorageKey: `${storagePrefix}_auth_token`,
  sidebarStorageKey: `${storagePrefix}_sidebar_collapsed`,
  langStorageKey: `${storagePrefix}_lang`,
  marketplaces: ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'],
  sampleOwnerName: 'Rahul Verma',
  sampleEmail: 'owner@example.com',
  demoEmail: env.VITE_DEMO_EMAIL || 'demo@sellerdesk.in',
  sampleGstin: '24ABCDE1234F1Z5',
};

export default brand;
