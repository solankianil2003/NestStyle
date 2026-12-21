# SellerDesk — Multi-Marketplace E-Commerce Seller ERP

A full-stack inventory, micro-packaging, daily order dispatch, return QC hold queue, expense tracking, and bank settlement reconciliation platform built for online sellers across **Meesho**, **Flipkart**, **Amazon**, and offline channels.

---

## Feature Overview

- **Executive Command Center (`/dashboard`):** True net business profit (without COGS double-counting), bank payouts received vs pending receivables, inventory valuation, GST/ITC/TDS summary, marketplace performance comparison, 14-day/period profit trend chart, actionable alerts, **Meesho & Marketplace Listing Price Simulator** (visual shipping optimization, zero-commission payouts, GST/ITC & return-loss adjusted break-even pricing), and 1-click CSV & **All-Reports ZIP** exports.
- **Purchase-Only Inventory & Date Ledger (`/inventory`):** Manage garment designs by wholesale cost, extra tag/packing cost, and Color × Size stock without manual SKU clutter. Add subsequent manufacturer lots and inspect chronological inward (+), dispatch (−), and return QC hold rows right inside each product's Date-Wise Ledger.
- **Micro-Packaging & Packing Recipes (`/inventory?tab=packaging`):** One-click Marketplace Starter Kit for polybags, inner PP bags, hang tags, nylon pins, thermal labels, and packing tape. Track weighted bundle-to-piece unit cost and define platform packing recipes that auto-deduct on order dispatch.
- **Return QC & Wash Queue (`/return-qc`):** Returned and RTO garments are held in inspection/wash queues instead of blindly returning to sellable stock. Staff/owners explicitly approve pieces via **Add to Stock**, **Move to Wash**, **Washed & Add to Stock**, or **Mark Damaged**.
- **30-Second Daily Orders & Returns (`/orders`):** Log daily product-wise order counts without mandatory AWB, Sub-Order ID, or customer fields. Automatic stock & packaging deduction with compensating rollback safety.
- **Expenses & Bank Settlements (`/expenses`):** Log supplier bills, packaging purchases, ads, transport, and GST Input Tax Credit (ITC), and reconcile marketplace NEFT payouts against unsettled delivered orders with full revert support.
- **Database Backup, Account Shift & Partner Access (`/settings`):** Export the complete shop database to a portable `.json` backup and restore/shift records into any SellerDesk account. Invite partners by email with instant **Read Only** vs **Allow Edit** permission toggles and multi-shop switching directly from the header profile menu.
- **Interactive Seller Guide (`/guide`) & Settings (`/settings`):** Plain-language onboarding guide, 11-language UI support, GSTIN state detection, global packaging/return buffer rules, workspace data reset, password management, and a built-in sandboxed Demo Seller login.
- **Multi-Language Support (11 Languages, Client-Side Lazy-Loaded):** Simple English (`en` default), Hinglish (`hinglish`), Hindi (`hi`), Gujarati (`gu`), Marathi (`mr`), Kannada (`kn`), Tamil (`ta`), Telugu (`te`), Bengali (`bn`), Punjabi (`pa`), and Malayalam (`ml`), with persisted selection under `localStorage` (`${storagePrefix}_lang`) and on-demand Indic Google Font loading.

---

## Tech Stack

- **Frontend (`/client`):** React 18, Vite, Tailwind CSS, React Router DOM, Axios, Lucide React icons.
- **Backend (`/server`):** Node.js, Express.js, Mongoose (MongoDB), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`, `cors`, `dotenv`.

---

## Local Setup

### 1. Backend (`/server`)

```bash
cd server
npm install
cp .env.example .env
# Edit .env and set MONGO_URI and a 24+ character JWT_SECRET
npm run seed    # Optional: pre-seed the demo sandbox workspace
npm run dev     # Starts API on http://localhost:5000
```

### 2. Frontend (`/client`)

```bash
cd client
npm install
cp .env.example .env
npm run dev     # Starts Vite dev server on http://localhost:5173
```

---

## Environment Variables

### Backend (`server/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | Express server listen port |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `MONGO_URI` | Yes | — | Primary MongoDB connection string |
| `TEST_MONGO_URI` | Tests only | — | Isolated MongoDB URI required by `npm test` (never shares `MONGO_URI`) |
| `JWT_SECRET` | Yes | — | Signing secret (minimum 24 characters enforced at startup) |
| `ALLOWED_ORIGINS` | Prod | `http://localhost:5173` (dev) | Comma-separated CORS allowlist (e.g., `https://yourapp.vercel.app`) |
| `DEMO_READ_ONLY` | No | `false` | Set `true` to block all write mutations on the shared demo account |
| `APP_NAME` | No | `SellerDesk` | White-label application name on server logs & defaults |
| `DEFAULT_BUSINESS_NAME` | No | `Demo Apparel Co.` | Default legal business name for new registrations & demo user |
| `DEFAULT_BRAND_NAME` | No | `UrbanFit` | Default brand name for new registrations & products |
| `DEMO_EMAIL` | No | `demo@sellerdesk.in` | Email identifier for the sandbox demo seller account |
| `DEMO_NAME` | No | `Rahul Verma` | Display name for the sandbox demo seller |
| `DEMO_GSTIN` | No | `24ABCDE1234F1Z5` | Sample placeholder GSTIN for the demo seller |

