import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Plus, Shirt, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const STANDARD_SIZES = ['M', 'L', 'XL', 'XXL'];

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-slate-300' },
  { match: 'charcoal', hex: '#374151', border: 'border-slate-300' },
  { match: 'grey', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'gray', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-200' },
  { match: 'blue', hex: '#2563EB', border: 'border-blue-200' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-200' },
  { match: 'green', hex: '#15803D', border: 'border-emerald-200' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-200' },
  { match: 'red', hex: '#DC2626', border: 'border-red-200' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
  { match: 'beige', hex: '#D6C7B2', border: 'border-amber-200' },
  { match: 'brown', hex: '#78350F', border: 'border-amber-300' },
  { match: 'pink', hex: '#EC4899', border: 'border-pink-200' },
  { match: 'purple', hex: '#7C3AED', border: 'border-violet-200' },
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

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function makeColorRow(color = 'Black', sizesObj = {}) {
  return {
    color,
    sizes: {
      M: sizesObj.M ?? 0,
      L: sizesObj.L ?? 0,
      XL: sizesObj.XL ?? 0,
      XXL: sizesObj.XXL ?? 0,
      'Free Size': sizesObj['Free Size'] ?? 0,
    },
  };
}

export default function ProductModal({
  isOpen,
  initialProduct,
  defaultExtraCost = 12,
  onClose,
  onSave,
}) {
  const { t } = useLanguage();
  const isEditing = Boolean(initialProduct?._id);
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [costPrice, setCostPrice] = useState('170');
  const [extraTagPackingCost, setExtraTagPackingCost] = useState(String(defaultExtraCost ?? 12));
  const [includeFreeSize, setIncludeFreeSize] = useState(false);
  const [colorRows, setColorRows] = useState([makeColorRow('Black')]);
  const [showPresetPicker, setShowPresetPicker] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setShowPresetPicker(false);

    if (initialProduct) {
      setTitle(initialProduct.title || '');
      setSupplierName(initialProduct.supplierName || '');
      setPurchaseDate(
        initialProduct.purchaseDate
          ? new Date(initialProduct.purchaseDate).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      const firstVar = initialProduct.variants?.[0];
      setCostPrice(String(firstVar?.costPrice ?? 0));
      setExtraTagPackingCost(
        String(initialProduct.extraTagPackingCost ?? defaultExtraCost ?? 12)
      );

      const byColor = new Map();
      let hasFreeSize = false;
      for (const v of initialProduct.variants || []) {
        const cName = v.color || 'Default';
        if (!byColor.has(cName)) {
          byColor.set(cName, makeColorRow(cName));
        }
        const entry = byColor.get(cName);
        if (v.size === 'Free Size') {
          hasFreeSize = true;
          entry.sizes['Free Size'] = Number(v.stock) || 0;
        } else {
          entry.sizes[v.size] = Number(v.stock) || 0;
        }
      }
      setIncludeFreeSize(hasFreeSize);
      setColorRows(byColor.size > 0 ? Array.from(byColor.values()) : [makeColorRow('Black')]);
    } else {
      setTitle('');
      setSupplierName('');
      setPurchaseDate(new Date().toISOString().slice(0, 10));
      setCostPrice('170');
      setExtraTagPackingCost(String(defaultExtraCost ?? 12));
      setIncludeFreeSize(false);
      setColorRows([makeColorRow('Black')]);
    }
  }, [isOpen, initialProduct, defaultExtraCost]);

  const activeSizeKeys = useMemo(
    () => (includeFreeSize ? [...STANDARD_SIZES, 'Free Size'] : STANDARD_SIZES),
    [includeFreeSize]
  );

  const summary = useMemo(() => {
    const wCost = Math.max(0, Number(costPrice) || 0);
    const extraCost = Math.max(0, Number(extraTagPackingCost) || 0);

    let totalPcs = 0;
    let activeColors = 0;

    for (const row of colorRows) {
      let rowTotal = 0;
      for (const sz of activeSizeKeys) {
        rowTotal += Math.max(0, Number(row.sizes?.[sz]) || 0);
      }
      for (const [sz, qty] of Object.entries(row.sizes || {})) {
        if (!STANDARD_SIZES.includes(sz) && sz !== 'Free Size') {
          rowTotal += Math.max(0, Number(qty) || 0);
        }
      }
      if (row.color.trim() && rowTotal > 0) activeColors += 1;
      totalPcs += rowTotal;
    }

    const trueCostPerPc = round2(wCost + extraCost);
    const lotValue = round2(totalPcs * wCost);

    return {
      wCost,
      extraCost,
      trueCostPerPc,
      totalPcs,
      activeColors: activeColors || colorRows.filter((r) => r.color.trim()).length,
      lotValue,
    };
  }, [colorRows, activeSizeKeys, costPrice, extraTagPackingCost]);

  if (!isOpen) return null;

  const handleAddColor = (presetColor = '') => {
    const usedNames = new Set(colorRows.map((r) => r.color.trim().toLowerCase()));
    const nextColor =
      presetColor ||
      PRESET_COLORS.find((c) => !usedNames.has(c.toLowerCase())) ||
      `Color ${colorRows.length + 1}`;
    setColorRows((prev) => [...prev, makeColorRow(nextColor)]);
    setShowPresetPicker(false);
  };

  const handleColorNameChange = (idx, nextName) => {
    setColorRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, color: nextName } : row))
    );
  };

  const handleSizeQtyChange = (idx, sizeKey, rawVal) => {
    const cleanQty = rawVal === '' ? '' : Math.max(0, Number(rawVal) || 0);
    setColorRows((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              sizes: { ...row.sizes, [sizeKey]: cleanQty },
            }
          : row
      )
    );
  };

  const handleRemoveColor = (idx) => {
    setColorRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError(t('modals.product.errTitleReq'));
      return;
    }

    const cleanColorSizes = colorRows
      .map((row) => {
        const cleanedSizes = {};
        for (const [sz, val] of Object.entries(row.sizes || {})) {
          if (sz === 'Free Size' && !includeFreeSize) continue;
          const q = Math.max(0, Number(val) || 0);
          if (q > 0) cleanedSizes[sz] = q;
        }
        return {
          color: String(row.color || '').trim(),
          sizes: cleanedSizes,
        };
      })
      .filter((r) => r.color && Object.keys(r.sizes).length > 0);

    if (cleanColorSizes.length === 0) {
      setError(t('modals.product.errColorQtyReq'));
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          supplierName: supplierName.trim(),
          purchaseDate,
          costPrice: Math.max(0, Number(costPrice) || 0),
          extraTagPackingCost: Math.max(0, Number(extraTagPackingCost) || 0),
          colorSizes: cleanColorSizes,
        },
        initialProduct?._id
      );
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.product.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
              <Shirt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isEditing ? t('modals.product.editTitle') : t('modals.product.addTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('modals.product.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Row 1 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.designNameLabel')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('modals.product.designNamePlaceholder')}
                required
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {t('modals.product.designNameHint')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.supplierLabel')}
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={t('modals.product.supplierPlaceholder')}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.purchaseDateLabel')}
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.wholesaleCostLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="170"
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.extraTagCostLabel')}
              </label>
              <div className="relative mt-1.5">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={extraTagPackingCost}
                  onChange={(e) => setExtraTagPackingCost(e.target.value)}
                  placeholder="12"
                  className="block w-full rounded-xl border border-slate-200 bg-white py-2 pl-3.5 pr-36 text-sm font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {t('modals.product.trueCostBadge', { cost: summary.trueCostPerPc })}
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Available Colors & Sizes Stock */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {t('modals.product.colorsStockTitle')}
              </h4>

              <div className="flex items-center gap-2 relative">
                <button
                  type="button"
                  onClick={() => setIncludeFreeSize((prev) => !prev)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    includeFreeSize
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {includeFreeSize ? `✓ ${t('common.freeSize')}` : `+ ${t('common.freeSize')}`}
                </button>

                <button
                  type="button"
                  onClick={() => setShowPresetPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" /> {t('modals.product.addColorBtn')}
                </button>

                {showPresetPicker && (
                  <div className="absolute right-0 top-9 z-20 w-56 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl space-y-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      {t('modals.product.quickPresets')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_COLORS.map((preset) => {
                        const dot = getDotStyle(preset);
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleAddColor(preset)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400"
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
                      className="w-full rounded-lg border border-emerald-200 bg-emerald-50 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      {t('modals.product.customColorRow')}
                    </button>
                  </div>
                )}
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
                        list="sellerdesk-color-presets"
                        value={row.color}
                        onChange={(e) => handleColorNameChange(idx, e.target.value)}
                        placeholder={t('modals.product.colorPlaceholder')}
                        className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none border-b border-transparent focus:border-emerald-500 pb-0.5"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSizeKeys.map((sz) => (
                        <div key={sz} className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {sz === 'Free Size' ? t('common.freeShort') : sz}
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={row.sizes?.[sz] ?? 0}
                            onChange={(e) => handleSizeQtyChange(idx, sz, e.target.value)}
                            aria-label={`${row.color} ${sz}`}
                            className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 tabular-nums">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        {rowTotal} {t('common.pcs')}
                      </span>
                      {colorRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColor(idx)}
                          aria-label={`${t('common.delete')} ${row.color}`}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <datalist id="sellerdesk-color-presets">
                {PRESET_COLORS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Bottom Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 tabular-nums">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.totalStockLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {t('modals.product.colorsSummary', {
                  total: summary.totalPcs,
                  count: summary.activeColors,
                  unit:
                    summary.activeColors === 1
                      ? t('modals.product.colorSingular')
                      : t('modals.product.colorPlural'),
                })}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.lotValueLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {fmtINR(summary.lotValue)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.trueUnitCostLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-emerald-700">
                ₹{summary.trueCostPerPc}/{t('common.pc')}{' '}
                <span className="text-[11px] font-normal text-slate-500">
                  {t('modals.product.inclTagPack')}
                </span>
              </p>
            </div>
          </div>

          {/* Footer */}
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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {t('modals.product.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
