import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import PlatformBadge, { MarketplaceLogo } from '../components/ui/PlatformBadge';
import { getPlatformButtonTone } from '../lib/platformStyles';
import ProductThumb from '../components/ui/ProductThumb';
import InfoTooltip from '../components/ui/InfoTooltip';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import OrderModal from '../components/orders/OrderModal';
import ReturnStatusModal from '../components/orders/ReturnStatusModal';
import CsvOrderImportModal from '../components/orders/CsvOrderImportModal';
import OrderSlipPrintModal from '../components/orders/OrderSlipPrintModal';
import MuiDatePickerField from '../components/ui/MuiDatePickerField';

const PLATFORM_FILTERS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
const STATUS_PILLS = [
  { id: 'All', labelKey: 'orders.statusAll' },
  { id: 'Packed/Dispatched', labelKey: 'orders.statusDispatched' },
  { id: 'Delivered', labelKey: 'orders.statusDelivered' },
  { id: 'RTO (Courier Return)', labelKey: 'orders.statusRto' },
  { id: 'Customer Return', labelKey: 'orders.statusCustReturn' },
  { id: 'Pending', labelKey: 'orders.statusPending' },
  { id: 'Cancelled', labelKey: 'orders.statusCancelled' },
];

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getStatusDisplay(status) {
  switch (status) {
    case 'Delivered':
      return {
        cls: 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700',
        Icon: CheckCircle2,
      };
    case 'Packed/Dispatched':
      return {
        cls: 'border-slate-200 bg-slate-50 text-slate-700',
        Icon: Truck,
      };
    case 'Pending':
      return {
        cls: 'border-amber-200/80 bg-amber-50/70 text-amber-800',
        Icon: Clock,
      };
    case 'RTO (Courier Return)':
      return {
        cls: 'border-amber-200/80 bg-amber-50/60 text-amber-800',
        Icon: RotateCcw,
      };
    case 'Customer Return':
      return {
        cls: 'border-rose-200/80 bg-rose-50/60 text-rose-700',
        Icon: RotateCcw,
      };
    case 'Cancelled':
    default:
      return {
        cls: 'border-slate-200 bg-slate-100 text-slate-500',
        Icon: XCircle,
      };
  }
}

