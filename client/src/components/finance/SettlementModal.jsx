import { useEffect, useState } from 'react';
import { Landmark, Loader2, X } from 'lucide-react';
import api, { extractApiError } from '../../lib/api';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export default function SettlementModal({ isOpen, onClose, onSave }) {
  const today = new Date().toISOString().slice(0, 10);

  const [platform, setPlatform] = useState('Meesho');
  const [settlementDate, setSettlementDate] = useState(today);
  const [settlementRef, setSettlementRef] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [tdsDeducted, setTdsDeducted] = useState('0');
  const [adsOrPenaltyDeduction, setAdsOrPenaltyDeduction] = useState('0');
  const [notes, setNotes] = useState('');

  const [unsettledOrders, setUnsettledOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedMap, setSelectedMap] = useState({});

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setPlatform('Meesho');
    setSettlementDate(new Date().toISOString().slice(0, 10));
    setSettlementRef('');
    setTotalAmount('');
    setTdsDeducted('0');
    setAdsOrPenaltyDeduction('0');
    setNotes('');
    setSelectedMap({});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingOrders(true);
    api
      .get(`/api/settlements/unsettled-orders?platform=${encodeURIComponent(platform)}`)
      .then(({ data }) => {
        if (!active) return;
        setUnsettledOrders(data.orders || []);
        setSelectedMap({});
      })
      .catch(() => {
        if (active) setUnsettledOrders([]);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, platform]);

  if (!isOpen) return null;

  const toggleOrder = (order) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[order._id] !== undefined) {
        delete next[order._id];
      } else {
        const defaultAmt =
          order.status === 'RTO (Courier Return)' || order.status === 'Customer Return'
            ? 0
            : Number(order.financials?.expectedSettlement) || 0;
        next[order._id] = String(defaultAmt);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    if (Object.keys(selectedMap).length === unsettledOrders.length) {
      setSelectedMap({});
      return;
    }
    const next = {};
    for (const ord of unsettledOrders) {
      const defaultAmt =
        ord.status === 'RTO (Courier Return)' || ord.status === 'Customer Return'
          ? 0
          : Number(ord.financials?.expectedSettlement) || 0;
      next[ord._id] = String(defaultAmt);
    }
    setSelectedMap(next);
  };

  const selectedIds = Object.keys(selectedMap);
  const linkedOrdersSum = round2(
    selectedIds.reduce((sum, id) => sum + (Number(selectedMap[id]) || 0), 0)
  );
  const netBankPlusDeductions = round2(
    (Number(totalAmount) || 0) +
      (Number(tdsDeducted) || 0) +
      (Number(adsOrPenaltyDeduction) || 0)
  );
  const variance = round2(netBankPlusDeductions - linkedOrdersSum);

  const handleApplySumToBankAmount = () => {
    const net = round2(
      linkedOrdersSum - (Number(tdsDeducted) || 0) - (Number(adsOrPenaltyDeduction) || 0)
    );
    setTotalAmount(String(Math.max(0, net)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!settlementRef.trim()) {
      setError('Bank UTR / Reference ID is required.');
      return;
    }
    const amt = Number(totalAmount);
    if (totalAmount === '' || !Number.isFinite(amt)) {
      setError('Bank credited amount is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        platform,
        settlementDate,
        settlementRef: settlementRef.trim(),
        totalAmount: amt,
        tdsDeducted: Math.max(0, Number(tdsDeducted) || 0),
        adsOrPenaltyDeduction: Math.max(0, Number(adsOrPenaltyDeduction) || 0),
        linkedOrders: selectedIds.map((id) => ({
          orderId: id,
          settledAmount: Number(selectedMap[id]) || 0,
        })),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Failed to record bank settlement.'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Record Marketplace Bank Payout</h3>
              <p className="text-xs text-slate-400">
                Link settled orders to reconcile actual bank payout vs expected settlement.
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300">Platform *</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className={inputCls}
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Bank UTR / Payout Ref *
              </label>
              <input
                type="text"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
                placeholder="e.g. UTR20261216991"
                required
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">Payout Date</label>
              <input
                type="date"
                value={settlementDate}
                onChange={(e) => setSettlementDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Bank Credited Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="e.g. 4250"
                required
                className={`${inputCls} font-semibold tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                TDS / TCS Deducted (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={tdsDeducted}
                onChange={(e) => setTdsDeducted(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Ads / Penalty Deduction (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={adsOrPenaltyDeduction}
                onChange={(e) => setAdsOrPenaltyDeduction(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0D101B] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Link Unsettled {platform} Orders ({selectedIds.length} selected)
                </h4>
                <p className="text-xs text-slate-400">
                  Select orders covered in this payout to update their actual settlement &amp; net
                  profit.
                </p>
              </div>
              {unsettledOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="rounded-lg border border-white/[0.08] bg-[#161B2E] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
                >
                  {selectedIds.length === unsettledOrders.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>

            {loadingOrders ? (
              <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading unsettled orders...
              </div>
            ) : unsettledOrders.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-2">
                No unsettled {platform} orders found. You can still record an unlinked bank payout.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#141928] divide-y divide-white/[0.06]">
                {unsettledOrders.map((ord) => {
                  const checked = selectedMap[ord._id] !== undefined;
                  return (
                    <div
                      key={ord._id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs ${
                        checked ? 'bg-indigo-500/15' : ''
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOrder(ord)}
                          className="h-4 w-4 rounded border-white/20 bg-[#0D101B] text-indigo-600"
                        />
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-white">
                            #{ord.orderNumber}
                          </span>
                          <span className="ml-2 rounded border border-white/[0.08] bg-white/[0.05] px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
                            {ord.status}
                          </span>
                          <span className="ml-2 text-slate-400 tabular-nums">
                            Exp: ₹{Number(ord.financials?.expectedSettlement || 0).toFixed(2)}
                          </span>
                        </div>
                      </label>

                      {checked && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400">Settled ₹</span>
                          <input
                            type="number"
                            step="0.01"
                            value={selectedMap[ord._id]}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({ ...prev, [ord._id]: e.target.value }))
                            }
                            className="w-24 rounded-lg border border-indigo-500/40 bg-[#0D101B] px-2 py-1 text-xs font-semibold text-white tabular-nums"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-500/25 bg-[#151B33] px-4 py-3 text-xs tabular-nums">
                <div className="space-y-0.5">
                  <p className="text-slate-300">
                    Selected Orders Sum:{' '}
                    <strong className="text-white">₹{linkedOrdersSum.toFixed(2)}</strong>
                  </p>
                  {totalAmount !== '' && (
                    <p
                      className={`font-semibold ${
                        Math.abs(variance) <= 1 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      Variance (Bank+TDS+Ads vs Orders):{' '}
                      {variance >= 0
                        ? `+₹${variance.toFixed(2)}`
                        : `-₹${Math.abs(variance).toFixed(2)}`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleApplySumToBankAmount}
                  className="w-full sm:w-auto justify-center inline-flex items-center rounded-lg border border-indigo-500/35 bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30"
                >
                  Use Sum as Bank Amount
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Weekly settlement remarks"
              className={inputCls}
            />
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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Record Bank Payout
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
