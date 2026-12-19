# SellerDesk API Reference

Base URL: `http://localhost:5000` (local) or your deployed backend URL.

All protected endpoints require:
```http
Authorization: Bearer <jwt_token>
```
Optional header when a connected partner switches into a shared shop:
```http
X-Workspace-Id: <owner_user_id>
```
Every resource query and mutation is scoped strictly to `req.user._id`. Read-only partners (`partner-read`) are blocked from `POST`/`PUT`/`PATCH`/`DELETE` mutations except leaving the shared workspace. Demo accounts (`isDemo: true`) are sandboxed against profile edits, password updates, and `DELETE` requests (and optionally all writes when `DEMO_READ_ONLY=true`).

---

## Health

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ ok: true, service, dbConnected }`. |

---

## Authentication & Profile (`/api/auth`)

| Method | Endpoint | Auth | Key Request Body / Params |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, businessName?, brandName?, gstNumber? }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` |
| `POST` | `/api/auth/demo` | Public | No body required; seeds sample workspace on first call and signs into demo sandbox account. |
| `GET` | `/api/auth/me` | JWT | Returns `{ user }`. |
| `PUT` | `/api/auth/profile` | JWT | `{ name?, businessName?, brandName?, gstNumber?, defaultBufferSettings?: { packagingCostPerOrder, returnBufferPct, targetMarginPct } }` (disabled on demo account). |
| `PUT` | `/api/auth/change-password` | JWT | `{ currentPassword, newPassword }` (min 8 chars; disabled on demo account). |
| `POST` | `/api/auth/reset-workspace` | JWT (Owner) | `{ confirmationText: "RESET" }`. Clears business collections while preserving the owner login account (disabled on demo account). |

---

## Products & Manufacturer Lots (`/api/products`)

| Method | Endpoint | Auth | Key Request Body / Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | JWT | Query: `search?`, `includeLedger?`. Returns `{ products, summary }`. |
| `GET` | `/api/products/:id/ledger` | JWT | Returns chronological Date-Wise Stock & Order Ledger `{ product, ledger }`. |
| `POST` | `/api/products` | JWT | `{ title, brand?, category?, hsnCode?, gstPct?, supplierName?, extraTagPackingCost?, costPrice?, colorSizes?, variants?, matrix?, purchaseDate? }`. Auto-generates SKUs when omitted. |
| `POST` | `/api/products/:id/lots` | JWT | `{ lotDate?, supplierName?, costPrice?, colorSizes: [{ color, sizes }] }`. Increments variant stock and logs `Manufacturer Inward` movement. |
| `PUT` | `/api/products/:id` | JWT | Updates design details, costs, or color/size variants. |
| `PATCH` | `/api/products/:id/variants/:variantId/stock` | JWT | `{ delta, reason?, unitCost? }`. Rejects negative final stock. |
| `DELETE` | `/api/products/:id` | JWT | Deletes design product. |

---

## Micro-Packaging & Consumables (`/api/packaging`)

| Method | Endpoint | Auth | Key Request Body / Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/packaging` | JWT | Query: `category?`, `platform?`, `search?`. Returns `{ items, summary }`. |
| `POST` | `/api/packaging/starter-kit` | JWT | Idempotently inserts 11 common marketplace packaging consumables. |
| `POST` | `/api/packaging` | JWT | `{ name, category, platform?, unit?, currentStock?, lowStockThreshold?, lastBundleCost?, lastBundleQty?, costPerUnit?, notes? }`. |
| `PUT` | `/api/packaging/:id` | JWT | Updates packaging item properties. |
| `PATCH` | `/api/packaging/:id/stock` | JWT | Bundle purchase `{ bundleQty, bundleCost, reason? }` (weighted unit cost) OR wastage/adjustment `{ delta, changeType?, reason? }`. |
| `DELETE` | `/api/packaging/:id` | JWT | Deletes packaging item. |

---

## Platform Packing Recipes (`/api/packing-recipes`)

| Method | Endpoint | Auth | Key Request Body / Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/packing-recipes` | JWT | Populates `items.packagingItem` and calculates `totalPackagingCostPerOrder`. |
| `POST` | `/api/packing-recipes` | JWT | `{ platform, name, isDefaultForPlatform?, items: [{ packagingItem, quantityPerOrder }] }`. |
| `PUT` | `/api/packing-recipes/:id` | JWT | Updates recipe name, default flag, or items. |
| `DELETE` | `/api/packing-recipes/:id` | JWT | Deletes packing recipe. |

---

## Stock Movements (`/api/stock-movements`)

