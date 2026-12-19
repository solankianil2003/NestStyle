const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Order = require('../models/Order');
const ReturnHold = require('../models/ReturnHold');
const brand = require('../config/brand');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function sanitizeProductImageUrl(raw) {
  if (raw === undefined) return { value: undefined };
  const str = String(raw || '').trim();
  if (!str) return { value: '' };
  if (str.length > 350000) {
    return { error: 'Product photo is too large. Please upload a smaller photo.' };
  }
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    return { value: str };
  }
  if (/^https?:\/\/\S+$/i.test(str) && str.length <= 2048) {
    return { value: str };
  }
  return { value: '' };
}

function formatProductWithStats(doc) {
  const obj = doc.toObject ? doc.toObject() : doc;
  const variants = Array.isArray(obj.variants) ? obj.variants : [];
  let totalStock = 0;
  let totalStockValue = 0;
  let lowStockVariantsCount = 0;
  const sizeStock = {};
  const colorMap = new Map();

  for (const v of variants) {
    const qty = Number(v.stock) || 0;
    const cost = Number(v.costPrice) || 0;
    const threshold = Number(v.lowStockThreshold ?? 5);
    totalStock += qty;
    totalStockValue += qty * cost;
    if (qty <= threshold) lowStockVariantsCount += 1;
    const szKey = String(v.size || '').trim();
    if (szKey) {
      sizeStock[szKey] = (sizeStock[szKey] || 0) + qty;
    }
    const colKey = String(v.color || 'Default').trim() || 'Default';
    if (!colorMap.has(colKey)) {
      colorMap.set(colKey, {
        color: colKey,
        totalStock: 0,
        sizes: {},
        variantDetails: {},
        costPrice: cost,
      });
    }
    const cEntry = colorMap.get(colKey);
    cEntry.totalStock += qty;
    if (szKey) {
      cEntry.sizes[szKey] = (cEntry.sizes[szKey] || 0) + qty;
      cEntry.variantDetails[szKey] = {
        _id: v._id ? String(v._id) : '',
        sku: v.sku || '',
        stock: qty,
        costPrice: cost,
        lowStockThreshold: threshold,
      };
    }
  }

  const firstCost = variants.length > 0 ? Number(variants[0].costPrice) || 0 : 0;
  const tagCost = Number(obj.extraTagPackingCost) || 0;

  return {
    ...obj,
    imageUrl: obj.imageUrl || '',
    extraTagPackingCost: tagCost,
    readyCostPerUnit: round2(firstCost + tagCost),
    totalStock,
    totalStockValue: round2(totalStockValue),
    lowStockVariantsCount,
    sizeStock,
    colorStocks: Array.from(colorMap.values()),
  };
}

