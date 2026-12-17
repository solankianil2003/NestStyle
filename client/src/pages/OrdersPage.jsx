import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import PlatformBadge from '../components/ui/PlatformBadge';
import OrderModal from '../components/orders/OrderModal';
import ReturnStatusModal from '../components/orders/ReturnStatusModal';

const PLATFORM_FILTERS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
const STATUS_PILLS = [
  { id: 'All', label: 'All' },
  { id: 'Packed/Dispatched', label: 'Dispatched' },
  { id: 'Delivered', label: 'Delivered' },
  { id: 'RTO (Courier Return)', label: 'RTO' },
  { id: 'Customer Return', label: 'Customer Return' },
  { id: 'Pending', label: 'Pending' },
  { id: 'Cancelled', label: 'Cancelled' },
];

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function fmtSignedINR(value) {
  const num = Number(value) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  if (num > 0) return `+${formatted}`;
  if (num < 0) return `-${formatted}`;
  return formatted;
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
        cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        Icon: CheckCircle2,
      };
    case 'Packed/Dispatched':
      return {
        cls: 'border-indigo-200 bg-indigo-50 text-indigo-700',
        Icon: Truck,
      };
    case 'Pending':
      return {
        cls: 'border-amber-200 bg-amber-50 text-amber-700',
        Icon: Clock,
      };
    case 'RTO (Courier Return)':
      return {
        cls: 'border-sky-200 bg-sky-50 text-sky-700',
        Icon: RotateCcw,
      };
    case 'Customer Return':
      return {
        cls: 'border-amber-200 bg-amber-50 text-amber-800',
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
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    inTransitCount: 0,
    deliveredCount: 0,
    returnCount: 0,
    returnRatePct: 0,
    totalExpectedSettlement: 0,
    deliveredNetProfit: 0,
    totalNetProfit: 0,
    totalReturnLoss: 0,
    platformBreakdown: { Meesho: 0, Flipkart: 0, Amazon: 0, 'Offline/Other': 0 },
  });

  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState([]);

  const [platformFilter, setPlatformFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState('dispatch');
  const [returnContext, setReturnContext] = useState(null);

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
      showError(extractApiError(err, 'Failed to load orders.'));
    } finally {
      setLoading(false);
    }
  }, [platformFilter, search, fromDate, toDate, showError]);

  const loadInventoryContext = useCallback(async () => {
    try {
      const [prodRes, recRes] = await Promise.all([
        api.get('/api/products'),
        api.get('/api/packing-recipes'),
      ]);
      setProducts(prodRes.data.products || []);
      setRecipes(recRes.data.recipes || []);
    } catch {
      // Non-fatal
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

  const openDailyModal = (mode) => {
    setModalInitialMode(mode);
    setOrderModalOpen(true);
  };

  const handleSaveDailyDispatch = async (payload) => {
    const { data } = await api.post('/api/orders/daily-dispatch', payload);
    showSuccess(
      `Dispatched ${data.totalUnits || 0} pcs (${payload.platform}) — batch #${data.order?.orderNumber} saved.`
    );
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const handleSaveDailyReturn = async (payload) => {
    const { data } = await api.post('/api/orders/daily-return', payload);
    const sum = data.summary || {};
    showSuccess(
      `Logged ${payload.returnType} (${payload.platform}): ${sum.totalReturnedQty ?? 0} pcs sent to Return QC Queue.`
    );
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const handleQuickStatus = async (order, nextStatus) => {
    try {
      await api.patch(`/api/orders/${order._id}/status`, { status: nextStatus });
      showSuccess(`Batch #${order.orderNumber} marked ${nextStatus}.`);
      await Promise.all([loadOrders(), loadInventoryContext()]);
    } catch (err) {
      showError(extractApiError(err, 'Failed to update status.'));
    }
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
    showSuccess(`Updated batch to ${status} (held in Return QC Queue).`);
    await Promise.all([loadOrders(), loadInventoryContext()]);
  };

  const handleDeleteOrder = async (order) => {
    if (
      !window.confirm(
        `Delete batch #${order.orderNumber}? Stock movements for this entry will be reverted.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/api/orders/${order._id}`);
      showSuccess(`Batch #${order.orderNumber} deleted.`);
      await Promise.all([loadOrders(), loadInventoryContext()]);
    } catch (err) {
      showError(extractApiError(err, 'Failed to delete entry.'));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Loading Daily Orders &amp; Returns...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Orders &amp; Packing
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Simple product-wise daily order batches with automatic garment and packaging deduction
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openDailyModal('return')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
            Log Return / RTO
          </button>
          <button
            type="button"
            onClick={() => openDailyModal('dispatch')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Log Daily Orders
          </button>
        </div>
      </section>

      {/* Top 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">Total Orders</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600">
              <Box className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.totalOrders}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="rounded-full bg-pink-50 border border-pink-200 px-2 py-0.5 text-pink-700">
              Meesho {summary.platformBreakdown?.Meesho || 0}
            </span>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-blue-700">
              FK {summary.platformBreakdown?.Flipkart || 0}
            </span>
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-700">
              AMZ {summary.platformBreakdown?.Amazon || 0}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">In-Transit / Dispatched</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-indigo-600 tabular-nums">
            {summary.inTransitCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Auto-deducted from stock</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">Delivered Net Profit</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {fmtINR(summary.deliveredNetProfit)}
          </p>
          <p className="mt-1 text-xs text-slate-500">After pack, GST &amp; cost</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">RTO &amp; Return Loss</p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
            {fmtINR(summary.totalReturnLoss)}
          </p>
          <div className="mt-1.5">
            <span className="inline-block rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
              {summary.returnRatePct}% return rate
            </span>
          </div>
        </div>
      </section>

      {/* 2-Tier Filter Toolbar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-3 space-y-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-slate-100 p-1">
            {PLATFORM_FILTERS.map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  platformFilter === plat
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {plat === 'Offline/Other' ? 'Offline' : plat}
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
                placeholder="Search batch ID, design, or size..."
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="block w-full sm:w-[136px] rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="block w-full sm:w-[136px] rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
          {STATUS_PILLS.map((st) => {
            const active = statusFilter === st.id;
            const count = statusCounts[st.id] ?? 0;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{st.label}</span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Batches Table (Desktop) + Mobile Cards */}
      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <PackageCheck className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            No daily orders or returns logged
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Enter today&apos;s Meesho, Flipkart, or Amazon product-wise order counts or returns in
            seconds — no AWB or Sub-Order ID required.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openDailyModal('dispatch')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Log First Daily Batch
            </button>
            <button
              type="button"
              onClick={() => openDailyModal('return')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4 text-amber-600" /> Log Return / RTO
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-xs">
                <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Date &amp; Batch</th>
                    <th className="px-4 py-3.5">Platform</th>
                    <th className="px-4 py-3.5">Design &amp; Sizes</th>
                    <th className="px-4 py-3.5">Packing Kit</th>
                    <th className="px-4 py-3.5 text-right">Payout / Cost</th>
                    <th className="px-4 py-3.5 text-right">Net Profit</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {visibleOrders.map((order) => {
                    const fin = order.financials || {};
                    const totalCost =
                      (Number(fin.productCostTotal) || 0) +
                      (Number(fin.packagingCostTotal) || 0) +
                      (Number(fin.gstAmount) || 0);
                    const net = Number(fin.netProfit) || 0;
                    const isReturn =
                      order.status === 'RTO (Courier Return)' ||
                      order.status === 'Customer Return';
                    const totalUnits = (order.items || []).reduce(
                      (s, it) => s + (Number(it.quantity) || 0),
                      0
                    );
                    const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

                    return (
                      <tr key={order._id} className="hover:bg-slate-50/70 transition-colors">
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
                          <div className="space-y-1">
                            {(order.items || []).map((it, i) => (
                              <div key={i} className="text-xs">
                                <span className="font-semibold text-slate-900">
                                  {it.productTitle}
                                </span>
                                <span className="block text-[11px] text-slate-500">
                                  {it.color} • {it.size}: × {it.quantity}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          {isReturn ? (
                            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                              Sunk pack {fmtINR(fin.packagingCostTotal || 0)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              {totalUnits} {totalUnits === 1 ? 'kit' : 'kits'} •{' '}
                              {fmtINR(fin.packagingCostTotal || 0)}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <span className="font-bold text-slate-900">
                            {isReturn ? '₹0' : fmtINR(fin.expectedSettlement)}
                          </span>
                          <span className="text-slate-400"> / {fmtINR(totalCost)}</span>
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              order.status === 'Cancelled'
                                ? 'bg-slate-100 text-slate-500'
                                : net >= 0
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-rose-600 text-white'
                            }`}
                          >
                            {fmtSignedINR(net)}
                          </span>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusCls}`}
                          >
                            <StatusIcon className="h-3 w-3 shrink-0" />
                            {order.status === 'Packed/Dispatched' ? 'Dispatched' : order.status}
                          </span>
                        </td>

                        <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {order.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(order, 'Packed/Dispatched')}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                <Truck className="h-3 w-3" /> Dispatch
                              </button>
                            )}
                            {(order.status === 'Pending' ||
                              order.status === 'Packed/Dispatched') && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(order, 'Delivered')}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" /> Mark Delivered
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
                                  RTO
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
                                  Return
                                </button>
                              </>
                            )}
                            {order.status === 'Delivered' && (
                              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500">
                                {order.settlementStatus === 'Settled'
                                  ? 'Settled'
                                  : 'Pending Payout'}
                              </span>
                            )}
                            {isReturn && (
                              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">
                                {order.returnRestocked ? 'Restocked' : 'In QC Queue'}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(order)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                              title="Delete Entry"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards (< md) */}
          <div className="space-y-3 md:hidden">
            {visibleOrders.map((order) => {
              const fin = order.financials || {};
              const net = Number(fin.netProfit) || 0;
              const isReturn =
                order.status === 'RTO (Courier Return)' || order.status === 'Customer Return';
              const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

              return (
                <div
                  key={order._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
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
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                    >
                      <StatusIcon className="h-3 w-3 shrink-0" />
                      {order.status === 'Packed/Dispatched' ? 'Dispatched' : order.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    {(order.items || []).map((it, idx) => (
                      <p key={idx} className="font-semibold text-slate-800">
                        {it.productTitle} ({it.color} • {it.size}) × {it.quantity}
                      </p>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums pt-1 border-t border-slate-100">
                    <span className="text-slate-500">
                      Payout: {isReturn ? '₹0' : fmtINR(fin.expectedSettlement)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        net >= 0 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {fmtSignedINR(net)}
                    </span>
                  </div>

                  <div className="flex flex-wrap justify-end gap-1.5">
                    {(order.status === 'Pending' || order.status === 'Packed/Dispatched') && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(order, 'Delivered')}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                      >
                        Mark Delivered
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
                        RTO / Return
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(order)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600"
                    >
                      Delete
                    </button>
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
        onClose={() => setOrderModalOpen(false)}
        onSaveDispatch={handleSaveDailyDispatch}
        onSaveReturn={handleSaveDailyReturn}
      />

      <ReturnStatusModal
        context={returnContext}
        onClose={() => setReturnContext(null)}
        onConfirm={handleReturnConfirm}
      />
    </div>
  );
}
