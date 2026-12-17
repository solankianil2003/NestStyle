import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';

export default function StockAdjustModal({ context, onClose, onConfirm }) {
  const [qty, setQty] = useState(10);
  const [unitOrBundleCost, setUnitOrBundleCost] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!context) return;
    setError('');
    setReason('');
    if (context.mode === 'pkg-bundle') {
      setQty(context.item.lastBundleQty || 100);
      setUnitOrBundleCost(
        context.item.lastBundleCost > 0 ? String(context.item.lastBundleCost) : ''
      );
    } else if (context.mode === 'pkg-wastage') {
      setQty(5);
      setUnitOrBundleCost('');
    } else if (context.mode === 'variant-restock') {
      setQty(10);
      setUnitOrBundleCost(String(context.variant.costPrice ?? 0));
    } else {
      setQty(1);
      setUnitOrBundleCost('');
    }
  }, [context]);

  if (!context) return null;

  const isBundle = context.mode === 'pkg-bundle';
  const isWastage = context.mode === 'pkg-wastage';
  const isVariantRestock = context.mode === 'variant-restock';
  const isVariantAdjust = context.mode === 'variant-adjust';

  const title = isBundle
    ? `Add Bundle Purchase — ${context.item.name}`
    : isWastage
      ? `Log Wastage / Damage — ${context.item.name}`
      : isVariantRestock
        ? `Restock SKU — ${context.variant.sku}`
        : `Deduct / Adjust SKU — ${context.variant.sku}`;

  const previewPerUnit =
    isBundle && Number(qty) > 0 && Number(unitOrBundleCost) > 0
      ? (Number(unitOrBundleCost) / Number(qty)).toFixed(2)
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const numericQty = Number(qty);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await onConfirm({
        context,
        qty: numericQty,
        costValue: unitOrBundleCost === '' ? undefined : Number(unitOrBundleCost),
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Failed to update stock.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900 truncate pr-2">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
            Current Stock:{' '}
            <strong className="text-slate-900 tabular-nums">
              {context.variant
                ? `${context.variant.stock} pcs`
                : `${context.item.currentStock} ${context.item.unit}`}
            </strong>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {isBundle
                ? `Bundle Quantity (${context.item.unit}) *`
                : isWastage || isVariantAdjust
                  ? 'Quantity to Deduct *'
                  : 'Quantity to Add *'}
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={`${inputCls} tabular-nums font-semibold`}
              required
            />
          </div>

          {(isBundle || isVariantRestock) && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {isBundle ? 'Total Bundle Cost (₹) *' : 'Purchase Cost / Pc (₹)'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitOrBundleCost}
                onChange={(e) => setUnitOrBundleCost(e.target.value)}
                placeholder={isBundle ? 'e.g. 240' : 'Optional'}
                required={isBundle}
                className={`${inputCls} tabular-nums font-semibold`}
              />
              {previewPerUnit && (
                <p className="mt-1 text-xs font-semibold text-emerald-700 tabular-nums">
                  Bundle Rate: ₹{previewPerUnit} / {context.item.unit}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {isWastage || isVariantAdjust ? 'Reason / Damage Note' : 'Purchase Note (Optional)'}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isWastage
                  ? 'e.g. Torn pouches / printer jam'
                  : isVariantAdjust
                    ? 'e.g. Defective piece removed / sample'
                    : 'e.g. Wholesale market restock'
              }
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                isWastage || isVariantAdjust
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Update
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
