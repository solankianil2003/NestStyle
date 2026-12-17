import { useEffect, useRef, useState } from 'react';
import { Landmark, Loader2, X } from 'lucide-react';
import api, { extractApiError } from '../../lib/api';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export default function SettlementModal({ isOpen, initialPreselect, onClose, onSave }) {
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
  const userChangedPlatformRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    userChangedPlatformRef.current = false;
    const targetPlat = initialPreselect?.platform || 'Meesho';
    setPlatform(targetPlat);
    setSettlementDate(new Date().toISOString().slice(0, 10));
    setSettlementRef('');
    setTotalAmount(
      initialPreselect?.totalAmount !== undefined ? String(initialPreselect.totalAmount) : ''
    );
    setTdsDeducted('0');
    setAdsOrPenaltyDeduction('0');
    setNotes('');
    setSelectedMap(initialPreselect?.selectedMap || {});
  }, [isOpen, initialPreselect]);

  useEffect(() => {
    if (!isOpen) return;
    const targetOpenPlat = initialPreselect?.platform || 'Meesho';
    if (!userChangedPlatformRef.current && platform !== targetOpenPlat) {
      return undefined;
    }

    let active = true;
    setLoadingOrders(true);
    api
      .get(`/api/settlements/unsettled-orders?platform=${encodeURIComponent(platform)}`)
      .then(({ data }) => {
        if (!active) return;
        setUnsettledOrders(data.orders || []);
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
  }, [isOpen, platform, initialPreselect]);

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
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Record Marketplace Bank Payout</h3>
              <p className="text-xs text-slate-500">
                Link settled orders to reconcile actual bank payout vs expected settlement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Platform *</label>
              <select
                value={platform}
                onChange={(e) => {
                  userChangedPlatformRef.current = true;
                  setPlatform(e.target.value);
                  setSelectedMap({});
                }}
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
              <label className="block text-xs font-semibold text-slate-700">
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
              <label className="block text-xs font-semibold text-slate-700">Payout Date</label>
              <input
                type="date"
                value={settlementDate}
                onChange={(e) => setSettlementDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Bank Credited Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="e.g. 4250"
                required
                className={`${inputCls} font-bold tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
              <label className="block text-xs font-semibold text-slate-700">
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

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Link Unsettled {platform} Orders ({selectedIds.length} selected)
                </h4>
                <p className="text-xs text-slate-500">
                  Select orders covered in this payout to reconcile actual settlement &amp; net
                  profit.
                </p>
              </div>
              {unsettledOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {selectedIds.length === unsettledOrders.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>

            {loadingOrders ? (
              <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> Loading unsettled
                orders...
              </div>
            ) : unsettledOrders.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-2">
                No unsettled {platform} orders found. You can still record an unlinked bank payout.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {unsettledOrders.map((ord) => {
                  const checked = selectedMap[ord._id] !== undefined;
                  return (
                    <div
                      key={ord._id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs ${
                        checked ? 'bg-emerald-50/70' : ''
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOrder(ord)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-slate-900">
                            #{ord.orderNumber}
                          </span>
                          <span className="ml-2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {ord.status}
                          </span>
                          <span className="ml-2 text-slate-500 tabular-nums">
                            Exp: ₹{Number(ord.financials?.expectedSettlement || 0).toFixed(2)}
                          </span>
                        </div>
                      </label>

                      {checked && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-500">Settled ₹</span>
                          <input
                            type="number"
                            step="0.01"
                            value={selectedMap[ord._id]}
                            onChange={(e) =>
                              setSelectedMap((prev) => ({ ...prev, [ord._id]: e.target.value }))
                            }
                            className="w-24 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900 tabular-nums"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs tabular-nums">
                <div className="space-y-0.5">
                  <p className="text-slate-700">
                    Selected Orders Sum:{' '}
                    <strong className="text-slate-900">₹{linkedOrdersSum.toFixed(2)}</strong>
                  </p>
                  {totalAmount !== '' && (
                    <p
                      className={`font-semibold ${
                        Math.abs(variance) <= 1 ? 'text-emerald-700' : 'text-amber-700'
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
                  className="w-full sm:w-auto justify-center inline-flex items-center rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  Use Sum as Bank Amount
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Weekly settlement remarks"
              className={inputCls}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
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
