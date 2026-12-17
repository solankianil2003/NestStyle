import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PackagePlus, Plus, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const STANDARD_SIZES = ['M', 'L', 'XL', 'XXL'];

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-slate-300' },
  { match: 'grey', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'gray', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-200' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-200' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-200' },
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
  const { t } = useLanguage();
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
        costPrice: costPrice === '' ? undefined : Math.max(0, Number(costPrice) || 0),
        colorSizes: cleanColorSizes,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t('modals.addLot.title')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('modals.addLot.subtitle')}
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
              <select
                value={productId}
                onChange={(e) => handleProductPick(e.target.value)}
                className={inputCls}
              >
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title} ({t('modals.addLot.inStockSuffix', { count: p.totalStock })})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.addLot.lotDateLabel')}
              </label>
              <input
                type="date"
                value={lotDate}
                onChange={(e) => setLotDate(e.target.value)}
                required
                className={inputCls}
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

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {t('modals.addLot.sizesHeading')}
              </h4>
              <div className="flex items-center gap-2">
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
                  onClick={handleAddColor}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" /> {t('modals.addLot.addColorBtn')}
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
                        <div key={sz} className="flex items-center gap-1.5">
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
            </div>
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
    </div>
  );
}