| Method | Endpoint | Auth | Key Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/stock-movements` | JWT | `itemType?`, `changeType?`, `limit?`. Returns audit trail entries newest first. |

---

## Orders, Daily Dispatch & Daily Returns (`/api/orders`)

| Method | Endpoint | Auth | Key Request Body / Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/orders` | JWT | Query: `platform?`, `status?`, `search?`, `from?`, `to?`. Returns `{ orders, summary }`. |
| `POST` | `/api/orders/daily-dispatch` | JWT | `{ platform, orderDate?, packingRecipeId?, items: [{ productId, variantId, quantity, expectedPayoutPerUnit?, gstPct? }], notes? }`. Atomic stock & packaging deduction with rollback safety. |
| `POST` | `/api/orders/daily-return` | JWT | `{ platform, returnDate?, returnType: "RTO" \| "Customer Return", penaltyFeePerUnit?, items: [{ productId, variantId, qty, initialCondition?: "Pending QC" \| "Needs Wash" \| "Damaged" }], notes? }`. Never auto-restocks; creates `ReturnHold` queue records. |
| `POST` | `/api/orders` | JWT | Single order creation with optional `orderNumber`, `status`, `items`, `packingRecipeId`, `customPackaging`, `sellingPrice`, `expectedSettlement`, `gstAmount`. |
| `PATCH` | `/api/orders/:id/status` | JWT | `{ status, returnPenaltyFee?, actualSettlement?, notes? }`. Transitions to RTO/Customer Return create `ReturnHold` items instead of auto-restocking. |
| `DELETE` | `/api/orders/:id` | JWT | Deletes order and restores deducted garment stock when applicable. |

---

## Return QC & Wash Queue (`/api/return-holds`)

| Method | Endpoint | Auth | Key Request Body / Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/return-holds` | JWT | Query: `status?` (`ACTIVE` \| `Pending QC` \| `Needs Wash` \| `Restocked` \| `Damaged`), `platform?`, `search?`. |
| `PATCH` | `/api/return-holds/:id/resolve` | JWT | `{ action: "ADD_TO_STOCK" \| "MOVE_TO_WASH" \| "WASHED_ADD_TO_STOCK" \| "MARK_DAMAGED", qty?, notes? }`. |

---

## Expenses & Purchase Bills (`/api/expenses`)

| Method | Endpoint | Auth | Key Request Body / Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/expenses` | JWT | Query: `category?`, `platform?`, `search?`, `from?`, `to?`. Returns `{ expenses, summary }`. |
| `POST` | `/api/expenses` | JWT | `{ title, category, platform?, amount, gstInputCredit?, vendorName?, invoiceNumber?, paymentMode?, expenseDate?, notes? }`. |
| `PUT` | `/api/expenses/:id` | JWT | Updates expense/bill fields. |
| `DELETE` | `/api/expenses/:id` | JWT | Deletes expense/bill record. |

---

## Bank Settlements (`/api/settlements`)

| Method | Endpoint | Auth | Key Request Body / Query Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/settlements` | JWT | Returns `{ settlements, summary }` including `totalBankReceived` and `pendingReceivable`. |
| `GET` | `/api/settlements/unsettled-orders` | JWT | Query: `platform?`. Lists unsettled non-cancelled orders ready for reconciliation. |
| `POST` | `/api/settlements` | JWT | `{ platform, settlementRef, settlementDate?, totalAmount, tdsDeducted?, adsOrPenaltyDeduction?, linkedOrders: [{ orderId, settledAmount }], notes? }`. |
| `DELETE` | `/api/settlements/:id` | JWT | Deletes payout record and reverts linked orders back to `Unsettled`. |

---

## Dashboard Analytics & CSV Exports (`/api/dashboard`)

| Method | Endpoint | Auth | Key Query / Path Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/overview` | JWT | Query: `period?` (`7d` \| `30d` \| `90d` \| `all`). Returns net profit, cashflow, inventory valuation, platform breakdown, trend series, alerts, and calculator defaults. |
| `GET` | `/api/dashboard/export/:type` | JWT | Path `type`: `orders` \| `inventory` \| `packaging` \| `expenses` \| `settlements`. Streams formula-injection-hardened CSV (`text/csv`). |

---

## Workspace Backup, Restore & Partner Access (`/api/workspace`)

| Method | Endpoint | Auth | Key Request Body / Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/workspace/summary` | JWT | Returns `{ counts, partners, sharedWithMe, workspaceRole, canEditWorkspace }`. |
| `GET` | `/api/workspace/backup` | JWT | Exports complete portable `.json` backup (`sellerdesk-backup`, `version: 1`) of products, packaging, recipes, orders, return holds, expenses, settlements, stock movements, and settings. |
| `POST` | `/api/workspace/restore` | JWT (Owner) | `{ backup, mode?: "replace" \| "merge", applyProfileSettings?: boolean }`. Validates schema and restores records with clean ObjectId remapping. |
| `POST` | `/api/workspace/partners` | JWT (Owner) | `{ email, permission?: "read" \| "edit", note? }`. Connects a partner email (works even before partner signs up). |
| `PATCH` | `/api/workspace/partners/:id` | JWT (Owner) | `{ permission: "read" \| "edit", note? }`. Toggles partner `Read Only` vs `Allow Edit` access. |
| `DELETE` | `/api/workspace/partners/:id` | JWT (Owner) | Revokes connected partner access. |
| `DELETE` | `/api/workspace/leave/:ownerId` | JWT | Disconnects the signed-in partner from an owner's shared shop. |
