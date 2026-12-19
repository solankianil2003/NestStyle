export function parseCsvText(rawText) {
  const clean = String(rawText || '').replace(/^\uFEFF/, '');
  const lines = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) lines.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) lines.push(row);
  }

  if (lines.length > 0 && /^sep=/i.test(lines[0][0] || '')) {
    lines.shift();
  }

  if (lines.length < 2) {
    return { headers: lines[0] || [], rows: [] };
  }

  const headers = lines[0];
  const rows = lines.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

function normHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function pickField(rowObj, aliases) {
  const entries = Object.entries(rowObj || {});
  const normMap = new Map(entries.map(([k, v]) => [normHeader(k), v]));
  for (const alias of aliases) {
    const key = normHeader(alias);
    if (normMap.has(key)) {
      const val = String(normMap.get(key) ?? '').trim();
      if (val !== '') return val;
    }
  }
  return '';
}

function parseCleanNumber(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const cleaned = String(val).replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function mapOrderCsvRows(rawRows, defaultPlatform = 'Meesho') {
  return (rawRows || []).map((r) => ({
    orderNumber: pickField(r, [
      'Sub Order No',
      'Sub Order Number',
      'Order ID',
      'Order Number',
      'OrderItemID',
      'amazon-order-id',
      'order_id',
      'Batch / Order ID',
    ]),
    sku: pickField(r, [
      'SKU',
      'Seller SKU',
      'Product SKU',
      'sku',
      'Supplier SKU',
      'fsn_sku',
    ]).toUpperCase(),
    quantity: Math.max(
      1,
      Math.round(
        parseCleanNumber(
          pickField(r, ['Quantity', 'Qty', 'Total Qty', 'quantity-purchased', 'Units']),
          1
        )
      )
    ),
    platform:
      pickField(r, ['Platform', 'Marketplace', 'Channel', 'sales-channel']) || defaultPlatform,
    orderDate: pickField(r, [
      'Order Date',
      'Dispatch Date',
      'Date',
      'order_date',
      'purchase-date',
    ]),
    status: pickField(r, [
      'Reason for Credit Entry',
      'Order Status',
      'Status',
      'order-status',
      'Shipment Status',
    ]),
    sellingPrice: parseCleanNumber(
      pickField(r, [
        'Supplier Listed Price',
        'Selling Price',
        'Invoice Amount',
        'item-price',
        'Order Total',
        'Price',
      ]),
      0
    ),
    expectedSettlement: parseCleanNumber(
      pickField(r, [
        'Supplier Discounted Price',
        'Expected Settlement',
        'Net Settlement',
        'Settlement Amount',
        'Net Payable',
      ]),
      0
    ),
    customerName: pickField(r, ['Customer Name', 'Buyer Name', 'recipient-name']),
    customerCity: pickField(r, ['Customer City', 'City', 'ship-city']),
    customerState: pickField(r, ['Customer State', 'State', 'ship-state']),
    notes: pickField(r, ['Notes', 'Comment', 'Remarks']),
  }));
}

export function mapSettlementCsvRows(rawRows, defaultPlatform = 'Meesho') {
  return (rawRows || []).map((r) => ({
    settlementRef: pickField(r, [
      'Transaction ID',
      'UTR',
      'Bank UTR / Ref',
      'Settlement Ref',
      'NEFT ID',
      'settlement-id',
      'Reference',
    ]),
    settlementDate: pickField(r, [
      'Payment Date',
      'Settlement Date',
      'Date',
      'deposit-date',
      'Credit Date',
    ]),
    platform: pickField(r, ['Platform', 'Marketplace', 'Channel']) || defaultPlatform,
    orderNumber: pickField(r, [
      'Sub Order No',
      'Order ID',
      'Order Number',
      'order-id',
    ]),
    totalAmount: parseCleanNumber(
      pickField(r, [
        'Final Settlement Amount',
        'Bank Credited Amount',
        'Settlement Amount',
        'Net Settlement',
        'Total Amount',
        'Amount',
      ]),
      0
    ),
    tdsDeducted: parseCleanNumber(
      pickField(r, ['TDS', 'TDS Deducted', 'TCS/TDS', 'tds_amount']),
      0
    ),
    adsOrPenaltyDeduction: parseCleanNumber(
      pickField(r, ['Ads Cost', 'Penalty', 'Ads / Penalty Deduction', 'Deduction']),
      0
    ),
    notes: pickField(r, ['Notes', 'Remarks']),
  }));
}

export function downloadCsvTemplate(filename, headers, sampleRows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...sampleRows.map((r) => r.map(esc).join(','))].join(
    '\r\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
