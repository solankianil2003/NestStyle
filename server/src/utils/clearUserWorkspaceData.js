const mongoose = require('mongoose');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const StockMovement = require('../models/StockMovement');
const Order = require('../models/Order');
const ReturnHold = require('../models/ReturnHold');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const SupplierPayment = require('../models/SupplierPayment');

async function clearUserWorkspaceData(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error('Valid user ObjectId is required.');
  }

  const ownerId = new mongoose.Types.ObjectId(String(userId));
  const filter = { user: ownerId };

  const [
    productsRes,
    packagingRes,
    recipesRes,
    movementsRes,
    ordersRes,
    returnHoldsRes,
    expensesRes,
    settlementsRes,
    supplierPaymentsRes,
  ] = await Promise.all([
    Product.deleteMany(filter),
    PackagingItem.deleteMany(filter),
    PackingRecipe.deleteMany(filter),
    StockMovement.deleteMany(filter),
    Order.deleteMany(filter),
    ReturnHold.deleteMany(filter),
    Expense.deleteMany(filter),
    Settlement.deleteMany(filter),
    SupplierPayment.deleteMany(filter),
  ]);

  const deleted = {
    products: productsRes?.deletedCount || 0,
    packagingItems: packagingRes?.deletedCount || 0,
    packingRecipes: recipesRes?.deletedCount || 0,
    stockMovements: movementsRes?.deletedCount || 0,
    orders: ordersRes?.deletedCount || 0,
    returnHolds: returnHoldsRes?.deletedCount || 0,
    expenses: expensesRes?.deletedCount || 0,
    settlements: settlementsRes?.deletedCount || 0,
    supplierPayments: supplierPaymentsRes?.deletedCount || 0,
  };

  const totalDeleted = Object.values(deleted).reduce((sum, n) => sum + n, 0);
  return { ...deleted, totalDeleted };
}

module.exports = { clearUserWorkspaceData };
