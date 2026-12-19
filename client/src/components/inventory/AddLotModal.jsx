import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PackagePlus, Plus, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import ProductThumb from '../ui/ProductThumb';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const QUICK_SIZE_PRESETS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'];
const DEFAULT_SIZES = ['M', 'L', 'XL', 'XXL'];
const SIZE_ORDER = [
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

function sortSizes(list) {
  return [...list].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-slate-300' },
  { match: 'grey', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'gray', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-200' },
  { match: 'blue', hex: '#2563EB', border: 'border-blue-200' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-200' },
  { match: 'green', hex: '#15803D', border: 'border-emerald-200' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-200' },
  { match: 'red', hex: '#DC2626', border: 'border-red-200' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
];

function getDotStyle(colorName = '') {
  const lower = String(colorName).toLowerCase();
  return (
    COLOR_DOT_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#059669',
      border: 'border-emerald-200',
    }
  );
}

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function makeColorRow(color = 'Black') {
  return {
    color,
    sizes: {},
  };
}

export default function AddLotModal({
  isOpen,
  products = [],
  initialProductId = '',
  onClose,
  onSaveLot,
  onSwitchToNewDesign,
}) {
  const { t } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);

  const [productId, setProductId] = useState('');
  const [lotDate, setLotDate] = useState(today);
  const [supplierName, setSupplierName] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [activeSizes, setActiveSizes] = useState(DEFAULT_SIZES);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [colorRows, setColorRows] = useState([makeColorRow('Black')]);
  const [showPresetPicker, setShowPresetPicker] = useState(false);

  const [alsoLogExpense, setAlsoLogExpense] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [gstInputCredit, setGstInputCredit] = useState('');
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p._id, p])),
    [products]
  );

  const initForProduct = (prod) => {
    if (prod) {
      setSupplierName(prod.supplierName || '');
      setCostPrice(String(prod.variants?.[0]?.costPrice ?? 0));
      const existingColors = [...new Set((prod.variants || []).map((v) => v.color).filter(Boolean))];
      const existingSizes = [
        ...new Set((prod.variants || []).map((v) => String(v.size || '').trim()).filter(Boolean)),
      ];
      setActiveSizes(existingSizes.length > 0 ? sortSizes(existingSizes) : DEFAULT_SIZES);
      setColorRows(
        existingColors.length > 0
          ? existingColors.map((c) => makeColorRow(c))
          : [makeColorRow('Black')]
      );
    } else {
      setSupplierName('');
      setCostPrice('170');
      setActiveSizes(DEFAULT_SIZES);
      setColorRows([makeColorRow('Black')]);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setNotes('');
    setCustomSizeInput('');
    setShowPresetPicker(false);
    setAlsoLogExpense(false);
    setInvoiceNumber('');
    setGstInputCredit('');
    setPaymentMode('Bank Transfer');
    const chosenId = initialProductId || products[0]?._id || '';
    setProductId(chosenId);
    setLotDate(new Date().toISOString().slice(0, 10));

    const prod = products.find((p) => p._id === chosenId);
    initForProduct(prod);
  }, [isOpen, initialProductId, products]);

  const activeSizeKeys = useMemo(() => sortSizes(activeSizes), [activeSizes]);

  const selectedProduct = productMap.get(productId);

  const summary = useMemo(() => {
    let addedQty = 0;
    for (const row of colorRows) {
      for (const sz of activeSizeKeys) {
        addedQty += Math.max(0, Number(row.sizes?.[sz]) || 0);
      }
    }
    const unitCost = Math.max(0, Number(costPrice) || 0);
    const tagUnitCost = Math.max(0, Number(selectedProduct?.extraTagPackingCost) || 0);
    const lotValue = addedQty * unitCost;
    const readyUnitCost = unitCost + tagUnitCost;
    const newTotalStock = (Number(selectedProduct?.totalStock) || 0) + addedQty;
    return { addedQty, lotValue, tagUnitCost, readyUnitCost, newTotalStock };
  }, [colorRows, activeSizeKeys, costPrice, selectedProduct]);

  if (!isOpen) return null;

  const handleProductPick = (nextId) => {
    setProductId(nextId);
    initForProduct(productMap.get(nextId));
  };

  const toggleSizeOption = (sz) => {
    setActiveSizes((prev) => {
      if (prev.includes(sz)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== sz);
      }
      return sortSizes([...prev, sz]);
    });
  };

  const handleAddCustomSize = () => {
    const clean = customSizeInput.trim();
    if (!clean) return;
    const normalized = clean.length <= 4 && !/^\d+$/.test(clean) ? clean.toUpperCase() : clean;
    if (!activeSizes.includes(normalized)) {
      setActiveSizes((prev) => sortSizes([...prev, normalized]));
    }
    setCustomSizeInput('');
  };

  const handleSizeQtyChange = (idx, sizeKey, rawVal) => {
    const cleanQty = rawVal === '' ? '' : Math.max(0, Number(rawVal) || 0);
    setColorRows((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, sizes: { ...row.sizes, [sizeKey]: cleanQty } } : row
      )
    );
  };

  const handleAddColor = (presetColor = '') => {
    const used = new Set(colorRows.map((r) => r.color.trim().toLowerCase()));
    const nextColor =
      presetColor ||
      PRESET_COLORS.find((c) => !used.has(c.toLowerCase())) ||
      `Color ${colorRows.length + 1}`;
    setColorRows((prev) => [...prev, makeColorRow(nextColor)]);
    setShowPresetPicker(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!productId) {
      setError(t('modals.addLot.errDesignReq'));
      return;
    }

    const cleanColorSizes = colorRows
      .map((row) => {
        const cleanedSizes = {};
        for (const sz of activeSizeKeys) {
          const q = Math.max(0, Number(row.sizes?.[sz]) || 0);
          if (q > 0) cleanedSizes[sz] = q;
        }
        return { color: String(row.color || '').trim(), sizes: cleanedSizes };
      })
      .filter((r) => r.color && Object.keys(r.sizes).length > 0);

    if (cleanColorSizes.length === 0) {
      setError(t('modals.addLot.errQtyReq'));
      return;
    }

    setSaving(true);
    try {
      await onSaveLot(productId, {
        lotDate,
        supplierName: supplierName.trim(),
        notes: notes.trim(),
        costPrice: costPrice === '' ? undefined : Math.max(0, Number(costPrice) || 0),
        colorSizes: cleanColorSizes,
        ...(alsoLogExpense && summary.lotValue > 0
          ? {
              expenseEntry: {
                title: `${selectedProduct?.title || 'Garment Lot'} (${summary.addedQty} pcs)`,
                category: 'Garment Purchase',
                platform: 'All',
                amount: summary.lotValue,
                gstInputCredit: Math.max(0, Number(gstInputCredit) || 0),
                expenseDate: lotDate,
                vendorName: supplierName.trim(),
                invoiceNumber: invoiceNumber.trim(),
                paymentMode,
                notes: notes.trim(),
              },
            }
          : {}),
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.addLot.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-sky-100 bg-gradient-to-r from-sky-50/80 via-white to-emerald-50/60 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {selectedProduct ? (
              <ProductThumb
                imageUrl={selectedProduct.imageUrl}
                title={selectedProduct.title}
                subtitle={selectedProduct.supplierName || t('inventory.directLot')}
                size="md"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                <PackagePlus className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t('modals.addLot.title')}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {t('modals.addLot.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  {t('modals.addLot.selectDesignLabel')}
                </label>
                {onSwitchToNewDesign && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSwitchToNewDesign();
                    }}
                    className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    {t('modals.addLot.newDesignInstead')}
                  </button>
                )}
              </div>
              <MuiSelectField
                className="mt-1.5"
                value={productId}
                onChange={(e) => handleProductPick(e.target.value)}
                ariaLabel={t('modals.addLot.selectDesignLabel')}
              >
                {products.length === 0 && (
                  <MuiMenuItem value="" disabled>
                    —
                  </MuiMenuItem>
                )}
                {products.map((p) => (
                  <MuiMenuItem key={p._id} value={p._id}>
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <ProductThumb imageUrl={p.imageUrl} title={p.title} size="xs" zoomable={false} />
                      <span className="truncate">
                        {p.title} ({t('modals.addLot.inStockSuffix', { count: p.totalStock })})
                      </span>
                    </span>
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.addLot.lotDateLabel')}
              </label>
              <MuiDatePickerField
                className="mt-1.5"
                required
                value={lotDate}
                onChange={setLotDate}
                ariaLabel={t('modals.addLot.lotDateLabel')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.addLot.supplierLabel')}
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={t('modals.addLot.supplierPlaceholder')}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.addLot.wholesaleCostLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.addLot.notesLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('modals.addLot.notesPlaceholder')}
              className={inputCls}
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {t('modals.addLot.sizesHeading')}
              </h4>
              <button
                type="button"
                onClick={() => setShowPresetPicker((prev) => !prev)}
                aria-expanded={showPresetPicker}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" /> {t('modals.addLot.addColorBtn')}
              </button>
            </div>

            {showPresetPicker && (
              <div className="sd-dropdown-enter rounded-xl border border-emerald-200/80 bg-white p-3 shadow-md space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                    {t('modals.product.quickPresets')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPresetPicker(false)}
                    aria-label={t('common.close')}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_COLORS.map((preset) => {
                    const dot = getDotStyle(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddColor(preset)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400"
                      >
                        <span
                          className={`h-2 w-2 rounded-full border ${dot.border}`}
                          style={{ backgroundColor: dot.hex }}
                        />
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handleAddColor('')}
                  className="w-full rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  {t('modals.product.customColorRow')}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                {t('modals.product.activeSizesLabel')}
              </span>
              {QUICK_SIZE_PRESETS.map((sz) => {
                const isOn = activeSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => toggleSizeOption(sz)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      isOn
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {sz === 'Free Size' ? t('common.freeShort') : sz}
                  </button>
                );
              })}

              <div className="inline-flex items-center gap-1 ml-auto">
                <input
                  type="text"
                  value={customSizeInput}
                  onChange={(e) => setCustomSizeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSize();
                    }
                  }}
                  placeholder={t('modals.product.customSizePlaceholder')}
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSize}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  + {t('modals.product.addSizeShort')}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {colorRows.map((row, idx) => {
                const dot = getDotStyle(row.color);
                const rowTotal = activeSizeKeys.reduce(
                  (sum, sz) => sum + Math.max(0, Number(row.sizes?.[sz]) || 0),
                  0
                );

                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 sm:w-36 shrink-0">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      <input
                        type="text"
                        list="sellerdesk-lot-color-presets"
                        value={row.color}
                        onChange={(e) =>
                          setColorRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, color: e.target.value } : r))
                          )
                        }
                        placeholder={t('modals.addLot.colorPlaceholder')}
                        className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSizeKeys.map((sz) => (
                        <div key={sz} className="flex items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {sz === 'Free Size' ? t('common.freeShort') : sz}
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={row.sizes?.[sz] ?? 0}
                            onChange={(e) => handleSizeQtyChange(idx, sz, e.target.value)}
                            className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 tabular-nums">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        +{rowTotal} {t('common.pcs')}
                      </span>
                      {colorRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setColorRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={t('common.delete')}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <datalist id="sellerdesk-lot-color-presets">
                {PRESET_COLORS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoLogExpense}
                onChange={(e) => setAlsoLogExpense(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-semibold text-slate-800">
                {t('modals.addLot.alsoLogExpenseLabel')}
              </span>
            </label>

            {alsoLogExpense && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    {t('modals.expense.invoiceLabel')}
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="BILL-104"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    {t('modals.expense.gstItcLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={gstInputCredit}
                    onChange={(e) => setGstInputCredit(e.target.value)}
                    placeholder="0"
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    {t('modals.expense.paymentModeLabel')}
                  </label>
                  <MuiSelectField
                    className="mt-1.5"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    ariaLabel={t('modals.expense.paymentModeLabel')}
                  >
                    <MuiMenuItem value="Bank Transfer">Bank Transfer</MuiMenuItem>
                    <MuiMenuItem value="UPI">UPI</MuiMenuItem>
                    <MuiMenuItem value="Cash">Cash</MuiMenuItem>
                    <MuiMenuItem value="Card">Card</MuiMenuItem>
                  </MuiSelectField>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 tabular-nums">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.addLot.incomingQtyLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-emerald-700">
                +{summary.addedQty} {t('common.pcs')}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.addLot.lotValueLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {fmtINR(summary.lotValue)}
              </p>
              {summary.tagUnitCost > 0 && (
                <p className="text-[11px] font-medium text-emerald-700">
                  {t('modals.addLot.readyPerPcHint', {
                    cost: fmtINR(summary.readyUnitCost),
                    tag: fmtINR(summary.tagUnitCost),
                  })}
                </p>
              )}
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.addLot.newBalanceLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {summary.newTotalStock} {t('common.pcs')}
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {t('modals.addLot.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