function generateInternalSku(title = '', color = '', size = '', usedSkus = new Set()) {
  const titleSlug =
    String(title || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 6)
      .toUpperCase() || 'ITEM';
  const colorSlug =
    String(color || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'CLR';
  const sizeSlug =
    String(size || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'STD';

  let candidate = '';
  do {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    candidate = `DESIGN-${titleSlug}-${colorSlug}-${sizeSlug}-${rand}`;
  } while (usedSkus.has(candidate));

  usedSkus.add(candidate);
  return candidate;
}

function buildVariantsFromBody(body, title = '', existingVariants = [], options = {}) {
  const usedSkus = new Set();
  const { preserveExistingZero = false } = options;

  if (Array.isArray(body.colorSizes) && body.colorSizes.length > 0) {
    const bodyCostPrice =
      body.costPrice !== undefined && body.costPrice !== ''
        ? Math.max(0, Number(body.costPrice) || 0)
        : null;
    const explicitThreshold =
      body.lowStockThreshold !== undefined && body.lowStockThreshold !== ''
        ? Math.max(0, Number(body.lowStockThreshold) || 0)
        : null;

    const existingMap = new Map();
    for (const ev of existingVariants || []) {
      const key = `${String(ev.color || '').trim().toLowerCase()}::${String(ev.size || '').trim().toUpperCase()}`;
      existingMap.set(key, ev);
    }

    const generated = [];
    for (const row of body.colorSizes) {
      const color = String(row?.color || '').trim();
      if (!color || !row?.sizes || typeof row.sizes !== 'object') continue;
      const rowCost =
        row.costPrice !== undefined && row.costPrice !== ''
          ? Math.max(0, Number(row.costPrice) || 0)
          : null;

      for (const [rawSize, rawQty] of Object.entries(row.sizes)) {
        const size = String(rawSize || '').trim();
        const qty = Math.max(0, Number(rawQty) || 0);
        const key = `${color.toLowerCase()}::${size.toUpperCase()}`;
        const prev = existingMap.get(key);

        if (!size || (qty <= 0 && !(preserveExistingZero && prev))) continue;

        let sku = prev?.sku ? String(prev.sku).trim().toUpperCase() : '';
        if (!sku || usedSkus.has(sku)) {
          sku = generateInternalSku(title, color, size, usedSkus);
        } else {
          usedSkus.add(sku);
        }

        const costPrice =
          rowCost !== null
            ? rowCost
            : bodyCostPrice !== null
              ? bodyCostPrice
              : Math.max(0, Number(prev?.costPrice) || 0);
        const lowStockThreshold =
          explicitThreshold !== null
            ? explicitThreshold
            : Math.max(0, Number(prev?.lowStockThreshold ?? 5));

        generated.push({
          ...(prev?._id ? { _id: prev._id } : {}),
          sku,
          color,
          size,
          costPrice,
          stock: qty,
          lowStockThreshold,
        });
      }
    }
    return generated;
  }

  if (Array.isArray(body.variants) && body.variants.length > 0) {
    for (const v of body.variants) {
      const s = String(v.sku || '').trim().toUpperCase();
      if (s) usedSkus.add(s);
    }

    return body.variants.map((v) => {
      const color = String(v.color || '').trim();
      const size = String(v.size || '').trim();
      const rawSku = String(v.sku || '').trim().toUpperCase();
      const sku = rawSku || generateInternalSku(title, color, size, usedSkus);
      return {
        ...(v._id && mongoose.isValidObjectId(v._id) ? { _id: v._id } : {}),
        sku,
        color,
        size,
        costPrice: Math.max(0, Number(v.costPrice ?? body.costPrice) || 0),
        stock: Math.max(0, Number(v.stock) || 0),
        lowStockThreshold: Math.max(0, Number(v.lowStockThreshold ?? body.lowStockThreshold ?? 5)),
      };
    });
  }

  if (body.matrix && Array.isArray(body.matrix.colors) && Array.isArray(body.matrix.sizes)) {
    const prefix = String(body.matrix.skuPrefix || 'NS')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '-');
    const generated = [];
    for (const rawColor of body.matrix.colors) {
      const color = String(rawColor || '').trim();
      if (!color) continue;
      const colorCode = color.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'CLR';
      for (const rawSize of body.matrix.sizes) {
        const size = String(rawSize || '').trim();
        if (!size) continue;
        const sizeCode = size.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        generated.push({
          sku: `${prefix}-${colorCode}-${sizeCode}`,
          color,
          size,
          costPrice: Math.max(0, Number(body.matrix.costPrice) || 0),
          stock: Math.max(0, Number(body.matrix.stock) || 0),
          lowStockThreshold: Math.max(0, Number(body.matrix.lowStockThreshold ?? 5)),
        });
      }
    }
    return generated;
  }

  return [];
}

function formatSizeTotals(sizeMap, sign = '') {
  const ordered = [
    'XS',
    'S',
    'M',
    'L',
    'XL',
    'XXL',
    '3XL',
    '4XL',
    '5XL',
    '26',
    '28',
    '30',
    '32',
    '34',
    '36',
    '38',
    '40',
    '42',
    '44',
    'Free Size',
  ];
  const entries = Object.entries(sizeMap).filter(([, qty]) => Number(qty) !== 0);
  entries.sort(([a], [b]) => {
    const ia = ordered.indexOf(a);
    const ib = ordered.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
  });
  return entries.map(([sz, qty]) => `${sz}: ${sign}${qty}`).join(', ');
}

function parseSizeFromMovement(mov, skuToSizeMap) {
  const sb = String(mov.sizeBreakdown || '').trim();
  if (sb && sb.includes(':')) {
    const [rawSize] = sb.split(':');
    if (rawSize && rawSize.trim()) return rawSize.trim();
  }
  const bySku = skuToSizeMap.get(String(mov.skuOrCategory || '').toUpperCase());
  if (bySku) return bySku;
  const match = String(mov.itemName || '').match(/\/\s*([^)]+)\)/);
  return match ? match[1].trim() : 'Std';
}

