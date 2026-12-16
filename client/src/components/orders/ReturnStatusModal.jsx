import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';

export default function ReturnStatusModal({ context, onClose, onConfirm }) {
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
    setReturnPenaltyFee(context.targetStatus === 'RTO (Courier Return)' ? '0' : '145');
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
      setError(err?.response?.data?.error || err?.message || 'Failed to update return status.');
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
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{targetStatus}</h3>
              <p className="text-xs text-slate-400">
                Batch #{order.orderNumber} • {order.platform}
              </p>
            </div>
          </div>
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

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Return Queue Placement
            </label>
            <select
              value={initialCondition}
              onChange={(e) => setInitialCondition(e.target.value)}
              className={inputCls}
            >
              <option value="Pending QC">Pending QC (Hold — 0 added to sellable stock)</option>
              <option value="Needs Wash">Needs Wash / Repack (Wash Queue)</option>
              <option value="Damaged">Damaged / Unsellable (Book Loss)</option>
            </select>
            <p className="mt-1.5 text-xs text-amber-300/90 leading-relaxed">
              Returned pieces are never auto-added to sellable stock. Approve them inside Inventory
              → Return QC &amp; Wash Queue after physical check.
            </p>
          </div>

          {isDamaged && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Damaged return: Garment cost ₹{productCost.toFixed(2)} will be booked as loss.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Return Shipping Penalty Fee (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={returnPenaltyFee}
              onChange={(e) => setReturnPenaltyFee(e.target.value)}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Return / Damage Reason (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Customer refused COD / stain needs wash"
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 tabular-nums">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                Immediate Loss Preview
              </p>
              <p className="text-[11px] text-rose-200/80">
                Pack: ₹{packCost.toFixed(2)} + Penalty: ₹{penalty.toFixed(2)}
                {isDamaged ? ` + Garment: ₹${productCost.toFixed(2)}` : ''}
              </p>
            </div>
            <span className="text-lg font-bold text-rose-400">−₹{previewLoss.toFixed(2)}</span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 border-t border-white/[0.07] pt-4">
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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 sm:py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Send to QC Queue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
