import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PackagePlus, Plus, Trash2, X } from 'lucide-react';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const STANDARD_SIZES = ['M', 'L', 'XL', 'XXL'];

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-white/25' },
  { match: 'grey', hex: '#6B7280', border: 'border-white/15' },
  { match: 'gray', hex: '#6B7280', border: 'border-white/15' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-400/30' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-400/25' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-400/25' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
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
    sizes: { M: 0, L: 0, XL: 0, XXL: 0, 'Free Size': 0 },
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
  const today = new Date().toISOString().slice(0, 10);

  const [productId, setProductId] = useState('');
  const [lotDate, setLotDate] = useState(today);
  const [supplierName, setSupplierName] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [includeFreeSize, setIncludeFreeSize] = useState(false);
  const [colorRows, setColorRows] = useState([makeColorRow('Black')]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p._id, p])),
    [products]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    const chosenId = initialProductId || products[0]?._id || '';
    setProductId(chosenId);
    setLotDate(new Date().toISOString().slice(0, 10));

    const prod = products.find((p) => p._id === chosenId);
    if (prod) {
      setSupplierName(prod.supplierName || '');
      setCostPrice(String(prod.variants?.[0]?.costPrice ?? 0));
      const existingColors = [...new Set((prod.variants || []).map((v) => v.color).filter(Boolean))];
      setIncludeFreeSize((prod.variants || []).some((v) => v.size === 'Free Size'));
      setColorRows(
        existingColors.length > 0
          ? existingColors.map((c) => makeColorRow(c))
          : [makeColorRow('Black')]
      );
    } else {
      setSupplierName('');
      setCostPrice('170');
      setIncludeFreeSize(false);
      setColorRows([makeColorRow('Black')]);
    }
  }, [isOpen, initialProductId, products]);

  const activeSizeKeys = useMemo(
    () => (includeFreeSize ? [...STANDARD_SIZES, 'Free Size'] : STANDARD_SIZES),
    [includeFreeSize]
  );

  const selectedProduct = productMap.get(productId);

  const summary = useMemo(() => {
    let addedQty = 0;
    for (const row of colorRows) {
      for (const sz of activeSizeKeys) {
        addedQty += Math.max(0, Number(row.sizes?.[sz]) || 0);
      }
    }
    const unitCost = Math.max(0, Number(costPrice) || 0);
    const lotValue = addedQty * unitCost;
    const newTotalStock = (Number(selectedProduct?.totalStock) || 0) + addedQty;
    return { addedQty, lotValue, newTotalStock };
  }, [colorRows, activeSizeKeys, costPrice, selectedProduct]);

  if (!isOpen) return null;

  const handleProductPick = (nextId) => {
    setProductId(nextId);
    const prod = productMap.get(nextId);
    if (prod) {
      setSupplierName(prod.supplierName || '');
      setCostPrice(String(prod.variants?.[0]?.costPrice ?? 0));
      const existingColors = [...new Set((prod.variants || []).map((v) => v.color).filter(Boolean))];
      setIncludeFreeSize((prod.variants || []).some((v) => v.size === 'Free Size'));
      setColorRows(
        existingColors.length > 0
          ? existingColors.map((c) => makeColorRow(c))
          : [makeColorRow('Black')]
      );
    }
  };

  const handleSizeQtyChange = (idx, sizeKey, rawVal) => {
    const cleanQty = rawVal === '' ? '' : Math.max(0, Number(rawVal) || 0);
    setColorRows((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, sizes: { ...row.sizes, [sizeKey]: cleanQty } } : row
      )
    );
  };

  const handleAddColor = () => {
    const used = new Set(colorRows.map((r) => r.color.trim().toLowerCase()));
    const nextColor =
      PRESET_COLORS.find((c) => !used.has(c.toLowerCase())) || `Color ${colorRows.length + 1}`;
    setColorRows((prev) => [...prev, makeColorRow(nextColor)]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!productId) {
      setError('Please select a design first.');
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
      setError('Enter at least one non-zero size quantity for this manufacturer lot.');
      return;
    }

    setSaving(true);
    try {
      await onSaveLot(productId, {
        lotDate,
        supplierName: supplierName.trim(),
        costPrice: costPrice === '' ? undefined : Math.max(0, Number(costPrice) || 0),
        colorSizes: cleanColorSizes,
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Failed to add manufacturer lot.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Add Manufacturer Lot (Inward)
              </h3>
              <p className="text-xs text-slate-400">
                Add incoming manufacturer stock by date — auto-updates the Product Date Ledger.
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-300">Select Design *</label>
                {onSwitchToNewDesign && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSwitchToNewDesign();
                    }}
                    className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300"
                  >
                    + New Design Instead
                  </button>
                )}
              </div>
              <select
                value={productId}
                onChange={(e) => handleProductPick(e.target.value)}
                className={inputCls}
              >
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title} ({p.totalStock} pcs in stock)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">Lot Date *</label>
              <input
                type="date"
                value={lotDate}
                onChange={(e) => setLotDate(e.target.value)}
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
              <label className="block text-xs font-semibold text-slate-300">
                Wholesale Cost / pc (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-white">
                Incoming Lot Color &amp; Size Quantities
              </h4>
              <div className="flex items-center gap-2">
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
                  onClick={handleAddColor}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#161B2E] px-3 py-1 text-xs font-semibold text-indigo-300 hover:border-indigo-500/40"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Color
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
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 sm:w-36 shrink-0">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      <input
                        type="text"
                        value={row.color}
                        onChange={(e) =>
                          setColorRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, color: e.target.value } : r))
                          )
                        }
                        placeholder="Color"
                        className="w-full bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none"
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
                            className="w-14 rounded-lg border border-white/[0.08] bg-[#141928] px-2 py-1.5 text-center text-xs font-bold text-white tabular-nums focus:border-indigo-500/60 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 tabular-nums">
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                        +{rowTotal} pcs
                      </span>
                      {colorRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setColorRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-indigo-500/25 bg-[#151B33] p-4 tabular-nums">
            <div>
              <p className="text-[11px] font-medium text-slate-400">Incoming Lot Qty:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-emerald-400">
                +{summary.addedQty} pcs
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">Lot Purchase Value:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-white">
                {fmtINR(summary.lotValue)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">New Design Balance:</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-white">
                {summary.newTotalStock} pcs
              </p>
            </div>
          </div>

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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-[#6366F1] px-5 py-2.5 sm:py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Save Manufacturer Lot
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