function parseColorFromMovement(mov, skuToColorMap) {
  if (mov.color && String(mov.color).trim()) {
    return String(mov.color).trim();
  }
  const bySku = skuToColorMap.get(String(mov.skuOrCategory || '').toUpperCase());
  if (bySku) return bySku;
  const itemStr = String(mov.itemName || '');
  const match = itemStr.match(/\(([^/()]+)\s*\/\s*[^()]+\)/);
  if (match && match[1].trim()) {
    return match[1].trim();
  }
  const noteStr = String(mov.note || '');
  for (const col of skuToColorMap.values()) {
    if (
      col &&
      new RegExp(`\\b${col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(noteStr)
    ) {
      return col;
    }
  }
  return 'Default';
}

function buildColorBreakdownArray(byColorMap, signOverride = null) {
  return Array.from(byColorMap.entries()).map(([color, info]) => {
    const sign = signOverride !== null ? signOverride : info.delta > 0 ? '+' : '';
    return {
      color,
      delta: info.delta,
      qty: info.qty !== undefined ? info.qty : Math.abs(info.delta),
      sizes: { ...info.sizes },
      sizeBreakdown: formatSizeTotals(info.sizes, sign),
    };
  });
}

async function attachLedgersToProducts(userId, productsList) {
  if (!productsList || productsList.length === 0) return [];

  const productIds = productsList.map((p) => p._id);
  const [movements, orders, holds] = await Promise.all([
    StockMovement.find({
      user: userId,
      itemType: 'ProductVariant',
      changeType: {
        $in: ['Manufacturer Inward', 'Restock', 'Manual Adjustment', 'Wastage/Damage'],
      },
    }).sort({ activityDate: 1, createdAt: 1 }),
    Order.find({
      user: userId,
      'items.product': { $in: productIds },
      entryMode: { $ne: 'daily-return' },
      status: { $ne: 'Cancelled' },
    }).sort({ orderDate: 1, createdAt: 1 }),
    ReturnHold.find({
      user: userId,
      product: { $in: productIds },
    }).sort({ returnDate: 1, createdAt: 1 }),
  ]);

  return productsList.map((prod) => {
    const pidStr = String(prod._id);
    const skuSet = new Set((prod.variants || []).map((v) => String(v.sku || '').toUpperCase()));
    const skuToSize = new Map(
      (prod.variants || []).map((v) => [String(v.sku || '').toUpperCase(), v.size])
    );
    const skuToColor = new Map(
      (prod.variants || []).map((v) => [
        String(v.sku || '').toUpperCase(),
        String(v.color || 'Default').trim() || 'Default',
      ])
    );

    const events = [];

    const movGroups = new Map();
    for (const m of movements) {
      const belongsToProd =
        (m.productId && String(m.productId) === pidStr) ||
        (!m.productId && skuSet.has(String(m.skuOrCategory || '').toUpperCase()));
      if (!belongsToProd) continue;

      const d = m.activityDate || m.createdAt;
      const ymd = new Date(d).toISOString().slice(0, 10);
      const isInward =
        m.changeType === 'Manufacturer Inward' ||
        (m.changeType === 'Restock' && String(m.note || '').includes('opening'));
      const gKey = isInward
        ? `inward::${ymd}::${m.note || ''}`
        : `mov::${ymd}::${m.changeType}::${m.note || ''}`;

      if (!movGroups.has(gKey)) {
        let activityType = 'MANUAL_ADJUST';
        let qcStatusKey = 'MANUAL_ADJUST';
        if (isInward) {
          activityType = 'LOT_INWARD';
          qcStatusKey = 'VERIFIED_INWARD';
        } else if (m.changeType === 'Restock') {
          activityType = 'RESTOCK';
          qcStatusKey = 'RESTOCK';
        } else if (m.changeType === 'Wastage/Damage') {
          activityType = 'WASTAGE_DAMAGE';
          qcStatusKey = 'WASTAGE_DAMAGE';
        }

        movGroups.set(gKey, {
          id: `mov-${m._id}`,
          type: isInward ? 'LOT_INWARD' : 'STOCK_ADJUST',
          activityType,
          date: d,
          createdAt: m.createdAt,
          activity: isInward ? 'Manufacturer Lot Inward' : m.changeType,
          sublabel: m.note || '',
          sizeMap: {},
          byColor: new Map(),
          stockDelta: 0,
          qcStatus: isInward ? 'Verified Inward' : m.changeType,
          qcStatusKey,
        });
      }
      const grp = movGroups.get(gKey);
      const sz = parseSizeFromMovement(m, skuToSize);
      const col = parseColorFromMovement(m, skuToColor);
      const delta = Number(m.delta) || 0;
      grp.sizeMap[sz] = (grp.sizeMap[sz] || 0) + delta;
      grp.stockDelta += delta;

      if (!grp.byColor.has(col)) {
        grp.byColor.set(col, { delta: 0, sizes: {} });
      }
      const cGrp = grp.byColor.get(col);
      cGrp.delta += delta;
      cGrp.sizes[sz] = (cGrp.sizes[sz] || 0) + delta;
    }

    for (const grp of movGroups.values()) {
      const colorBreakdown = buildColorBreakdownArray(grp.byColor);
      events.push({
        id: grp.id,
        type: grp.type,
        activityType: grp.activityType,
        date: grp.date,
        createdAt: grp.createdAt,
        activity: grp.activity,
        qty: Math.abs(grp.stockDelta),
        sublabel: grp.sublabel,
        sizeBreakdown: formatSizeTotals(grp.sizeMap, grp.stockDelta > 0 ? '+' : ''),
        colorBreakdown,
        stockDelta: grp.stockDelta,
        qcStatus: grp.qcStatus,
        qcStatusKey: grp.qcStatusKey,
      });
    }

    for (const ord of orders) {
      const matchingItems = (ord.items || []).filter((it) => String(it.product) === pidStr);
      if (matchingItems.length === 0) continue;

      const sizeMap = {};
      const byColor = new Map();
      let totalQty = 0;
      for (const it of matchingItems) {
        const q = Number(it.quantity) || 0;
        const sz = it.size || 'Std';
        const col =
          String(it.color || '').trim() ||
          skuToColor.get(String(it.sku || '').toUpperCase()) ||
          'Default';
        sizeMap[sz] = (sizeMap[sz] || 0) + q;
        totalQty += q;

        if (!byColor.has(col)) {
          byColor.set(col, { delta: 0, qty: 0, sizes: {} });
        }
        const cEntry = byColor.get(col);
        cEntry.delta -= q;
        cEntry.qty += q;
        cEntry.sizes[sz] = (cEntry.sizes[sz] || 0) - q;
      }

      events.push({
        id: `ord-${ord._id}`,
        type: 'ORDER_DISPATCH',
        activityType: 'DAILY_ORDERS',
        date: ord.orderDate || ord.createdAt,
        createdAt: ord.createdAt,
        platform: ord.platform,
        activity: `${ord.platform} Daily Orders (${totalQty})`,
        qty: totalQty,
        sublabel: `#${ord.orderNumber}`,
        sizeBreakdown: formatSizeTotals(sizeMap, '-'),
        colorBreakdown: buildColorBreakdownArray(byColor, ''),
        stockDelta: -totalQty,
        qcStatus: 'Auto-Deducted',
        qcStatusKey: 'AUTO_DEDUCTED',
      });
    }

    let activeHoldCount = 0;
    const holdGroups = new Map();
    for (const h of holds) {
      if (String(h.product) !== pidStr) continue;
      if (h.status === 'Pending QC' || h.status === 'Needs Wash') {
        activeHoldCount += Number(h.remainingQty ?? h.qty) || 0;
      }
      const d = h.returnDate || h.createdAt;
      const ymd = new Date(d).toISOString().slice(0, 10);
      const batchKey = h.order ? String(h.order) : `${ymd}::${h.platform}::${h.returnType}`;
      const gKey = `ret::${batchKey}::${h.status}`;

      if (!holdGroups.has(gKey)) {
        holdGroups.set(gKey, {
          id: `hold-${h._id}`,
          type: 'RETURN_HOLD',
          date: d,
          createdAt: h.createdAt,
          platform: h.platform,
          returnType: h.returnType,
          status: h.status,
          sizeMap: {},
          byColor: new Map(),
          totalQty: 0,
          remainingQty: 0,
          holdIds: [],
        });
      }
      const grp = holdGroups.get(gKey);
      const sz = h.size || 'Std';
      const col = String(h.color || '').trim() || 'Default';
      const q =
        h.status === 'Pending QC' || h.status === 'Needs Wash'
          ? Number(h.remainingQty ?? h.qty) || 0
          : Number(h.qty) || 0;
      grp.sizeMap[sz] = (grp.sizeMap[sz] || 0) + q;
      grp.totalQty += q;
      grp.remainingQty += Number(h.remainingQty) || 0;
      grp.holdIds.push(String(h._id));

      if (q > 0) {
        if (!grp.byColor.has(col)) {
          grp.byColor.set(col, { delta: 0, qty: 0, sizes: {} });
        }
        const cEntry = grp.byColor.get(col);
        cEntry.qty += q;
        cEntry.sizes[sz] = (cEntry.sizes[sz] || 0) + q;
        if (h.status === 'Restocked') {
          cEntry.delta += q;
        }
      }
    }

    for (const grp of holdGroups.values()) {
      if (grp.totalQty <= 0) continue;
      const actLabel =
        grp.returnType === 'RTO'
          ? `RTO Received (${grp.totalQty} pcs)`
          : `Customer Return (${grp.totalQty} pcs)`;
      const delta = grp.status === 'Restocked' ? grp.totalQty : 0;

      events.push({
        id: grp.id,
        type: 'RETURN_HOLD',
        activityType: grp.returnType === 'RTO' ? 'RTO_RETURN' : 'CUSTOMER_RETURN',
        date: grp.date,
        createdAt: grp.createdAt,
        platform: grp.platform,
        returnType: grp.returnType,
        activity: actLabel,
        qty: grp.totalQty,
        sublabel: `${grp.platform}`,
        sizeBreakdown: `${formatSizeTotals(grp.sizeMap, '')} ${grp.totalQty === 1 ? 'pc' : 'pcs'}`,
        colorBreakdown: buildColorBreakdownArray(grp.byColor, ''),
        stockDelta: delta,
        qcStatus: grp.status,
        qcStatusKey: grp.status,
        holdIds: grp.holdIds,
        remainingQty: grp.remainingQty,
      });
    }

    events.sort((a, b) => {
      const da = new Date(a.date).getTime();
      const db = new Date(b.date).getTime();
      if (da !== db) return da - db;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const netTrackedDelta = events.reduce((s, ev) => s + (Number(ev.stockDelta) || 0), 0);
    let running = Math.max(0, (Number(prod.totalStock) || 0) - netTrackedDelta);

    const netDeltaByColor = {};
    const currentByColor = {};
    for (const cs of prod.colorStocks || []) {
      currentByColor[cs.color] = Number(cs.totalStock) || 0;
    }
    for (const ev of events) {
      for (const cb of ev.colorBreakdown || []) {
        netDeltaByColor[cb.color] = (netDeltaByColor[cb.color] || 0) + (Number(cb.delta) || 0);
        if (currentByColor[cb.color] === undefined) {
          currentByColor[cb.color] = 0;
        }
      }
    }
    const runningByColor = {};
    for (const col of Object.keys(currentByColor)) {
      runningByColor[col] = Math.max(0, currentByColor[col] - (netDeltaByColor[col] || 0));
    }

    const ledger = events.map((ev) => {
      running = Math.max(0, running + (Number(ev.stockDelta) || 0));
      const colorBreakdownWithBal = (ev.colorBreakdown || []).map((cb) => {
        runningByColor[cb.color] = Math.max(
          0,
          (runningByColor[cb.color] || 0) + (Number(cb.delta) || 0)
        );
        return {
          ...cb,
          balanceAfter: runningByColor[cb.color],
        };
      });

      return {
        ...ev,
        colorBreakdown: colorBreakdownWithBal,
        balanceAfterByColor: { ...runningByColor },
        balanceLeft: running,
      };
    });

    return {
      ...prod,
      activeHoldCount,
      ledger,
    };
  });
}

