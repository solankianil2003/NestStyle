import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Landmark, Loader2, X } from 'lucide-react';
import api, { extractApiError } from '../../lib/api';
import { useLanguage } from '../../hooks/useLanguage';
import InfoTooltip from '../ui/InfoTooltip';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';
import { MarketplaceLogo } from '../ui/PlatformBadge';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export default function SettlementModal({ isOpen, initialPreselect, onClose, onSave }) {
  const { t, tEnum } = useLanguage();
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
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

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
    const preMap = initialPreselect?.selectedMap || {};
    setSelectedMap(preMap);
    setShowOptionalDetails(Object.keys(preMap).length > 0);
  }, [isOpen, initialPreselect]);

  useEffect(() => {
    if (!isOpen || !showOptionalDetails) return undefined;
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
  }, [isOpen, showOptionalDetails, platform, initialPreselect]);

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

    const amt = Number(totalAmount);
    if (totalAmount === '' || !Number.isFinite(amt)) {
      setError(t('modals.settlement.errAmountReq'));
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
      setError(extractApiError(err, t('modals.settlement.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{t('modals.settlement.title')}</h3>
              <p className="text-xs text-slate-500">{t('modals.settlement.subtitle')}</p>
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

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.settlement.platformLabel')}
              </label>
              <MuiSelectField
                className="mt-1.5"
                value={platform}
                onChange={(e) => {
                  userChangedPlatformRef.current = true;
                  setPlatform(e.target.value);
                  setSelectedMap({});
                }}
                ariaLabel={t('modals.settlement.platformLabel')}
              >
                {PLATFORMS.map((p) => (
                  <MuiMenuItem key={p} value={p}>
                    <span className="inline-flex items-center gap-2">
                      <MarketplaceLogo platform={p} size="xs" />
                      <span>{tEnum('platform', p)}</span>
                    </span>
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.settlement.payoutDateLabel')}
              </label>
              <MuiDatePickerField
                className="mt-1.5"
                value={settlementDate}
                onChange={setSettlementDate}
                ariaLabel={t('modals.settlement.payoutDateLabel')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.settlement.bankAmountLabel')}
              </label>
              <input
                type="number"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder={t('modals.settlement.bankAmountPlaceholder')}
                required
                className={`${inputCls} font-bold tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                <span>{t('modals.settlement.utrOptionalLabel')}</span>
                <InfoTooltip text={t('tooltips.utr')} />
              </label>
              <input
                type="text"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
                placeholder={t('modals.settlement.utrPlaceholder')}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.settlement.notesLabel')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('modals.settlement.notesPlaceholder')}
                className={inputCls}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span>{t('modals.settlement.optionalDetailsToggle')}</span>
              {showOptionalDetails ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {showOptionalDetails && (
              <div className="border-t border-slate-200 p-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <span>{t('modals.settlement.tdsLabel')}</span>
                      <InfoTooltip text={t('tooltips.tds')} />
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
                      {t('modals.settlement.adsPenaltyLabel')}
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

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {t('modals.settlement.linkOrdersTitle', {
                          platform: tEnum('platform', platform),
                          count: selectedIds.length,
                        })}
                      </h4>
                      <p className="text-xs text-slate-500">{t('modals.settlement.linkOrdersSub')}</p>
                    </div>
                    {unsettledOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleAll}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {selectedIds.length === unsettledOrders.length
                          ? t('modals.settlement.deselectAll')
                          : t('modals.settlement.selectAll')}
                      </button>
                    )}
                  </div>

                  {loadingOrders ? (
                    <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />{' '}
                      {t('modals.settlement.loadingOrders')}
                    </div>
                  ) : unsettledOrders.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-2">
                      {t('modals.settlement.noUnsettledOrders', {
                        platform: tEnum('platform', platform),
                      })}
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
                                  {tEnum('orderStatus', ord.status)}
                                </span>
                                <span className="ml-2 text-slate-500 tabular-nums">
                                  {t('modals.settlement.expectedShort', {
                                    amount: Number(ord.financials?.expectedSettlement || 0).toFixed(2),
                                  })}
                                </span>
                              </div>
                            </label>

                            {checked && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500">
                                  {t('modals.settlement.settledShort')}
                                </span>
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
                          {t('modals.settlement.selectedSum')}{' '}
                          <strong className="text-slate-900">₹{linkedOrdersSum.toFixed(2)}</strong>
                        </p>
                        {totalAmount !== '' && (
                          <p
                            className={`font-semibold ${
                              Math.abs(variance) <= 1 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {t('modals.settlement.varianceLabel')}{' '}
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
                        {t('modals.settlement.useSumBtn')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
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
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('modals.settlement.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
