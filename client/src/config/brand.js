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
  androidAppUrl:
    env.VITE_ANDROID_APP_URL ||
    'https://github.com/solankianil2003/NestStyle-IN-APP/releases/download/v1.0.2/NestStyle.apk',
  iosAppUrl: env.VITE_IOS_APP_URL || '',
  appPackageId: env.VITE_APP_PACKAGE_ID || 'com.neststyle.seller',
  appVersion: env.VITE_APP_VERSION || '1.0.2',
  appLinksStorageKey: `${storagePrefix}_app_download_links`,
};

export default brand;