router.get('/', async (req, res, next) => {
  try {
    const docs = await Product.find({ user: req.user._id }).sort({ createdAt: -1 });
    const baseProducts = docs.map(formatProductWithStats);
    const products = await attachLedgersToProducts(req.user._id, baseProducts);

    const summary = products.reduce(
      (acc, p) => {
        acc.totalProducts += 1;
        acc.totalVariants += p.variants.length;
        acc.totalGarmentUnits += p.totalStock;
        acc.totalGarmentValue = round2(acc.totalGarmentValue + p.totalStockValue);
        acc.lowStockCount += p.lowStockVariantsCount;
        return acc;
      },
      {
        totalProducts: 0,
        totalVariants: 0,
        totalGarmentUnits: 0,
        totalGarmentValue: 0,
        lowStockCount: 0,
      }
    );

    return res.json({ products, summary });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/ledger', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    const doc = await Product.findOne({ _id: req.params.id, user: req.user._id });
    if (!doc) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const [enriched] = await attachLedgersToProducts(req.user._id, [formatProductWithStats(doc)]);
    return res.json({ product: enriched, ledger: enriched.ledger });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Design / Product title is required.' });
    }

    const variants = buildVariantsFromBody(req.body, title);
    if (variants.length === 0) {
      return res
        .status(400)
        .json({ error: 'Add at least one color and size quantity greater than 0.' });
    }

    const seenSkus = new Set();
    for (const v of variants) {
      if (!v.sku || !v.color || !v.size) {
        return res.status(400).json({ error: 'Every variant must have SKU, color, and size.' });
      }
      if (seenSkus.has(v.sku)) {
        return res.status(400).json({ error: `Duplicate SKU "${v.sku}" inside product variants.` });
      }
      seenSkus.add(v.sku);
    }

    const defaultBrand =
      String(req.user?.brandName || brand.defaultBrandName).trim() || brand.defaultBrandName;
    const purchaseDate = req.body.purchaseDate ? new Date(req.body.purchaseDate) : new Date();
    const supplierName = String(req.body.supplierName || '').trim();
    const imgCheck = sanitizeProductImageUrl(req.body.imageUrl);
    if (imgCheck.error) {
      return res.status(400).json({ error: imgCheck.error });
    }

    const product = await Product.create({
      user: req.user._id,
      title,
      brand: String(req.body.brand || defaultBrand).trim() || defaultBrand,
      category: String(req.body.category || 'Track Pants').trim() || 'Track Pants',
      hsnCode: String(req.body.hsnCode || '6103').trim() || '6103',
      gstPct: Math.min(28, Math.max(0, Number(req.body.gstPct ?? 5))),
      supplierName,
      extraTagPackingCost: Math.max(0, Number(req.body.extraTagPackingCost) || 0),
      purchaseDate,
      imageUrl: imgCheck.value || '',
      variants,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    });

    const initialMoves = product.variants
      .filter((v) => Number(v.stock) > 0)
      .map((v) => ({
        user: req.user._id,
        productId: product._id,
        activityDate: purchaseDate,
        itemType: 'ProductVariant',
        itemName: `${product.title} (${v.color} / ${v.size})`,
        skuOrCategory: v.sku,
        color: v.color || '',
        changeType: 'Manufacturer Inward',
        delta: Number(v.stock),
        balanceAfter: Number(v.stock),
        unitCost: Number(v.costPrice) || 0,
        sizeBreakdown: `${v.size}: +${Number(v.stock)}`,
        note: supplierName ? `Manufacturer Inward (${supplierName})` : 'Manufacturer Lot Inward',
      }));

    if (initialMoves.length > 0) {
      await StockMovement.insertMany(initialMoves);
    }

    const [enriched] = await attachLedgersToProducts(req.user._id, [formatProductWithStats(product)]);
    return res.status(201).json({ product: enriched });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/lots', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }

    const product = await Product.findOne({ _id: req.params.id, user: req.user._id });
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const lotDate = req.body.lotDate ? new Date(req.body.lotDate) : new Date();
    const supplierName =
      req.body.supplierName !== undefined
        ? String(req.body.supplierName || '').trim()
        : product.supplierName;
    const lotCost =
      req.body.costPrice !== undefined && req.body.costPrice !== ''
        ? Math.max(0, Number(req.body.costPrice) || 0)
        : null;

    if (req.body.supplierName !== undefined) {
      product.supplierName = supplierName;
    }
    if (req.body.extraTagPackingCost !== undefined && req.body.extraTagPackingCost !== '') {
      product.extraTagPackingCost = Math.max(0, Number(req.body.extraTagPackingCost) || 0);
    }

    const incomingRows = [];
    if (Array.isArray(req.body.colorSizes)) {
      for (const row of req.body.colorSizes) {
        const color = String(row?.color || '').trim();
        if (!color || !row?.sizes || typeof row.sizes !== 'object') continue;
        const rowCost =
          row.costPrice !== undefined && row.costPrice !== ''
            ? Math.max(0, Number(row.costPrice) || 0)
            : lotCost;
        for (const [rawSize, rawQty] of Object.entries(row.sizes)) {
          const size = String(rawSize || '').trim();
          const qty = Math.max(0, Number(rawQty) || 0);
          if (size && qty > 0) incomingRows.push({ color, size, qty, rowCost });
        }
      }
    } else if (Array.isArray(req.body.variants)) {
      for (const v of req.body.variants) {
        const color = String(v.color || '').trim();
        const size = String(v.size || '').trim();
        const qty = Math.max(0, Number(v.stock ?? v.qty) || 0);
        const rowCost =
          v.costPrice !== undefined && v.costPrice !== ''
            ? Math.max(0, Number(v.costPrice) || 0)
            : lotCost;
        if (color && size && qty > 0) incomingRows.push({ color, size, qty, rowCost });
      }
    }

    if (incomingRows.length === 0) {
      return res
        .status(400)
        .json({ error: 'Enter at least one color and size quantity greater than 0 for this lot.' });
    }

    const usedSkus = new Set(product.variants.map((v) => String(v.sku || '').toUpperCase()));
    const movements = [];
    const lotNote =
      String(req.body.notes || '').trim() ||
      (supplierName ? `Manufacturer Lot (${supplierName})` : 'Manufacturer Lot Inward');

    for (const row of incomingRows) {
      const effectiveCost = row.rowCost !== undefined ? row.rowCost : lotCost;
      let variant = product.variants.find(
        (v) =>
          String(v.color || '').trim().toLowerCase() === row.color.toLowerCase() &&
          String(v.size || '').trim().toUpperCase() === row.size.toUpperCase()
      );

      if (!variant) {
        const sku = generateInternalSku(product.title, row.color, row.size, usedSkus);
        const fallbackCost =
          effectiveCost !== null ? effectiveCost : Number(product.variants[0]?.costPrice) || 0;
        const defaultThreshold = Number(product.variants[0]?.lowStockThreshold ?? 5);
        product.variants.push({
          sku,
          color: row.color,
          size: row.size,
          costPrice: fallbackCost,
          stock: row.qty,
          lowStockThreshold: defaultThreshold,
        });
        variant = product.variants[product.variants.length - 1];
      } else {
        const prevStock = Number(variant.stock) || 0;
        const nextStock = prevStock + row.qty;
        if (effectiveCost !== null && nextStock > 0) {
          variant.costPrice = round2(
            (prevStock * (Number(variant.costPrice) || 0) + row.qty * effectiveCost) / nextStock
          );
        }
        variant.stock = nextStock;
      }

      movements.push({
        user: req.user._id,
        productId: product._id,
        activityDate: lotDate,
        itemType: 'ProductVariant',
        itemName: `${product.title} (${variant.color} / ${variant.size})`,
        skuOrCategory: variant.sku,
        color: variant.color || '',
        changeType: 'Manufacturer Inward',
        delta: row.qty,
        balanceAfter: Number(variant.stock) || 0,
        unitCost: effectiveCost !== null ? effectiveCost : Number(variant.costPrice) || 0,
        sizeBreakdown: `${variant.size}: +${row.qty}`,
        note: lotNote,
      });
    }

    await product.save();
    if (movements.length > 0) {
      await StockMovement.insertMany(movements);
    }

    const [enriched] = await attachLedgersToProducts(req.user._id, [formatProductWithStats(product)]);
    return res.status(201).json({ product: enriched });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }

    const product = await Product.findOne({ _id: req.params.id, user: req.user._id });
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Product title cannot be empty.' });
      product.title = title;
    }
    if (req.body.brand !== undefined) {
      product.brand = String(req.body.brand || brand.defaultBrandName).trim();
    }
    if (req.body.category !== undefined) {
      product.category = String(req.body.category || 'Track Pants').trim();
    }
    if (req.body.hsnCode !== undefined) product.hsnCode = String(req.body.hsnCode || '6103').trim();
    if (req.body.gstPct !== undefined) {
      product.gstPct = Math.min(28, Math.max(0, Number(req.body.gstPct) || 0));
    }
    if (req.body.supplierName !== undefined) {
      product.supplierName = String(req.body.supplierName || '').trim();
    }
    if (req.body.extraTagPackingCost !== undefined) {
      product.extraTagPackingCost = Math.max(0, Number(req.body.extraTagPackingCost) || 0);
    }
    if (req.body.purchaseDate !== undefined) {
      product.purchaseDate = new Date(req.body.purchaseDate);
    }
    if (req.body.imageUrl !== undefined) {
      const imgCheck = sanitizeProductImageUrl(req.body.imageUrl);
      if (imgCheck.error) {
        return res.status(400).json({ error: imgCheck.error });
      }
      product.imageUrl = imgCheck.value || '';
    }
    if (req.body.isActive !== undefined) {
      product.isActive = Boolean(req.body.isActive);
    }

    const prevVariants = (product.variants || []).map((v) => ({
      _id: v._id ? String(v._id) : '',
      sku: String(v.sku || '').toUpperCase(),
      color: String(v.color || '').trim(),
      size: String(v.size || '').trim(),
      stock: Number(v.stock) || 0,
      costPrice: Number(v.costPrice) || 0,
      lowStockThreshold: Number(v.lowStockThreshold ?? 5),
    }));

    let variantsUpdated = false;
    if (
      (Array.isArray(req.body.colorSizes) && req.body.colorSizes.length > 0) ||
      Array.isArray(req.body.variants)
    ) {
      const variants = buildVariantsFromBody(req.body, product.title, product.variants, {
        preserveExistingZero: true,
      });
      if (variants.length === 0) {
        return res
          .status(400)
          .json({ error: 'Add at least one color and size quantity.' });
      }
      const seenSkus = new Set();
      for (const v of variants) {
        if (!v.sku || !v.color || !v.size) {
          return res.status(400).json({ error: 'Every variant must have SKU, color, and size.' });
        }
        if (seenSkus.has(v.sku)) {
          return res.status(400).json({ error: `Duplicate SKU "${v.sku}" is not allowed.` });
        }
        seenSkus.add(v.sku);
      }
      product.variants = variants;
      variantsUpdated = true;
    } else if (req.body.lowStockThreshold !== undefined && req.body.lowStockThreshold !== '') {
      const nextThreshold = Math.max(0, Number(req.body.lowStockThreshold) || 0);
      for (const v of product.variants) {
        v.lowStockThreshold = nextThreshold;
      }
    }

    await product.save();

    if (variantsUpdated) {
      const prevByKey = new Map();
      for (const pv of prevVariants) {
        const key = `${pv.color.toLowerCase()}::${pv.size.toUpperCase()}`;
        prevByKey.set(key, pv);
      }

      const editMovements = [];
      const seenPrevKeys = new Set();
      const now = new Date();

      for (const nv of product.variants) {
        const color = String(nv.color || '').trim();
        const size = String(nv.size || '').trim();
        const key = `${color.toLowerCase()}::${size.toUpperCase()}`;
        const prev = prevByKey.get(key);
        const nextStock = Number(nv.stock) || 0;

        if (prev) {
          seenPrevKeys.add(key);
          const diff = nextStock - prev.stock;
          if (diff !== 0) {
            editMovements.push({
              user: req.user._id,
              productId: product._id,
              activityDate: now,
              itemType: 'ProductVariant',
              itemName: `${product.title} (${color} / ${size})`,
              skuOrCategory: nv.sku,
              color,
              changeType: 'Manual Adjustment',
              delta: diff,
              balanceAfter: nextStock,
              unitCost: Number(nv.costPrice) || 0,
              sizeBreakdown: `${size}: ${diff > 0 ? `+${diff}` : diff}`,
              note: 'Design edit stock update',
            });
          }
        } else if (nextStock > 0) {
          editMovements.push({
            user: req.user._id,
            productId: product._id,
            activityDate: now,
            itemType: 'ProductVariant',
            itemName: `${product.title} (${color} / ${size})`,
            skuOrCategory: nv.sku,
            color,
            changeType: 'Manufacturer Inward',
            delta: nextStock,
            balanceAfter: nextStock,
            unitCost: Number(nv.costPrice) || 0,
            sizeBreakdown: `${size}: +${nextStock}`,
            note: product.supplierName
              ? `Added via Edit (${product.supplierName})`
              : 'Added color/size via Edit',
          });
        }
      }

      for (const pv of prevVariants) {
        const key = `${pv.color.toLowerCase()}::${pv.size.toUpperCase()}`;
        if (!seenPrevKeys.has(key) && pv.stock > 0) {
          editMovements.push({
            user: req.user._id,
            productId: product._id,
            activityDate: now,
            itemType: 'ProductVariant',
            itemName: `${product.title} (${pv.color} / ${pv.size})`,
            skuOrCategory: pv.sku,
            color: pv.color,
            changeType: 'Manual Adjustment',
            delta: -pv.stock,
            balanceAfter: 0,
            unitCost: pv.costPrice,
            sizeBreakdown: `${pv.size}: -${pv.stock}`,
            note: 'Removed color/size in design edit',
          });
        }
      }

      if (editMovements.length > 0) {
        await StockMovement.insertMany(editMovements);
      }
    }

    const [enriched] = await attachLedgersToProducts(req.user._id, [formatProductWithStats(product)]);
    return res.json({ product: enriched });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/variants/:variantId/stock', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.variantId)) {
      return res.status(400).json({ error: 'Invalid product or variant ID.' });
    }

    const delta = Number(req.body.delta);
    if (!Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({ error: 'Stock delta must be a non-zero number.' });
    }

    const product = await Product.findOne({ _id: req.params.id, user: req.user._id });
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const variant = product.variants.id(req.params.variantId);
    if (!variant) {
      return res.status(404).json({ error: 'Variant SKU not found.' });
    }

    const prevStock = Number(variant.stock) || 0;
    const nextStock = prevStock + delta;
    if (nextStock < 0) {
      return res.status(400).json({
        error: `Cannot deduct ${Math.abs(delta)} pcs — only ${prevStock} pcs currently in stock.`,
      });
    }

    variant.stock = nextStock;

    let movementUnitCost = Number(variant.costPrice) || 0;
    if (req.body.unitCost !== undefined && req.body.unitCost !== '' && Number(req.body.unitCost) >= 0) {
      const incomingCost = Number(req.body.unitCost);
      movementUnitCost = incomingCost;
      if (delta > 0 && prevStock + delta > 0) {
        variant.costPrice = round2(
          (prevStock * (Number(variant.costPrice) || 0) + delta * incomingCost) / (prevStock + delta)
        );
      }
    }

    const allowedChanges = [
      'Restock',
      'Manufacturer Inward',
      'Wastage/Damage',
      'Manual Adjustment',
      'Order Dispatch',
      'Return QC Hold',
      'Return Restock',
    ];
    let changeType = allowedChanges.includes(req.body.changeType) ? req.body.changeType : '';
    if (!changeType) {
      changeType = delta > 0 ? 'Restock' : 'Manual Adjustment';
    }

    await product.save();

    const movement = await StockMovement.create({
      user: req.user._id,
      productId: product._id,
      activityDate: new Date(),
      itemType: 'ProductVariant',
      itemName: `${product.title} (${variant.color} / ${variant.size})`,
      skuOrCategory: variant.sku,
      color: variant.color || '',
      changeType,
      delta,
      balanceAfter: nextStock,
      unitCost: movementUnitCost,
      sizeBreakdown: `${variant.size}: ${delta > 0 ? `+${delta}` : delta}`,
      note: String(req.body.reason || req.body.note || '').trim(),
    });

    const [enriched] = await attachLedgersToProducts(req.user._id, [formatProductWithStats(product)]);
    return res.json({
      product: enriched,
      movement,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    await ReturnHold.deleteMany({
      product: deleted._id,
      user: req.user._id,
      status: { $in: ['Pending QC', 'Needs Wash'] },
    });
    return res.json({ ok: true, id: String(deleted._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
