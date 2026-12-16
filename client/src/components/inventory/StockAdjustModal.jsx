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
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <h3 className="text-base font-bold text-white truncate pr-2">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          <div className="rounded-xl border border-white/[0.07] bg-[#0D101B] px-4 py-2.5 text-xs text-slate-400">
            Current Stock:{' '}
            <strong className="text-white tabular-nums">
              {context.variant
                ? `${context.variant.stock} pcs`
                : `${context.item.currentStock} ${context.item.unit}`}
            </strong>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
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
              className={`${inputCls} tabular-nums`}
              required
            />
          </div>

          {(isBundle || isVariantRestock) && (
            <div>
              <label className="block text-xs font-semibold text-slate-300">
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
                className={`${inputCls} tabular-nums`}
              />
              {previewPerUnit && (
                <p className="mt-1 text-xs font-semibold text-indigo-400 tabular-nums">
                  Bundle Rate: ₹{previewPerUnit} / {context.item.unit}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300">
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

          <div className="flex justify-end gap-3 border-t border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/[0.08] bg-[#161B2E] px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                isWastage || isVariantAdjust
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-indigo-600 hover:bg-indigo-500'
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
