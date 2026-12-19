import { useEffect, useState } from 'react';
import { Loader2, Minus, Plus, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

export default function StockAdjustModal({ context, onClose, onConfirm }) {
  const { t, tEnum } = useLanguage();
  const [variantAction, setVariantAction] = useState('variant-adjust');
  const [qty, setQty] = useState(10);
  const [unitOrBundleCost, setUnitOrBundleCost] = useState('');
  const [reason, setReason] = useState('');
  const [alsoLogExpense, setAlsoLogExpense] = useState(false);
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!context) return;
    setError('');
    setReason('');
    setAlsoLogExpense(false);
    setPaymentMode('UPI');
    if (context.mode === 'pkg-bundle') {
      const unitNow = context.item.unit || 'pcs';
      const prevBundleQty = Number(context.item.lastBundleQty) || 0;
      const sensibleDefaultQty =
        prevBundleQty > 1
          ? prevBundleQty
          : unitNow === 'pcs' || unitNow === 'sheets'
            ? 100
            : 1;
      setQty(sensibleDefaultQty);
      setUnitOrBundleCost(
        context.item.lastBundleCost > 0 ? String(context.item.lastBundleCost) : ''
      );
    } else if (context.mode === 'pkg-wastage') {
      setQty(5);
      setUnitOrBundleCost('');
    } else if (context.mode === 'variant-restock') {
      setVariantAction('variant-restock');
      setQty(5);
      setUnitOrBundleCost(String(context.variant.costPrice ?? 0));
    } else {
      const stockNow = Number(context.variant?.stock) || 0;
      const defaultMode = stockNow <= 0 ? 'variant-restock' : 'variant-adjust';
      setVariantAction(defaultMode);
      setQty(stockNow <= 0 ? 5 : 1);
      setUnitOrBundleCost(defaultMode === 'variant-restock' ? String(context.variant?.costPrice ?? 0) : '');
    }
  }, [context]);

  if (!context) return null;

  const activeMode = context.variant ? variantAction : context.mode;
  const isBundle = activeMode === 'pkg-bundle';
  const isWastage = activeMode === 'pkg-wastage';
  const isVariantRestock = activeMode === 'variant-restock';
  const isVariantAdjust = activeMode === 'variant-adjust';

  const variantLabel = context.variant
    ? `${context.variant.color || ''} • ${context.variant.size || ''}`.trim()
    : '';

  const title = isBundle
    ? t('modals.stockAdjust.titleBundle', { name: context.item.name })
    : isWastage
      ? t('modals.stockAdjust.titleWastage', { name: context.item.name })
      : isVariantRestock
        ? t('modals.stockAdjust.titleRestock', { sku: variantLabel || context.variant.sku })
        : t('modals.stockAdjust.titleAdjust', { sku: variantLabel || context.variant.sku });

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
        context: { ...context, mode: activeMode },
        qty: numericQty,
        costValue: unitOrBundleCost === '' ? undefined : Number(unitOrBundleCost),
        reason: reason.trim(),
        alsoLogExpense: isBundle && alsoLogExpense,
        paymentMode,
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
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="min-w-0 pr-2">
            <h3 className="text-base font-bold text-slate-900 truncate">{title}</h3>
            {context.product?.title && (
              <p className="text-xs text-slate-500 truncate">{context.product.title}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {context.variant && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
              <button
                type="button"
                onClick={() => {
                  setVariantAction('variant-adjust');
                  setUnitOrBundleCost('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  isVariantAdjust
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Minus className="h-3.5 w-3.5" />
                {t('modals.stockAdjust.modeDeduct')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVariantAction('variant-restock');
                  setUnitOrBundleCost(String(context.variant.costPrice ?? 0));
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  isVariantRestock
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('modals.stockAdjust.modeRestock')}
              </button>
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

          {isBundle && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoLogExpense}
                  onChange={(e) => setAlsoLogExpense(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs font-semibold text-slate-800">
                  {t('modals.stockAdjust.alsoLogPkgExpense')}
                </span>
              </label>

              {alsoLogExpense && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    {t('modals.expense.paymentModeLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiSelectField
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      ariaLabel={t('modals.expense.paymentModeLabel')}
                    >
                      <MuiMenuItem value="UPI">UPI</MuiMenuItem>
                      <MuiMenuItem value="Cash">Cash</MuiMenuItem>
                      <MuiMenuItem value="Bank Transfer">Bank Transfer</MuiMenuItem>
                      <MuiMenuItem value="Card">Card</MuiMenuItem>
                    </MuiSelectField>
                  </div>
                </div>
              )}
            </div>
          )}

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
    </ModalPortal>
  );
}