### Frontend (`client/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Prod | `""` (Vite proxy) | Deployed backend base URL (leave blank in local dev) |
| `VITE_APP_NAME` | No | `SellerDesk` | White-label application title |
| `VITE_APP_TAGLINE` | No | `E-Commerce Seller ERP` | Auth & header subtitle |
| `VITE_DEFAULT_BUSINESS_NAME` | No | `Demo Apparel Co.` | Default business name placeholder |
| `VITE_DEFAULT_BRAND_NAME` | No | `UrbanFit` | Default store/brand name placeholder |
| `VITE_SUPPORT_EMAIL` | No | `support@example.com` | Support contact placeholder |
| `VITE_CURRENCY_SYMBOL` | No | `₹` | Currency symbol |
| `VITE_STORAGE_PREFIX` | No | `sellerdesk` | `localStorage` key prefix |

---

## Deployment Guide (MongoDB Atlas + Render + Vercel)

1. **MongoDB Atlas:** Create a cluster and database user; copy the connection string into `MONGO_URI`.
2. **Backend on Render:** Import this repo using [render.yaml](render.yaml) (or create a Web Service pointing to `server/` with build `npm ci`, start `npm start`, health check `/api/health`). Set `MONGO_URI`, a strong `JWT_SECRET` (24+ chars), and `ALLOWED_ORIGINS` (your Vercel frontend URL).
3. **Frontend on Vercel:** Deploy the repo with `client` as root (or via root [vercel.json](vercel.json)), setting `VITE_API_URL` to your Render backend URL. Add the Vercel production URL to `ALLOWED_ORIGINS` on Render.

---

## Running Tests Safely

The backend test suite uses Node's built-in test runner (`node --test`) and refuses to run unless an **isolated** `TEST_MONGO_URI` is provided (it throws immediately if `TEST_MONGO_URI` is missing or matches `MONGO_URI`):

```bash
cd server
# Set TEST_MONGO_URI in server/.env or your shell first
npm test
```

Frontend lint & production build checks:

```bash
cd client
npm run lint
npm run build
```

---

## Multi-Language (i18n) Support

UI translations are strictly client-side under [`client/src/i18n/`](client/src/i18n/languages.js) so API payloads and MongoDB enum strings remain unchanged:

- `client/src/i18n/languages.js`: Language registry (`code`, `nativeLabel`, `englishLabel`, `hubNote`, `fontFamily`, `googleFontParam`).
- `client/src/i18n/locales/en.js`: Default Simple English source-of-truth locale (statically bundled).
- `client/src/i18n/locales/{hinglish,hi,gu,mr,kn,ta,te,bn,pa,ml}.js`: Lazy-loaded locale chunks.

To add another language, append its entry in `languages.js`, add `<code>.js` matching `locales/en.js` keys (keeping `{{var}}` placeholders intact), and add its dynamic `import()` mapping in `LanguageContext.jsx`.

---

## White-Label Customization

All brand names, taglines, default business/brand placeholders, currency symbol, and local storage keys are centralized in two files:

- Frontend: [`client/src/config/brand.js`](client/src/config/brand.js) (or via `VITE_*` environment variables)
- Backend: [`server/src/config/brand.js`](server/src/config/brand.js) (or via server environment variables)

API endpoints are documented in [`docs/API.md`](docs/API.md).

---

## License & Commercial Rights

**Copyright © 2026 Anil Solanki. All Rights Reserved.**

This project is distributed under a **Commercial Single-Buyer Source Code License** (see [`LICENSE`](LICENSE)).

- **Allowed:** Single-business deployment, white-label brand configuration, and private customization for your own store.
- **Strictly Prohibited:** Reselling, redistributing, uploading to public repositories, sharing on groups/channels, or deploying as a multi-client/SaaS product without written permission from **Anil Solanki**.

