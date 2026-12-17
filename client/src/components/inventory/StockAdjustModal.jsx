import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

export default function StockAdjustModal({ context, onClose, onConfirm }) {
  const { t, tEnum } = useLanguage();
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
    ? t('modals.stockAdjust.titleBundle', { name: context.item.name })
    : isWastage
      ? t('modals.stockAdjust.titleWastage', { name: context.item.name })
      : isVariantRestock
        ? t('modals.stockAdjust.titleRestock', { sku: context.variant.sku })
        : t('modals.stockAdjust.titleAdjust', { sku: context.variant.sku });

  const unitLabel = context.item ? tEnum('unit', context.item.unit) : t('common.pcs');

  const previewPerUnit =
    isBundle && Number(qty) > 0 && Number(unitOrBundleCost) > 0
      ? (Number(unitOrBundleCost) / Number(qty)).toFixed(2)
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const numericQty = Number(qty);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError(t('modals.stockAdjust.errQtyGt0'));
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
      setError(err?.response?.data?.error || err?.message || t('modals.stockAdjust.saveFailed'));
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
            aria-label={t('common.closeModal')}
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
            {t('modals.stockAdjust.currentStock')}{' '}
            <strong className="text-slate-900 tabular-nums">
              {context.variant
                ? `${context.variant.stock} ${t('common.pcs')}`
                : `${context.item.currentStock} ${unitLabel}`}
            </strong>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {isBundle
                ? t('modals.stockAdjust.qtyBundle', { unit: unitLabel })
                : isWastage || isVariantAdjust
                  ? t('modals.stockAdjust.qtyDeduct')
                  : t('modals.stockAdjust.qtyAdd')}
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
                {isBundle ? t('modals.stockAdjust.costBundle') : t('modals.stockAdjust.costUnit')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitOrBundleCost}
                onChange={(e) => setUnitOrBundleCost(e.target.value)}
                placeholder={isBundle ? 'e.g. 240' : t('common.optional')}
                required={isBundle}
                className={`${inputCls} tabular-nums font-semibold`}
              />
              {previewPerUnit && (
                <p className="mt-1 text-xs font-semibold text-emerald-700 tabular-nums">
                  {t('modals.stockAdjust.bundleRate', {
                    rate: previewPerUnit,
                    unit: unitLabel,
                  })}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {isWastage || isVariantAdjust
                ? t('modals.stockAdjust.reasonWastageOrAdjust')
                : t('modals.stockAdjust.reasonPurchase')}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isWastage
                  ? t('modals.stockAdjust.placeholderWastage')
                  : isVariantAdjust
                    ? t('modals.stockAdjust.placeholderAdjust')
                    : t('modals.stockAdjust.placeholderRestock')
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
              {t('common.cancel')}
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
              {t('modals.stockAdjust.confirmBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
