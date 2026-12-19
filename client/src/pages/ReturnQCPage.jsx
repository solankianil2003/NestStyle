import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Droplets,
  Loader2,
  PackageCheck,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import PlatformBadge, { MarketplaceLogo } from '../components/ui/PlatformBadge';
import { getPlatformButtonTone } from '../lib/platformStyles';
import ProductThumb from '../components/ui/ProductThumb';
import InfoTooltip from '../components/ui/InfoTooltip';
import OrderModal from '../components/orders/OrderModal';

const QUEUE_TABS = [
  { id: 'Pending QC', labelKey: 'returnQc.tabPending' },
  { id: 'Needs Wash', labelKey: 'returnQc.tabWash' },
  { id: 'Damaged', labelKey: 'returnQc.tabDamaged' },
  { id: 'Resolved', labelKey: 'returnQc.tabResolved' },
];

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon'];

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#111827', border: 'border-slate-300' },
  { match: 'grey', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'gray', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-200' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-200' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-200' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
];

function getColorDot(name = '') {
  const lower = String(name).toLowerCase();
  return (
    COLOR_DOT_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#059669',
      border: 'border-emerald-200',
    }
  );
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function fmtINR(val) {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function ReturnQCPage() {
  const { canEditWorkspace } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    pendingQcQty: 0,
    washHoldQty: 0,
    activeHoldQty: 0,
    restockedQty: 0,
    damagedQty: 0,
  });

  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [packagingItems, setPackagingItems] = useState([]);

  const [activeTab, setActiveTab] = useState('Pending QC');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [resolvingKey, setResolvingKey] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [partialQtys, setPartialQtys] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [holdRes, prodRes, recRes, pkgRes] = await Promise.all([
        api.get('/api/return-holds'),
        api.get('/api/products'),
        api.get('/api/packing-recipes'),
        api.get('/api/packaging'),
      ]);
      setItems(holdRes.data.items || []);
      if (holdRes.data.summary) setSummary(holdRes.data.summary);
      setProducts(prodRes.data.products || []);
      setRecipes(recRes.data.recipes || []);
      setPackagingItems(pkgRes.data.items || []);
      setPartialQtys({});
    } catch (err) {
      showError(extractApiError(err, t('returnQc.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const damagedLossValue = useMemo(
    () =>
      items
        .filter((h) => h.status === 'Damaged')
        .reduce((sum, h) => sum + (Number(h.qty) || 0) * (Number(h.unitCost) || 0), 0),
    [items]
  );

  const matchesFilter = useCallback(
    (h) => {
      if (platformFilter !== 'All' && h.platform !== platformFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${h.designTitle || h.productTitle || ''} ${h.color} ${h.size} ${h.platform} ${h.returnType} ${h.notes || ''}`
        .toLowerCase()
        .includes(q);
    },
    [platformFilter, searchQuery]
  );

  const visibleItems = useMemo(() => {
    return items.filter((h) => {
      if (!matchesFilter(h)) return false;
      if (activeTab === 'Resolved') {
        return h.status === 'Restocked' || h.status === 'Damaged';
      }
      return h.status === activeTab;
    });
  }, [items, activeTab, matchesFilter]);

  const washQueueItems = useMemo(
    () => items.filter((h) => h.status === 'Needs Wash' && matchesFilter(h)),
    [items, matchesFilter]
  );

  const getSelectedQty = (hold) => {
    const maxQty = Math.max(1, Number(hold.remainingQty ?? hold.qty) || 1);
    const raw = partialQtys[hold._id];
    if (raw === undefined || raw === '') return maxQty;
    return Math.min(maxQty, Math.max(1, Number(raw) || 1));
  };

  const handleResolve = async (hold, action) => {
    const holdId = hold._id;
    const qty = getSelectedQty(hold);
    setResolvingKey(`${holdId}:${action}`);
    try {
      await api.patch(`/api/return-holds/${holdId}/resolve`, { action, qty });
      const msgMap = {
        ADD_TO_STOCK: t('returnQc.toastApproved'),
        MOVE_TO_WASH: t('returnQc.toastMovedWash'),
        WASHED_ADD_TO_STOCK: t('returnQc.toastWashedRestocked'),
        MARK_DAMAGED: t('returnQc.toastDamaged'),
      };
      showSuccess(msgMap[action] || t('returnQc.toastApproved'));
      await loadData();
    } catch (err) {
      showError(extractApiError(err, t('returnQc.updateFailed')));
    } finally {
      setResolvingKey('');
    }
  };

  const handleSaveReturn = async (payload) => {
    await api.post('/api/orders/daily-return', payload);
    showSuccess(t('returnQc.toastReturnLogged'));
    await loadData();
  };

  const handleSaveDispatch = async (payload) => {
    await api.post('/api/orders/daily-dispatch', payload);
    showSuccess(t('returnQc.toastDispatchSaved'));
    await loadData();
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          {t('returnQc.loading')}
        </div>
      </div>
    );
  }

  const activeTabLabel = t(QUEUE_TABS.find((tab) => tab.id === activeTab)?.labelKey || 'returnQc.tabPending');

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('returnQc.title')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {t('returnQc.subtitle')}
          </p>
        </div>

        {canEditWorkspace && (
          <button
            type="button"
            onClick={() => setReturnModalOpen(true)}
            className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-amber-500/20 hover:brightness-105 transition-all"
          >
            <RotateCcw className="h-4 w-4 shrink-0" /> {t('returnQc.logDailyReturn')}
          </button>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/70 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {t('returnQc.pendingInspection')}
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.pendingQcQty > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {summary.pendingQcQty} {t('common.pcs')}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t('returnQc.notAddedToStock')}</p>
        </div>

        <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {t('returnQc.inWashRepack')}
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
              <Droplets className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-700 tabular-nums">
            {summary.washHoldQty} {t('common.pcs')}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t('returnQc.dustOrTrial')}</p>
        </div>

        <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-rose-200/75 bg-gradient-to-br from-rose-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {t('returnQc.damagedDefective')}
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-100/80 text-rose-700">
              <Trash2 className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.damagedQty > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {summary.damagedQty} {t('common.pcs')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {t('returnQc.bookedAsLoss', { amount: fmtINR(damagedLossValue) })}
          </p>
        </div>

        <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">{t('returnQc.restocked')}</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
              <PackageCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {summary.restockedQty} {t('common.pcs')}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t('returnQc.verifiedSellable')}</p>
        </div>
      </section>

      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-2.5">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {QUEUE_TABS.map((tab) => {
            const count =
              tab.id === 'Pending QC'
                ? summary.pendingQcQty
                : tab.id === 'Needs Wash'
                  ? summary.washHoldQty
                  : tab.id === 'Damaged'
                    ? summary.damagedQty
                    : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(tab.labelKey)}
                {count !== null ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatformFilter(p)}
                className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${getPlatformButtonTone(p, platformFilter === p)}`}
              >
                <MarketplaceLogo platform={p} size="xs" />
                <span>{tEnum('platform', p)}</span>
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:w-56 min-w-[160px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('returnQc.searchPlaceholder')}
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
        {visibleItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
            <p className="text-sm font-bold text-slate-900">
              {t('returnQc.emptyTitle', { tab: activeTabLabel })}
            </p>
            <p className="text-xs text-slate-500">
              {t('returnQc.emptySub')}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-xs">
                <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">
                      <span className="inline-flex items-center gap-1">
                        {t('returnQc.colDateType')}
                        <InfoTooltip text={t('tooltips.rto')} />
                      </span>
                    </th>
                    <th className="px-4 py-3">{t('returnQc.colPlatform')}</th>
                    <th className="px-4 py-3">{t('returnQc.colDesignColorSize')}</th>
                    <th className="px-4 py-3">{t('returnQc.colQty')}</th>
                    <th className="px-4 py-3">{t('returnQc.colReasonNote')}</th>
                    <th className="px-5 py-3 text-right">{t('returnQc.colQcDecision')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {visibleItems.map((h) => {
                    const dot = getColorDot(h.color);
                    const qtyShown = h.status === 'Pending QC' || h.status === 'Needs Wash' ? h.remainingQty : h.qty;
                    return (
                      <tr key={h._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{fmtDate(h.returnDate)}</p>
                          <span
                            className={`mt-1 inline-block rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${
                              h.returnType === 'RTO'
                                ? 'border-slate-200 bg-slate-50 text-slate-700'
                                : 'border-amber-200/80 bg-amber-50/70 text-amber-800'
                            }`}
                          >
                            {tEnum('returnType', h.returnType)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <PlatformBadge platform={h.platform} />
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <ProductThumb
                              imageUrl={
                                h.productImageUrl ||
                                products.find((p) => String(p._id) === String(h.product))?.imageUrl ||
                                ''
                              }
                              title={h.designTitle || h.productTitle}
                              subtitle={`${h.color} · ${h.size}`}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {h.designTitle || h.productTitle}
                              </p>
                              <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                                <span
                                  className={`h-2 w-2 rounded-full border ${dot.border}`}
                                  style={{ backgroundColor: dot.hex }}
                                />
                                <span>
                                  {h.color} · {h.size}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                          {qtyShown} {qtyShown === 1 ? t('common.pc') : t('common.pcs')}
                        </td>

                        <td className="px-4 py-3.5 text-slate-500 max-w-xs">
                          {h.notes ||
                            (h.returnType === 'RTO'
                              ? t('returnQc.defaultRtoNote')
                              : t('returnQc.defaultCustNote'))}
                        </td>

                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {h.status === 'Pending QC' && (
                            canEditWorkspace ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {qtyShown > 1 && (
                                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                    <span>{t('returnQc.splitQtyLabel')}</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max={qtyShown}
                                      value={partialQtys[h._id] ?? qtyShown}
                                      onChange={(e) =>
                                        setPartialQtys((prev) => ({
                                          ...prev,
                                          [h._id]: e.target.value,
                                        }))
                                      }
                                      className="w-11 rounded border border-slate-200 bg-white px-1 py-0.5 text-center text-[11px] font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                                    />
                                  </label>
                                )}
                                <button
                                  type="button"
                                  disabled={Boolean(resolvingKey)}
                                  onClick={() => handleResolve(h, 'ADD_TO_STOCK')}
                                  className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  {t('returnQc.addToStock')}
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(resolvingKey)}
                                  onClick={() => handleResolve(h, 'MOVE_TO_WASH')}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  {t('returnQc.moveToWash')}
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(resolvingKey)}
                                  onClick={() => handleResolve(h, 'MARK_DAMAGED')}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  {t('returnQc.damagedScrap')}
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-700">
                                {t('workspace.readOnlyShort')}
                              </span>
                            )
                          )}

                          {h.status === 'Needs Wash' && (
                            canEditWorkspace ? (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {qtyShown > 1 && (
                                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                    <span>{t('returnQc.splitQtyLabel')}</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max={qtyShown}
                                      value={partialQtys[h._id] ?? qtyShown}
                                      onChange={(e) =>
                                        setPartialQtys((prev) => ({
                                          ...prev,
                                          [h._id]: e.target.value,
                                        }))
                                      }
                                      className="w-11 rounded border border-slate-200 bg-white px-1 py-0.5 text-center text-[11px] font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                                    />
                                  </label>
                                )}
                                <button
                                  type="button"
                                  disabled={Boolean(resolvingKey)}
                                  onClick={() => handleResolve(h, 'WASHED_ADD_TO_STOCK')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  <Check className="h-3 w-3" /> {t('returnQc.washedAddToStock')}
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(resolvingKey)}
                                  onClick={() => handleResolve(h, 'MARK_DAMAGED')}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  {t('returnQc.damagedScrap')}
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-700">
                                {t('workspace.readOnlyShort')}
                              </span>
                            )
                          )}

                          {(h.status === 'Restocked' || h.status === 'Damaged') && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                h.status === 'Restocked'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {h.status === 'Restocked' ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <X className="h-3 w-3" />
                              )}
                              {tEnum('qcStatus', h.status)}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden tabular-nums">
              {visibleItems.map((h) => {
                const dot = getColorDot(h.color);
                const qtyShown = h.status === 'Pending QC' || h.status === 'Needs Wash' ? h.remainingQty : h.qty;
                return (
                  <div key={h._id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <ProductThumb
                          imageUrl={
                            h.productImageUrl ||
                            products.find((p) => String(p._id) === String(h.product))?.imageUrl ||
                            ''
                          }
                          title={h.designTitle || h.productTitle}
                          subtitle={`${h.color} · ${h.size}`}
                          size="sm"
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <PlatformBadge platform={h.platform} />
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${
                                h.returnType === 'RTO'
                                  ? 'border-slate-200 bg-slate-50 text-slate-700'
                                  : 'border-amber-200/80 bg-amber-50/70 text-amber-800'
                              }`}
                            >
                              {tEnum('returnType', h.returnType)}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              {fmtDate(h.returnDate)}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {h.designTitle || h.productTitle}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900">
                        {qtyShown} {qtyShown === 1 ? t('common.pc') : t('common.pcs')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        <span
                          className={`h-2 w-2 rounded-full border ${dot.border}`}
                          style={{ backgroundColor: dot.hex }}
                        />
                        {h.color} • {h.size}
                      </div>
                      {(h.status === 'Restocked' || h.status === 'Damaged') && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            h.status === 'Restocked'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {h.status === 'Restocked' ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <X className="h-3 w-3" />
                          )}
                          {tEnum('qcStatus', h.status)}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      {h.notes ||
                        (h.returnType === 'RTO'
                          ? t('returnQc.defaultRtoNote')
                          : t('returnQc.defaultCustNote'))}
                    </p>

                    {canEditWorkspace && (h.status === 'Pending QC' || h.status === 'Needs Wash') && qtyShown > 1 && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">
                          {t('returnQc.splitQtyMobileLabel', { max: qtyShown })}
                        </span>
                        <input
                          type="number"
                          min="1"
                          max={qtyShown}
                          value={partialQtys[h._id] ?? qtyShown}
                          onChange={(e) =>
                            setPartialQtys((prev) => ({
                              ...prev,
                              [h._id]: e.target.value,
                            }))
                          }
                          className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                    )}

                    {canEditWorkspace && h.status === 'Pending QC' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h, 'ADD_TO_STOCK')}
                          className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {t('returnQc.addToStock')}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h, 'MOVE_TO_WASH')}
                          className="w-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
                        >
                          {t('returnQc.moveToWash')}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h, 'MARK_DAMAGED')}
                          className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          {t('returnQc.damagedScrap')}
                        </button>
                      </div>
                    )}

                    {canEditWorkspace && h.status === 'Needs Wash' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h, 'WASHED_ADD_TO_STOCK')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> {t('returnQc.washedAddToStock')}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h, 'MARK_DAMAGED')}
                          className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          {t('returnQc.damagedScrap')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {activeTab === 'Pending QC' && washQueueItems.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">{t('returnQc.washStripTitle')}</h3>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {t('returnQc.pcsInQueue', { count: summary.washHoldQty })}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {washQueueItems.map((w) => {
              const dot = getColorDot(w.color);
              return (
                <div
                  key={w._id}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-3 text-xs tabular-nums"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <ProductThumb
                      imageUrl={
                        w.productImageUrl ||
                        products.find((p) => String(p._id) === String(w.product))?.imageUrl ||
                        ''
                      }
                      title={w.designTitle || w.productTitle}
                      subtitle={`${w.color} · ${w.size}`}
                      size="xs"
                    />
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-800">
                      <span
                        className={`h-2 w-2 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      {w.color} • {w.size}
                    </span>
                    <span className="font-bold text-slate-900">
                      {w.remainingQty} {t('common.pcs')}
                    </span>
                    <span className="text-slate-500">{w.notes || w.designTitle}</span>
                  </div>
                  {canEditWorkspace && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {w.remainingQty > 1 && (
                        <input
                          type="number"
                          min="1"
                          max={w.remainingQty}
                          value={partialQtys[w._id] ?? w.remainingQty}
                          onChange={(e) =>
                            setPartialQtys((prev) => ({
                              ...prev,
                              [w._id]: e.target.value,
                            }))
                          }
                          aria-label={t('returnQc.splitQtyLabel')}
                          className="w-12 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-center text-[11px] font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                      )}
                      <button
                        type="button"
                        disabled={Boolean(resolvingKey)}
                        onClick={() => handleResolve(w, 'WASHED_ADD_TO_STOCK')}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <Check className="h-3 w-3" /> {t('returnQc.washedAddToStock')}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(resolvingKey)}
                        onClick={() => handleResolve(w, 'MARK_DAMAGED')}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        {t('returnQc.damagedScrap')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <OrderModal
        isOpen={returnModalOpen}
        initialMode="return"
        products={products}
        recipes={recipes}
        packagingItems={packagingItems}
        onClose={() => setReturnModalOpen(false)}
        onSaveDispatch={handleSaveDispatch}
        onSaveReturn={handleSaveReturn}
      />
    </div>
  );
}
