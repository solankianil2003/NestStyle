const brand = require('../config/brand');
const Product = require('../models/Product');
const PackagingItem = require('../models/PackagingItem');
const PackingRecipe = require('../models/PackingRecipe');
const Order = require('../models/Order');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const ReturnHold = require('../models/ReturnHold');
const StockMovement = require('../models/StockMovement');

/**
 * Seeds a realistic, neutral demo workspace for a seller user (used by POST /api/auth/demo and CLI seed).
 */
async function seedDemoWorkspace(user, options = {}) {
  const force = Boolean(options.force);
  const existingHolds = await ReturnHold.countDocuments({ user: user._id });
  if (existingHolds > 0 && !force) {
    return { seeded: false };
  }

  await Promise.all([
    Product.deleteMany({ user: user._id }),
    PackagingItem.deleteMany({ user: user._id }),
    PackingRecipe.deleteMany({ user: user._id }),
    Order.deleteMany({ user: user._id }),
    Expense.deleteMany({ user: user._id }),
    Settlement.deleteMany({ user: user._id }),
    StockMovement.deleteMany({ user: user._id }),
    ReturnHold.deleteMany({ user: user._id }),
  ]);

  const activeBrand = user.brandName || brand.defaultBrandName;

  const trackPant = await Product.create({
    user: user._id,
    title: '4-Way Lycra Track Pant',
    brand: activeBrand,
    category: 'Track Pants',
    hsnCode: '6103',
    gstPct: 5,
    supplierName: 'Apparel Mills Co.',
    extraTagPackingCost: 7.5,
    variants: [
      { sku: 'UF-TP-BLK-M', color: 'Black', size: 'M', costPrice: 170, stock: 42, lowStockThreshold: 8 },
      { sku: 'UF-TP-BLK-L', color: 'Black', size: 'L', costPrice: 170, stock: 64, lowStockThreshold: 10 },
      { sku: 'UF-TP-NVY-XL', color: 'Navy', size: 'XL', costPrice: 170, stock: 58, lowStockThreshold: 10 },
      { sku: 'UF-TP-GRY-XXL', color: 'Grey', size: 'XXL', costPrice: 170, stock: 22, lowStockThreshold: 8 },
    ],
  });

  const [mBag, fBag, aBag, ppBag, hangTag, label4x6, thankCard, tapeRoll] =
    await PackagingItem.insertMany([
      {
        user: user._id,
        name: 'Meesho Courier Polybag (10x12)',
        category: 'Platform Polybag',
        platform: 'Meesho',
        unit: 'pcs',
        currentStock: 32,
        lowStockThreshold: 100,
        lastBundleCost: 480,
        lastBundleQty: 200,
        costPerUnit: 2.4,
      },
      {
        user: user._id,
        name: 'Flipkart Courier Polybag (10x12)',
        category: 'Platform Polybag',
        platform: 'Flipkart',
        unit: 'pcs',
        currentStock: 420,
        lowStockThreshold: 100,
        lastBundleCost: 520,
        lastBundleQty: 200,
        costPerUnit: 2.6,
      },
      {
        user: user._id,
        name: 'Amazon Easy Ship Polybag',
        category: 'Platform Polybag',
        platform: 'Amazon',
        unit: 'pcs',
        currentStock: 310,
        lowStockThreshold: 100,
        lastBundleCost: 600,
        lastBundleQty: 200,
        costPerUnit: 3.0,
      },
      {
        user: user._id,
        name: 'Inner Transparent PP Bag (10x14)',
        category: 'Garment Cover',
        platform: 'All',
        unit: 'pcs',
        currentStock: 650,
        lowStockThreshold: 150,
        lastBundleCost: 600,
        lastBundleQty: 500,
        costPerUnit: 1.2,
      },
      {
        user: user._id,
        name: 'Brand Hang Tag & Nylon Pin',
        category: 'Tags & Labels',
        platform: 'All',
        unit: 'pcs',
        currentStock: 540,
        lowStockThreshold: 200,
        lastBundleCost: 900,
        lastBundleQty: 500,
        costPerUnit: 1.8,
      },
      {
        user: user._id,
        name: 'Thermal 4x6 Shipping Label',
        category: 'Tape & Stickers',
        platform: 'All',
        unit: 'pcs',
        currentStock: 85,
        lowStockThreshold: 150,
        lastBundleCost: 450,
        lastBundleQty: 500,
        costPerUnit: 0.9,
      },
      {
        user: user._id,
        name: 'Thank-You Insert Card',
        category: 'Inserts & Cards',
        platform: 'All',
        unit: 'pcs',
        currentStock: 480,
        lowStockThreshold: 150,
        lastBundleCost: 550,
        lastBundleQty: 500,
        costPerUnit: 1.1,
      },
      {
        user: user._id,
        name: 'BOPP Packing Tape Roll (65m)',
        category: 'Tape & Stickers',
        platform: 'All',
        unit: 'rolls',
        currentStock: 12,
        lowStockThreshold: 5,
        lastBundleCost: 420,
        lastBundleQty: 12,
        costPerUnit: 35,
      },
    ]);

  const [meeshoRecipe, flipkartRecipe] = await PackingRecipe.insertMany([
    {
      user: user._id,
      platform: 'Meesho',
      name: 'Meesho Default Single Parcel',
      isDefaultForPlatform: true,
      items: [
        { packagingItem: mBag._id, quantityPerOrder: 1 },
        { packagingItem: ppBag._id, quantityPerOrder: 1 },
        { packagingItem: hangTag._id, quantityPerOrder: 1 },
        { packagingItem: label4x6._id, quantityPerOrder: 1 },
        { packagingItem: thankCard._id, quantityPerOrder: 1 },
      ],
    },
    {
      user: user._id,
      platform: 'Flipkart',
      name: 'Flipkart Standard Apparel Kit',
      isDefaultForPlatform: true,
      items: [
        { packagingItem: fBag._id, quantityPerOrder: 1 },
        { packagingItem: ppBag._id, quantityPerOrder: 1 },
        { packagingItem: hangTag._id, quantityPerOrder: 1 },
        { packagingItem: label4x6._id, quantityPerOrder: 1 },
        { packagingItem: thankCard._id, quantityPerOrder: 1 },
      ],
    },
    {
      user: user._id,
      platform: 'Amazon',
      name: 'Amazon Easy Ship Kit',
      isDefaultForPlatform: true,
      items: [
        { packagingItem: aBag._id, quantityPerOrder: 1 },
        { packagingItem: ppBag._id, quantityPerOrder: 1 },
        { packagingItem: hangTag._id, quantityPerOrder: 1 },
        { packagingItem: label4x6._id, quantityPerOrder: 1 },
        { packagingItem: thankCard._id, quantityPerOrder: 1 },
      ],
    },
  ]);

  const today = new Date();
  const d1 = new Date(today);
  d1.setDate(today.getDate() - 4);
  const d2 = new Date(today);
  d2.setDate(today.getDate() - 2);
  const d3 = new Date(today);
  d3.setDate(today.getDate() - 1);

  const vL = trackPant.variants[1];
  const vXL = trackPant.variants[2];

  const [meeshoOrder, flipkartOrder, returnOrder] = await Order.insertMany([
    {
      user: user._id,
      orderNumber: 'MEE-DEMO-01',
      entryMode: 'daily-dispatch',
      platform: 'Meesho',
      orderDate: d1,
      items: [
        {
          product: trackPant._id,
          variantId: vL._id,
          sku: vL.sku,
          productTitle: trackPant.title,
          color: vL.color,
          size: vL.size,
          quantity: 10,
          unitCostAtSale: 170,
        },
      ],
      packingRecipe: meeshoRecipe._id,
      consumedPackaging: [
        { packagingItem: mBag._id, name: mBag.name, quantity: 10, unitCostAtSale: 2.4 },
        { packagingItem: ppBag._id, name: ppBag.name, quantity: 10, unitCostAtSale: 1.2 },
        { packagingItem: hangTag._id, name: hangTag.name, quantity: 10, unitCostAtSale: 1.8 },
        { packagingItem: label4x6._id, name: label4x6.name, quantity: 10, unitCostAtSale: 0.9 },
        { packagingItem: thankCard._id, name: thankCard.name, quantity: 10, unitCostAtSale: 1.1 },
      ],
      financials: {
        sellingPrice: 0,
        expectedSettlement: 0,
        actualSettlement: 0,
        gstAmount: 0,
        productCostTotal: 1700,
        packagingCostTotal: 74,
        returnPenaltyFee: 0,
        netProfit: 0,
      },
      status: 'Delivered',
      stockDeducted: true,
      settlementStatus: 'Unsettled',
    },
    {
      user: user._id,
      orderNumber: 'FLK-DEMO-02',
      entryMode: 'daily-dispatch',
      platform: 'Flipkart',
      orderDate: d2,
      items: [
        {
          product: trackPant._id,
          variantId: vXL._id,
          sku: vXL.sku,
          productTitle: trackPant.title,
          color: vXL.color,
          size: vXL.size,
          quantity: 6,
          unitCostAtSale: 170,
        },
      ],
      packingRecipe: flipkartRecipe._id,
      consumedPackaging: [
        { packagingItem: fBag._id, name: fBag.name, quantity: 6, unitCostAtSale: 2.6 },
        { packagingItem: ppBag._id, name: ppBag.name, quantity: 6, unitCostAtSale: 1.2 },
        { packagingItem: hangTag._id, name: hangTag.name, quantity: 6, unitCostAtSale: 1.8 },
        { packagingItem: label4x6._id, name: label4x6.name, quantity: 6, unitCostAtSale: 0.9 },
        { packagingItem: thankCard._id, name: thankCard.name, quantity: 6, unitCostAtSale: 1.1 },
      ],
      financials: {
        sellingPrice: 0,
        expectedSettlement: 0,
        actualSettlement: 0,
        gstAmount: 0,
        productCostTotal: 1020,
        packagingCostTotal: 45.6,
        returnPenaltyFee: 0,
        netProfit: 0,
      },
      status: 'Delivered',
      stockDeducted: true,
      settlementStatus: 'Unsettled',
    },
    {
      user: user._id,
      orderNumber: 'RET-MEE-DEMO-03',
      entryMode: 'daily-return',
      platform: 'Meesho',
      orderDate: d3,
      items: [
        {
          product: trackPant._id,
          variantId: vL._id,
          sku: vL.sku,
          productTitle: trackPant.title,
          color: vL.color,
          size: vL.size,
          quantity: 2,
          unitCostAtSale: 170,
        },
      ],
      financials: {
        sellingPrice: 0,
        expectedSettlement: 0,
        actualSettlement: 0,
        gstAmount: 0,
        productCostTotal: 340,
        packagingCostTotal: 14.8,
        returnPenaltyFee: 0,
        netProfit: 0,
      },
      status: 'Customer Return',
      stockDeducted: true,
      returnRestocked: false,
      settlementStatus: 'Unsettled',
    },
  ]);

  await ReturnHold.insertMany([
    {
      user: user._id,
      product: trackPant._id,
      variantId: vL._id,
      order: returnOrder._id,
      orderNumber: returnOrder.orderNumber,
      platform: 'Meesho',
      returnType: 'Customer Return',
      returnDate: d3,
      productTitle: trackPant.title,
      sku: vL.sku,
      color: vL.color,
      size: vL.size,
      qty: 2,
      remainingQty: 2,
      unitCost: 170,
      status: 'Pending QC',
      notes: 'Dusty hem — needs inspection before restock',
    },
    {
      user: user._id,
      product: trackPant._id,
      variantId: vXL._id,
      orderNumber: 'RET-FLK-DEMO-04',
      platform: 'Flipkart',
      returnType: 'RTO',
      returnDate: today,
      productTitle: trackPant.title,
      sku: vXL.sku,
      color: vXL.color,
      size: vXL.size,
      qty: 1,
      remainingQty: 1,
      unitCost: 170,
      status: 'Needs Wash',
      notes: 'Outer pouch torn, light dust on cuff',
    },
  ]);

  await Expense.insertMany([
    {
      user: user._id,
      title: 'Lycra Track Pant Lot (186 pcs)',
      category: 'Garment Purchase',
      platform: 'All',
      amount: 12495,
      gstInputCredit: 595,
      vendorName: 'Apparel Mills Co.',
      invoiceNumber: 'INV-882',
      paymentMode: 'Bank Transfer',
      expenseDate: d1,
    },
    {
      user: user._id,
      title: 'Meesho Polybags 10x12 (500 pcs)',
      category: 'Packaging Purchase',
      platform: 'Meesho',
      amount: 1200,
      gstInputCredit: 180,
      vendorName: 'PrimePack Solutions',
      invoiceNumber: 'PK-214',
      paymentMode: 'UPI',
      expenseDate: d2,
    },
    {
      user: user._id,
      title: 'Local Tempo Transport (Lot Pickup)',
      category: 'Shipping & Transport',
      platform: 'All',
      amount: 450,
      gstInputCredit: 0,
      vendorName: 'City Cargo',
      invoiceNumber: 'TR-44',
      paymentMode: 'Cash',
      expenseDate: d2,
    },
    {
      user: user._id,
      title: 'Stationery Label Prints & Tape Roll',
      category: 'Packaging Purchase',
      platform: 'All',
      amount: 180,
      gstInputCredit: 0,
      vendorName: 'Metro Stationery',
      invoiceNumber: 'ST-09',
      paymentMode: 'UPI',
      expenseDate: d3,
    },
  ]);

  await Settlement.insertMany([
    {
      user: user._id,
      platform: 'Meesho',
      settlementRef: 'UTR-HDFC263509184',
      settlementDate: d2,
      totalAmount: 3150,
      tdsDeducted: 32,
      adsOrPenaltyDeduction: 0,
      linkedOrders: [],
      notes: 'Weekly Meesho lump-sum NEFT payout',
    },
    {
      user: user._id,
      platform: 'Flipkart',
      settlementRef: 'UTR-ICIC263518420',
      settlementDate: d3,
      totalAmount: 1920,
      tdsDeducted: 20,
      adsOrPenaltyDeduction: 0,
      linkedOrders: [],
      notes: 'Weekly Flipkart lump-sum bank payout',
    },
  ]);

  await StockMovement.insertMany([
    {
      user: user._id,
      productId: trackPant._id,
      activityDate: d1,
      itemType: 'ProductVariant',
      itemName: `${trackPant.title} (Lot Inward)`,
      skuOrCategory: 'Lot Inward',
      changeType: 'Manufacturer Inward',
      delta: 186,
      balanceAfter: 186,
      unitCost: 170,
      sizeBreakdown: 'M: +42, L: +64, XL: +58, XXL: +22',
      note: 'Apparel Mills Co. opening lot',
    },
    {
      user: user._id,
      productId: trackPant._id,
      activityDate: d2,
      itemType: 'ProductVariant',
      itemName: `${trackPant.title} (Black / L)`,
      skuOrCategory: vL.sku,
      changeType: 'Order Dispatch',
      delta: -10,
      balanceAfter: 54,
      unitCost: 170,
      sizeBreakdown: 'L: -10',
      note: `Order #${meeshoOrder.orderNumber} (Meesho)`,
    },
  ]);

  void tapeRoll;
  void flipkartOrder;
  return { seeded: true };
}

module.exports = { seedDemoWorkspace };
