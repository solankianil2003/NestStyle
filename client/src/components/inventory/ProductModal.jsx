import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Plus, Shirt, Trash2, X } from 'lucide-react';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const STANDARD_SIZES = ['M', 'L', 'XL', 'XXL'];

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-white/25' },
  { match: 'charcoal', hex: '#374151', border: 'border-white/20' },
  { match: 'grey', hex: '#6B7280', border: 'border-white/15' },
  { match: 'gray', hex: '#6B7280', border: 'border-white/15' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-400/30' },
  { match: 'blue', hex: '#2563EB', border: 'border-blue-300/30' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-400/25' },
  { match: 'green', hex: '#15803D', border: 'border-emerald-400/25' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-400/25' },
  { match: 'red', hex: '#DC2626', border: 'border-red-300/25' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
  { match: 'beige', hex: '#D6C7B2', border: 'border-amber-200/30' },
  { match: 'brown', hex: '#78350F', border: 'border-amber-600/30' },
  { match: 'pink', hex: '#EC4899', border: 'border-pink-300/30' },
  { match: 'purple', hex: '#7C3AED', border: 'border-violet-300/30' },
];

function getDotStyle(colorName = '') {
  const lower = String(colorName).toLowerCase();
  return (
    COLOR_DOT_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#6366F1',
      border: 'border-indigo-300/30',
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
      setError('Design / Product Name is required.');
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
      setError('Enter at least one color with a size quantity greater than 0.');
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
      setError(err?.response?.data?.error || err?.message || 'Failed to save design.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <Shirt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isEditing ? 'Edit Product / Design' : 'Add Product / Design'}
              </h3>
              <p className="text-xs text-slate-400">
                Purchase-based stock entry — enter wholesale rate and color-wise size counts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-white/[0.08] bg-[#161B2E] p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          {/* Row 1: Design Name, Manufacturer, Purchase Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-300">
                Design / Product Name *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="4-Way Lycra Track Pant"
                required
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Manufacturer / Lot Source
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Surat Wholesale"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {/* Row 2: Purchase Rate + Extra Tag / Packing Cost (No Selling Price) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Wholesale Cost / pc (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="170"
                className={`${inputCls} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Extra Tag / Packing Cost (₹)
              </label>
              <div className="relative mt-1.5">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={extraTagPackingCost}
                  onChange={(e) => setExtraTagPackingCost(e.target.value)}
                  placeholder="12"
                  className="block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] py-2.5 pl-3.5 pr-32 text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 tabular-nums">
                  True Cost: ₹{summary.trueCostPerPc}/pc
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Available Colors & Sizes Stock */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-white">
                Available Colors &amp; Sizes Stock
              </h4>

              <div className="flex items-center gap-2 relative">
                <button
                  type="button"
                  onClick={() => setIncludeFreeSize((prev) => !prev)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    includeFreeSize
                      ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                      : 'border-white/[0.08] bg-[#0D101B] text-slate-400 hover:text-white'
                  }`}
                >
                  {includeFreeSize ? '✓ Free Size' : '+ Free Size'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowPresetPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#161B2E] px-3 py-1 text-xs font-semibold text-indigo-300 hover:border-indigo-500/40 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Color
                </button>

                {showPresetPicker && (
                  <div className="absolute right-0 top-9 z-20 w-56 rounded-xl border border-white/[0.1] bg-[#141928] p-2.5 shadow-2xl space-y-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      Quick Preset Colors
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_COLORS.map((preset) => {
                        const dot = getDotStyle(preset);
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleAddColor(preset)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0D101B] px-2 py-1 text-xs font-medium text-slate-200 hover:border-indigo-500/40"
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
                      className="w-full rounded-lg border border-indigo-500/30 bg-indigo-500/15 py-1 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25"
                    >
                      + Custom Color Row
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
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 sm:w-36 shrink-0">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      <input
                        type="text"
                        list="nextstyle-color-presets"
                        value={row.color}
                        onChange={(e) => handleColorNameChange(idx, e.target.value)}
                        placeholder="Color"
                        className="w-full bg-transparent text-xs sm:text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none border-b border-transparent focus:border-indigo-500/50 pb-0.5"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSizeKeys.map((sz) => (
                        <div key={sz} className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-400">
                            {sz === 'Free Size' ? 'Free' : sz}
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={row.sizes?.[sz] ?? 0}
                            onChange={(e) => handleSizeQtyChange(idx, sz, e.target.value)}
                            aria-label={`${row.color} ${sz} quantity`}
                            className="w-14 rounded-lg border border-white/[0.08] bg-[#141928] px-2 py-1.5 text-center text-xs font-bold text-white tabular-nums focus:border-indigo-500/60 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 tabular-nums">
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                        {rowTotal} pcs
                      </span>
                      {colorRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColor(idx)}
                          aria-label={`Remove ${row.color}`}
                          className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <datalist id="nextstyle-color-presets">
                {PRESET_COLORS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Bottom Live Summary Strip (Purchase-Only) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-indigo-500/25 bg-[#151B33] p-4 tabular-nums">
            <div>
              <p className="text-[11px] font-medium text-slate-400">Total Stock:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-white">
                {summary.totalPcs} pcs ({summary.activeColors}{' '}
                {summary.activeColors === 1 ? 'Color' : 'Colors'})
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-400">Purchase Lot Value:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-white">
                {fmtINR(summary.lotValue)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-400">True Unit Cost:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-emerald-400">
                ₹{summary.trueCostPerPc}/pc{' '}
                <span className="text-[11px] font-normal text-slate-400">(incl. tag/pack)</span>
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-white/[0.08] bg-[#161B2E] px-4 py-2.5 sm:py-2 text-sm font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-[#6366F1] px-5 py-2.5 sm:py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500 disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Save Design &amp; Stock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