export default function OrdersPage() {
  const { canEditWorkspace } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    dispatchedAndDeliveredPcs: 0,
    inTransitCount: 0,
    inTransitPcs: 0,
    deliveredCount: 0,
    deliveredPcs: 0,
    returnCount: 0,
    returnedPcs: 0,
    returnRatePct: 0,
    returnRatePcsPct: 0,
    platformBreakdown: { Meesho: 0, Flipkart: 0, Amazon: 0, 'Offline/Other': 0 },
    platformUnitsBreakdown: { Meesho: 0, Flipkart: 0, Amazon: 0, 'Offline/Other': 0 },
  });

  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [packagingItems, setPackagingItems] = useState([]);

  const [platformFilter, setPlatformFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState('dispatch');
  const [returnContext, setReturnContext] = useState(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [printingOrder, setPrintingOrder] = useState(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [bulkStatusLoading, setBulkStatusLoading] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (platformFilter !== 'All') params.set('platform', platformFilter);
      if (search.trim()) params.set('search', search.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const { data } = await api.get(`/api/orders?${params.toString()}`);
      setOrders(data.orders || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      showError(extractApiError(err, t('orders.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [platformFilter, search, fromDate, toDate, showError, t]);

  const loadInventoryContext = useCallback(async () => {
    try {
      const [prodRes, recRes, pkgRes] = await Promise.all([
        api.get('/api/products'),
        api.get('/api/packing-recipes'),
        api.get('/api/packaging'),
      ]);
      setProducts(prodRes.data.products || []);
      setRecipes(recRes.data.recipes || []);
      setPackagingItems(pkgRes.data.items || []);
    } catch {
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    loadInventoryContext();
  }, [loadInventoryContext]);

  const statusCounts = useMemo(() => {
    const counts = {
      All: orders.length,
      Pending: 0,
      'Packed/Dispatched': 0,
      Delivered: 0,
      'RTO (Courier Return)': 0,
      'Customer Return': 0,
      Cancelled: 0,
    };
    for (const o of orders) {
      if (counts[o.status] !== undefined) counts[o.status] += 1;
    }
    return counts;
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (statusFilter === 'All') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  useEffect(() => {
    setSelectedOrderIds((prev) =>
      prev.filter((id) => visibleOrders.some((o) => o._id === id))
    );
  }, [visibleOrders]);

  const allVisibleSelected =
    visibleOrders.length > 0 &&
    visibleOrders.every((o) => selectedOrderIds.includes(o._id));

  const toggleOrderSelect = (orderId) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(visibleOrders.map((o) => o._id));
    }
  };

  const runBulkStatus = async (status) => {
    if (selectedOrderIds.length === 0) return;
    setBulkStatusLoading(true);
    try {
      const { data } = await api.patch('/api/orders/bulk-status', {
        orderIds: selectedOrderIds,
        status,
      });
      showSuccess(
        t('orders.bulkStatusUpdatedToast', {
          count: data.updatedCount ?? selectedOrderIds.length,
          status: tEnum('orderStatus', status),
        })
      );
      setSelectedOrderIds([]);
      await Promise.all([loadOrders(), loadInventoryContext()]);
    } catch (err) {
      showError(extractApiError(err, t('orders.statusFailed')));
    } finally {
      setBulkStatusLoading(false);
    }
  };

  const handleBulkStatusAction = (status) => {
    if (selectedOrderIds.length === 0) return;
    if (status === 'Cancelled') {
      setConfirmState({
        title: t('orders.bulkCancelBtn'),
        message: t('orders.confirmBulkCancel', { count: selectedOrderIds.length }),
        confirmLabel: t('orders.bulkCancelBtn'),
        action: () => runBulkStatus('Cancelled'),
      });
      return;
    }
    runBulkStatus(status);
  };

  const openDailyModal = (mode) => {
    setModalInitialMode(mode);
    setOrderModalOpen(true);
  };

  const handleSaveDailyDispatch = async (payload) => {
    const { data } = await api.post('/api/orders/daily-dispatch', payload);
    showSuccess(
      t('orders.toastDispatched', {
        units: data.totalUnits || 0,
        platform: tEnum('platform', payload.platform),
        orderNumber: data.order?.orderNumber || '',
      })
    );
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const handleSaveDailyReturn = async (payload) => {
    const { data } = await api.post('/api/orders/daily-return', payload);
    const sum = data.summary || {};
    showSuccess(
      t('orders.toastReturnLogged', {
        type: tEnum('returnType', payload.returnType),
        platform: tEnum('platform', payload.platform),
        qty: sum.totalReturnedQty ?? 0,
      })
    );
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const executeStatusUpdate = async (order, nextStatus) => {
    try {
      await api.patch(`/api/orders/${order._id}/status`, { status: nextStatus });
      showSuccess(
        t('orders.toastMarkedStatus', {
          orderNumber: order.orderNumber,
          status: tEnum('orderStatus', nextStatus),
        })
      );
      await Promise.all([loadOrders(), loadInventoryContext()]);
    } catch (err) {
      showError(extractApiError(err, t('orders.statusFailed')));
    }
  };

  const handleQuickStatus = (order, nextStatus) => {
    if (nextStatus === 'Cancelled') {
      setConfirmState({
        title: t('orders.cancelBtn'),
        message: t('orders.confirmCancelBatch', { orderNumber: order.orderNumber }),
        confirmLabel: t('orders.cancelBtn'),
        action: () => executeStatusUpdate(order, 'Cancelled'),
      });
      return;
    }
    executeStatusUpdate(order, nextStatus);
  };

  const handleReturnConfirm = async ({
    orderId,
    status,
    initialCondition,
    restockGarment,
    returnPenaltyFee,
    notes,
  }) => {
    await api.patch(`/api/orders/${orderId}/status`, {
      status,
      initialCondition,
      restockGarment,
      returnPenaltyFee,
      notes,
    });
    showSuccess(
      t('orders.toastUpdatedReturn', { status: tEnum('orderStatus', status) })
    );
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const handleDeleteOrder = (order) => {
    setConfirmState({
      title: t('common.delete'),
      message: t('orders.confirmDeleteBatch', { orderNumber: order.orderNumber }),
      confirmLabel: t('common.delete'),
      action: async () => {
        try {
          await api.delete(`/api/orders/${order._id}`);
          showSuccess(t('orders.toastBatchDeleted', { orderNumber: order.orderNumber }));
          await Promise.all([loadOrders(), loadInventoryContext()]);
        } catch (err) {
          showError(extractApiError(err, t('orders.deleteFailed')));
        }
      },
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState?.action) return;
    setConfirmLoading(true);
    try {
      await confirmState.action();
    } finally {
      setConfirmLoading(false);
      setConfirmState(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          {t('orders.loading')}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('orders.title')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {t('orders.subtitle')}
          </p>
        </div>

        {canEditWorkspace && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              {t('orders.importCsvBtn')}
            </button>
            <button
              type="button"
              onClick={() => openDailyModal('return')}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-amber-800 hover:bg-amber-100/80 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              {t('orders.logReturnRto')}
            </button>
            <button
              type="button"
              onClick={() => openDailyModal('dispatch')}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-violet-600/20 hover:brightness-105 transition-all"
            >
              <Plus className="h-4 w-4 shrink-0" />
              {t('orders.logDailyOrders')}
            </button>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-violet-200/75 bg-gradient-to-br from-violet-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600">{t('orders.totalOrders')}</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-200/80 bg-violet-100/80 text-violet-700">
              <Box className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.dispatchedAndDeliveredPcs ?? summary.totalOrders}{' '}
            <span className="text-sm font-semibold text-slate-500">{t('common.pcs')}</span>
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
            <span className="text-fuchsia-700 font-semibold">Meesho</span>{' '}
            <span className="font-semibold text-slate-800">{summary.platformUnitsBreakdown?.Meesho ?? summary.platformBreakdown?.Meesho ?? 0}</span>
            {' · '}
            <span className="text-blue-700 font-semibold">FK</span>{' '}
            <span className="font-semibold text-slate-800">{summary.platformUnitsBreakdown?.Flipkart ?? summary.platformBreakdown?.Flipkart ?? 0}</span>
            {' · '}
            <span className="text-amber-700 font-semibold">AMZ</span>{' '}
            <span className="font-semibold text-slate-800">{summary.platformUnitsBreakdown?.Amazon ?? summary.platformBreakdown?.Amazon ?? 0}</span>
          </p>
        </div>

        <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600">
              {t('orders.inTransitDispatched')}
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-700 tabular-nums">
            {summary.inTransitPcs ?? summary.inTransitCount}{' '}
            <span className="text-sm font-semibold text-sky-600/80">{t('common.pcs')}</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {t('orders.batchesCountSub', { count: summary.inTransitCount || 0 })}
          </p>
        </div>

        <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600">
              {t('orders.deliveredQty')}
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
              <PackageCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {summary.deliveredPcs ?? summary.deliveredCount}{' '}
            <span className="text-sm font-semibold text-emerald-600/80">{t('common.pcs')}</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {t('orders.deliveredBatchesSub', { count: summary.deliveredCount || 0 })}
          </p>
        </div>

        <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-rose-200/70 bg-gradient-to-br from-rose-50/55 via-white to-white p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
              <span>{t('orders.returnsRtoPcs')}</span>
              <InfoTooltip text={t('tooltips.rto')} />
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-100/80 text-rose-700">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              (summary.returnedPcs ?? summary.returnCount) > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {summary.returnedPcs ?? summary.returnCount}{' '}
            <span className="text-sm font-semibold text-slate-500">{t('common.pcs')}</span>
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
            {t('orders.returnRate', { pct: summary.returnRatePcsPct ?? summary.returnRatePct })}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-3 space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap gap-1.5 self-start rounded-xl border border-slate-200/80 bg-slate-50 p-1">
            {PLATFORM_FILTERS.map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${getPlatformButtonTone(plat, platformFilter === plat)}`}
              >
                <MarketplaceLogo platform={plat} size="xs" />
                <span>{tEnum('platform', plat)}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('orders.searchPlaceholder')}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <div className="w-full sm:w-[172px]">
                <MuiDatePickerField
                  compact
                  clearable
                  surface="subtle"
                  value={fromDate}
                  onChange={setFromDate}
                  ariaLabel={t('orders.fromDateLabel')}
                />
              </div>
              <div className="w-full sm:w-[172px]">
                <MuiDatePickerField
                  compact
                  clearable
                  surface="subtle"
                  value={toDate}
                  onChange={setToDate}
                  ariaLabel={t('orders.toDateLabel')}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
          {STATUS_PILLS.map((st) => {
            const active = statusFilter === st.id;
            const count = statusCounts[st.id] ?? 0;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{t(st.labelKey)}</span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded px-1 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600">
            <PackageCheck className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            {t('orders.emptyTitle')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {t('orders.emptySub')}
          </p>
          {canEditWorkspace && (
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openDailyModal('dispatch')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> {t('orders.logFirstBatch')}
              </button>
              <button
                type="button"
                onClick={() => setCsvModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4 text-emerald-600" /> {t('orders.importCsvBtn')}
              </button>
              <button
                type="button"
                onClick={() => openDailyModal('return')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4 text-slate-500" /> {t('orders.logReturnRto')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {canEditWorkspace && selectedOrderIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-950 tabular-nums">
                <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-indigo-600 px-2 text-white">
                  {selectedOrderIds.length}
                </span>
                <span>{t('orders.bulkSelectedCount', { count: selectedOrderIds.length })}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => handleBulkStatusAction('Packed/Dispatched')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Truck className="h-3.5 w-3.5" />
                  {t('orders.bulkDispatchBtn')}
                </button>
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => handleBulkStatusAction('Delivered')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {t('orders.bulkDeliveredBtn')}
                </button>
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => handleBulkStatusAction('RTO (Courier Return)')}
                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                >
                  {t('orders.bulkRtoBtn')}
                </button>
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => handleBulkStatusAction('Customer Return')}
                  className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  {t('orders.bulkReturnBtn')}
                </button>
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => handleBulkStatusAction('Cancelled')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  {t('orders.bulkCancelBtn')}
                </button>
                <button
                  type="button"
                  disabled={bulkStatusLoading}
                  onClick={() => setSelectedOrderIds([])}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50"
                >
                  {t('orders.bulkClearBtn')}
                </button>
              </div>
            </div>
          )}

          <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-xs">
                <thead className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-sky-50/40 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    {canEditWorkspace && (
                      <th className="w-10 pl-4 pr-2 py-3.5">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          aria-label={t('orders.selectAllOrders')}
                          className="h-4 w-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="px-5 py-3.5">{t('orders.colDateBatch')}</th>
                    <th className="px-4 py-3.5">{t('orders.colPlatform')}</th>
                    <th className="px-4 py-3.5">{t('orders.colDesignSizes')}</th>
                    <th className="px-4 py-3.5">{t('orders.colPackingKit')}</th>
                    <th className="px-4 py-3.5 text-right">{t('orders.colCostOut')}</th>
                    <th className="px-4 py-3.5">{t('orders.colStatus')}</th>
                    <th className="px-5 py-3.5 text-right">{t('orders.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {visibleOrders.map((order) => {
                    const fin = order.financials || {};
                    const stockCost = Number(fin.productCostTotal) || 0;
                    const packCost = Number(fin.packagingCostTotal) || 0;
                    const totalCostOut = order.status === 'Cancelled' ? 0 : stockCost + packCost;
                    const isReturn =
                      order.status === 'RTO (Courier Return)' ||
                      order.status === 'Customer Return';
                    const totalUnits = (order.items || []).reduce(
                      (s, it) => s + (Number(it.quantity) || 0),
                      0
                    );
                    const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

                    const isSelected = selectedOrderIds.includes(order._id);

                    return (
                      <tr
                        key={order._id}
                        className={`transition-colors ${
                          isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        {canEditWorkspace && (
                          <td className="pl-4 pr-2 py-4 align-top">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleOrderSelect(order._id)}
                              aria-label={order.orderNumber}
                              className="h-4 w-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="px-5 py-4 align-top whitespace-nowrap">
                          <p className="font-bold text-slate-900">{fmtDate(order.orderDate)}</p>
                          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                            #{order.orderNumber}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <PlatformBadge platform={order.platform} />
                        </td>

                        <td className="px-4 py-4 align-top">
                          <div className="space-y-1.5">
                            {(order.items || []).map((it, i) => {
                              const itemThumb =
                                it.productImageUrl ||
                                products.find((p) => String(p._id) === String(it.product))?.imageUrl ||
                                '';
                              return (
                                <div key={i} className="flex items-center gap-2.5 text-xs">
                                  <ProductThumb
                                    imageUrl={itemThumb}
                                    title={it.productTitle}
                                    subtitle={`${it.color} · ${it.size}`}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <span className="font-semibold text-slate-900 block truncate">
                                      {it.productTitle}
                                    </span>
                                    <span className="block text-[11px] text-slate-500">
                                      {it.color} · {it.size}: × {it.quantity}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                            {order.notes && (
                              <p className="text-[11px] text-slate-400 italic truncate max-w-xs">
                                {order.notes}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          {isReturn ? (
                            <span className="font-medium text-rose-700">
                              {t('orders.sunkPack', {
                                amount: fmtINR(packCost),
                              })}
                            </span>
                          ) : (
                            <span className="font-medium text-slate-700">
                              {totalUnits}{' '}
                              {totalUnits === 1 ? t('common.kit') : t('common.kits')} ·{' '}
                              {fmtINR(packCost)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <p className="font-bold text-slate-900">{fmtINR(totalCostOut)}</p>
                          {order.status !== 'Cancelled' && (
                            <p className="text-[11px] text-slate-400">
                              {t('orders.costOutSub', {
                                stock: fmtINR(stockCost),
                                pack: fmtINR(packCost),
                              })}
                            </p>
                          )}
                          {Number(fin.expectedSettlement) > 0 && order.status !== 'Cancelled' && (
                            <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                              {t('orders.expectedPayoutShort', {
                                amount: fmtINR(fin.expectedSettlement),
                              })}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                          >
                            <StatusIcon className="h-3 w-3 shrink-0" />
                            {tEnum('orderStatus', order.status)}
                          </span>
                        </td>

                        <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintingOrder(order)}
                              title={t('orders.printSlipBtn')}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                            >
                              <Printer className="h-3 w-3" /> {t('orders.printSlipBtn')}
                            </button>
                            {canEditWorkspace ? (
                              <>
                                {order.status === 'Pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(order, 'Packed/Dispatched')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Truck className="h-3 w-3" /> {t('orders.dispatchBtn')}
                                  </button>
                                )}
                                {(order.status === 'Pending' ||
                                  order.status === 'Packed/Dispatched') && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(order, 'Delivered')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                  >
                                    <Check className="h-3 w-3" /> {t('orders.markDelivered')}
                                  </button>
                                )}
                                {!isReturn && order.status !== 'Cancelled' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReturnContext({
                                          order,
                                          targetStatus: 'RTO (Courier Return)',
                                        })
                                      }
                                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-700"
                                    >
                                      {t('orders.rtoBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReturnContext({
                                          order,
                                          targetStatus: 'Customer Return',
                                        })
                                      }
                                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700"
                                    >
                                      {t('orders.returnBtn')}
                                    </button>
                                  </>
                                )}
                                {isReturn && (
                                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">
                                    {order.returnRestocked
                                      ? t('orders.restockedLabel')
                                      : t('orders.inQcQueueLabel')}
                                  </span>
                                )}
                                {(order.status === 'Pending' ||
                                  order.status === 'Packed/Dispatched') && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(order, 'Cancelled')}
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-500 hover:border-slate-400 hover:text-slate-800"
                                  >
                                    {t('orders.cancelBtn')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrder(order)}
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                                  title={t('common.delete')}
                                  aria-label={t('common.delete')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-medium text-slate-400">
                                {isReturn
                                  ? order.returnRestocked
                                    ? t('orders.restockedLabel')
                                    : t('orders.inQcQueueLabel')
                                  : t('workspace.readOnlyShort')}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {visibleOrders.map((order) => {
              const fin = order.financials || {};
              const stockCost = Number(fin.productCostTotal) || 0;
              const packCost = Number(fin.packagingCostTotal) || 0;
              const totalCostOut = order.status === 'Cancelled' ? 0 : stockCost + packCost;
              const isReturn =
                order.status === 'RTO (Courier Return)' || order.status === 'Customer Return';
              const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

              const isSelected = selectedOrderIds.includes(order._id);

              return (
                <div
                  key={order._id}
                  className={`rounded-2xl border p-4 shadow-xs space-y-3 ${
                    isSelected
                      ? 'border-indigo-300 bg-indigo-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {canEditWorkspace && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOrderSelect(order._id)}
                          aria-label={order.orderNumber}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                        />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {fmtDate(order.orderDate)}
                          </span>
                          <PlatformBadge platform={order.platform} />
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          #{order.orderNumber}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                    >
                      <StatusIcon className="h-3 w-3 shrink-0" />
                      {tEnum('orderStatus', order.status)}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {(order.items || []).map((it, idx) => {
                      const itemThumb =
                        it.productImageUrl ||
                        products.find((p) => String(p._id) === String(it.product))?.imageUrl ||
                        '';
                      return (
                        <div key={idx} className="flex items-center gap-2">
                          <ProductThumb
                            imageUrl={itemThumb}
                            title={it.productTitle}
                            subtitle={`${it.color} · ${it.size}`}
                            size="xs"
                          />
                          <p className="font-semibold text-slate-800 min-w-0 truncate">
                            {it.productTitle} ({it.color} • {it.size}) × {it.quantity}
                          </p>
                        </div>
                      );
                    })}
                    {order.notes && (
                      <p className="text-[11px] text-slate-400 italic">{order.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums pt-1 border-t border-slate-100">
                    <span className="text-slate-500">
                      {t('orders.costOutMobileLabel', {
                        amount: fmtINR(totalCostOut),
                      })}
                      {Number(fin.expectedSettlement) > 0 && order.status !== 'Cancelled'
                        ? ` • ${t('orders.expectedPayoutShort', { amount: fmtINR(fin.expectedSettlement) })}`
                        : ''}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {t('orders.costOutSub', {
                        stock: fmtINR(stockCost),
                        pack: fmtINR(packCost),
                      })}
                    </span>
                  </div>

                  <div className="flex flex-wrap justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPrintingOrder(order)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold text-indigo-700"
                    >
                      <Printer className="h-3 w-3" /> {t('orders.printSlipBtn')}
                    </button>
                    {canEditWorkspace && (
                      <>
                        {(order.status === 'Pending' || order.status === 'Packed/Dispatched') && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(order, 'Delivered')}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                          >
                            {t('orders.markDelivered')}
                          </button>
                        )}
                        {!isReturn && order.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              setReturnContext({ order, targetStatus: 'RTO (Courier Return)' })
                            }
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700"
                          >
                            {t('orders.rtoOrReturnBtn')}
                          </button>
                        )}
                        {(order.status === 'Pending' || order.status === 'Packed/Dispatched') && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(order, 'Cancelled')}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
                          >
                            {t('orders.cancelBtn')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600"
                        >
                          {t('common.delete')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <OrderModal
        isOpen={orderModalOpen}
        initialMode={modalInitialMode}
        products={products}
        recipes={recipes}
        packagingItems={packagingItems}
        onClose={() => setOrderModalOpen(false)}
        onSaveDispatch={handleSaveDailyDispatch}
        onSaveReturn={handleSaveDailyReturn}
      />

      <ReturnStatusModal
        context={returnContext}
        onClose={() => setReturnContext(null)}
        onConfirm={handleReturnConfirm}
      />

      {csvModalOpen && (
        <CsvOrderImportModal
          sampleSku={products[0]?.variants?.[0]?.sku || 'LTP-BLK-L'}
          onClose={() => setCsvModalOpen(false)}
          onImported={() => Promise.all([loadOrders(), loadInventoryContext()])}
        />
      )}

      {printingOrder && (
        <OrderSlipPrintModal
          order={printingOrder}
          onClose={() => setPrintingOrder(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
