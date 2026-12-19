import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

export default function ReturnStatusModal({ context, onClose, onConfirm }) {
  const { t, tEnum } = useLanguage();
  const [initialCondition, setInitialCondition] = useState('Pending QC');
  const [returnPenaltyFee, setReturnPenaltyFee] = useState('0');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!context) return;
    setError('');
    setNotes(context.order?.notes || '');
    setInitialCondition('Pending QC');
    setReturnPenaltyFee('0');
  }, [context]);

  if (!context) return null;

  const { order, targetStatus } = context;
  const productCost = Number(order.financials?.productCostTotal) || 0;
  const packCost = Number(order.financials?.packagingCostTotal) || 0;
  const penalty = Math.max(0, Number(returnPenaltyFee) || 0);
  const isDamaged = initialCondition === 'Damaged';
  const previewLoss = isDamaged ? productCost + packCost + penalty : packCost + penalty;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onConfirm({
        orderId: order._id,
        status: targetStatus,
        initialCondition,
        restockGarment: !isDamaged,
        returnPenaltyFee: penalty,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.error || err?.message || t('modals.returnStatus.updateFailed')
      );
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
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tEnum('orderStatus', targetStatus)}
              </h3>
              <p className="text-xs text-slate-500">
                {t('modals.returnStatus.subtitle', {
                  orderNumber: order.orderNumber,
                  platform: tEnum('platform', order.platform),
                })}
              </p>
            </div>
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

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.returnStatus.queueLabel')}
            </label>
            <div className="mt-1">
              <MuiSelectField
                value={initialCondition}
                onChange={(e) => setInitialCondition(e.target.value)}
                ariaLabel={t('modals.returnStatus.queueLabel')}
              >
                <MuiMenuItem value="Pending QC">{t('modals.returnStatus.optPending')}</MuiMenuItem>
                <MuiMenuItem value="Needs Wash">{t('modals.returnStatus.optWash')}</MuiMenuItem>
                <MuiMenuItem value="Damaged">{t('modals.returnStatus.optDamaged')}</MuiMenuItem>
              </MuiSelectField>
            </div>
            <p className="mt-1.5 text-xs text-amber-700 leading-relaxed">
              {t('modals.returnStatus.zeroAutoNote')}
            </p>
          </div>

          {isDamaged && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {t('modals.returnStatus.damagedWarn', { cost: productCost.toFixed(2) })}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.returnStatus.penaltyFeeLabel')}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={returnPenaltyFee}
              onChange={(e) => setReturnPenaltyFee(e.target.value)}
              className={`${inputCls} tabular-nums font-semibold`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.returnStatus.reasonLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('modals.returnStatus.reasonPlaceholder')}
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 tabular-nums">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                {t('modals.returnStatus.lossPreviewLabel')}
              </p>
              <p className="text-[11px] text-rose-600">
                {t('modals.returnStatus.lossFormula', {
                  pack: packCost.toFixed(2),
                  penalty: penalty.toFixed(2),
                })}
                {isDamaged
                  ? t('modals.returnStatus.lossGarmentAdd', { garment: productCost.toFixed(2) })
                  : ''}
              </p>
            </div>
            <span className="text-lg font-bold text-rose-600">−₹{previewLoss.toFixed(2)}</span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('modals.returnStatus.sendToQcBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
