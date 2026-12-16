import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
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
  { id: 'Pending', label: 'Pending' },
  { id: 'Packed/Dispatched', label: 'Packed/Dispatched' },
  { id: 'Delivered', label: 'Delivered' },
  { id: 'RTO (Courier Return)', label: 'RTO' },
  { id: 'Customer Return', label: 'Customer Return' },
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
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function getStatusDisplay(status) {
  switch (status) {
    case 'Delivered':
      return {
        cls: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
        Icon: CheckCircle2,
      };
    case 'Packed/Dispatched':
      return {
        cls: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-300',
        Icon: Truck,
      };
    case 'Pending':
      return {
        cls: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
        Icon: Clock,
      };
    case 'RTO (Courier Return)':
    case 'Customer Return':
      return {
        cls: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
        Icon: RotateCcw,
      };
    case 'Cancelled':
    default:
      return {
        cls: 'border-white/[0.08] bg-white/[0.04] text-slate-400',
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
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#111522]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          Loading Daily Orders &amp; Returns...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. TOP 4 KPI CARDS WITH TINTED ICON BADGES */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total Orders &amp; Batches
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-white tabular-nums">
                {summary.totalOrders}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/15 text-fuchsia-400">
              <Box className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="rounded border border-fuchsia-500/25 bg-fuchsia-500/10 px-1.5 py-0.5 text-fuchsia-300">
              Meesho: {summary.platformBreakdown?.Meesho || 0}
            </span>
            <span className="rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-blue-300">
              FK: {summary.platformBreakdown?.Flipkart || 0}
            </span>
            <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
              AMZ: {summary.platformBreakdown?.Amazon || 0}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                In-Transit / Dispatched
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-indigo-400 tabular-nums">
                {summary.inTransitCount}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/15 text-indigo-400">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            Delivered: {summary.deliveredCount} batches
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Delivered Net Profit
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-emerald-400 tabular-nums">
                {summary.deliveredNetProfit >= 0
                  ? `+${fmtINR(summary.deliveredNetProfit)}`
                  : fmtINR(summary.deliveredNetProfit)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            Exp. Settlement: {fmtINR(summary.totalExpectedSettlement)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                RTO &amp; Return Loss
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-rose-400 tabular-nums">
                −{fmtINR(summary.totalReturnLoss)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/15 text-rose-400">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            {summary.returnCount} {summary.returnCount === 1 ? 'return' : 'returns'} •{' '}
            {summary.returnRatePct}% rate
          </p>
        </div>
      </section>

      {/* 2. COMPACT 2-TIER FILTER & ACTION TOOLBAR */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111522] p-3 space-y-3 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        {/* Row 1: Platform Pills + Search + Date Range + Daily Entry CTAs */}
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="inline-flex flex-wrap gap-1 self-start rounded-xl border border-white/[0.06] bg-[#0A0D14] p-1">
            {PLATFORM_FILTERS.map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  platformFilter === plat
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {plat}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Batch ID, SKU, or product..."
                className="block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="block w-full sm:w-[136px] rounded-xl border border-white/[0.08] bg-[#0D101B] px-2.5 py-2 text-xs text-white focus:border-indigo-500/60 focus:outline-none"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="block w-full sm:w-[136px] rounded-xl border border-white/[0.08] bg-[#0D101B] px-2.5 py-2 text-xs text-white focus:border-indigo-500/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openDailyModal('return')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Log Return / RTO
              </button>
              <button
                type="button"
                onClick={() => openDailyModal('dispatch')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:bg-indigo-500 transition-colors"
              >
                <Plus className="h-4 w-4" />
                Log Daily Orders / Returns
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Status Pills with Live Circular Count Badges */}
        <div className="flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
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
                    ? 'border-indigo-500/40 bg-indigo-500/20 text-white shadow-sm'
                    : 'border-white/[0.06] bg-[#0D101B] text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <span>{st.label}</span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-indigo-500 text-white' : 'bg-white/[0.08] text-slate-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. PRODUCT-WISE BATCHES TABLE (DESKTOP) + MOBILE CARDS */}
      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.3)]">
            <PackageCheck className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-white">No daily orders or returns logged</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Enter today&apos;s Meesho, Flipkart, or Amazon product-wise order counts or returns in
            seconds — no AWB or Sub-Order ID required.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openDailyModal('dispatch')}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" /> Log First Daily Batch
            </button>
            <button
              type="button"
              onClick={() => openDailyModal('return')}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-4 w-4" /> Log Return / RTO
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
            <div className="overflow-x-auto bg-[#0D101B]">
              <table className="min-w-full divide-y divide-white/[0.06] text-sm">
                <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Date &amp; Batch</th>
                    <th className="px-4 py-3.5">Platform</th>
                    <th className="px-4 py-3.5">Products &amp; Quantities</th>
                    <th className="px-4 py-3.5 text-right">Settlement / Cost</th>
                    <th className="px-4 py-3.5 text-right">Net Profit / Loss</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] tabular-nums">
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
                    const packItems = order.consumedPackaging || [];
                    const totalUnits = (order.items || []).reduce(
                      (s, it) => s + (Number(it.quantity) || 0),
                      0
                    );
                    const rb = order.returnBreakdown;
                    const hasSplit = rb && Number(rb.totalReturnedQty) > 0;
                    const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

                    return (
                      <tr key={order._id} className="hover:bg-white/[0.025] transition-colors">
                        <td className="px-5 py-4 align-top whitespace-nowrap">
                          <p className="text-xs font-bold text-white">
                            {fmtDate(order.orderDate)}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                            #{order.orderNumber}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <PlatformBadge platform={order.platform} />
                        </td>

                        <td className="px-4 py-4 align-top">
                          <div className="space-y-1">
                            {(order.items || []).map((it, i) => (
                              <div key={i} className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-white">{it.sku}</span>
                                <span className="text-slate-400">
                                  {it.color} • {it.size}
                                </span>
                                <span className="rounded bg-[#161B2E] px-1.5 py-0.5 text-[11px] font-bold text-indigo-300">
                                  × {it.quantity}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                            <span className="rounded-md border border-white/[0.07] bg-[#161B2E] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                              {totalUnits} {totalUnits === 1 ? 'pc' : 'pcs'}
                            </span>
                            {isReturn ? (
                              hasSplit ? (
                                <>
                                  <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                                    Good: {rb.goodQty} Restocked
                                  </span>
                                  {rb.damagedQty > 0 && (
                                    <span className="rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                                      Damaged: {rb.damagedQty} Loss
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {order.returnRestocked
                                    ? 'Good stock restocked'
                                    : 'Damaged loss logged'}
                                </span>
                              )
                            ) : (
                              packItems.length > 0 && (
                                <span className="text-[11px] text-slate-500">
                                  {packItems.length} kit items auto-deducted
                                </span>
                              )
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <p className="text-sm font-bold text-white">
                            {isReturn ? '₹0' : fmtINR(fin.expectedSettlement)}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{fmtINR(totalCost)}</p>
                        </td>

                        <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                              order.status === 'Cancelled'
                                ? 'bg-white/[0.06] text-slate-400'
                                : net >= 0
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-rose-500 text-white'
                            }`}
                          >
                            {fmtSignedINR(net)}
                          </span>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusCls}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                            {order.status}
                          </span>
                        </td>

                        <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {order.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(order, 'Packed/Dispatched')}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25"
                              >
                                <Truck className="h-3 w-3" /> Dispatch
                              </button>
                            )}
                            {(order.status === 'Pending' ||
                              order.status === 'Packed/Dispatched') && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(order, 'Delivered')}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
                              >
                                Mark Delivered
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                                >
                                  Mark RTO
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReturnContext({
                                      order,
                                      targetStatus: 'Customer Return',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                                >
                                  Return
                                </button>
                              </>
                            )}
                            {isReturn && (
                              <span className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#161B2E] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                                {order.returnRestocked
                                  ? 'Restocked • Loss Logged'
                                  : 'Damaged • Loss Logged'}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(order)}
                              className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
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
              const rb = order.returnBreakdown;
              const hasSplit = rb && Number(rb.totalReturnedQty) > 0;
              const { cls: statusCls, Icon: StatusIcon } = getStatusDisplay(order.status);

              return (
                <div
                  key={order._id}
                  className="rounded-2xl border border-white/[0.08] bg-[#111522] p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          {fmtDate(order.orderDate)}
                        </span>
                        <PlatformBadge platform={order.platform} />
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        #{order.orderNumber}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {order.status}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-[#0D101B] p-3 text-xs space-y-1.5">
                    {(order.items || []).map((it, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span className="font-mono font-semibold text-white">{it.sku}</span>
                        <span className="text-slate-400">
                          {it.color} • {it.size} × {it.quantity}
                        </span>
                      </div>
                    ))}
                    {isReturn && hasSplit && (
                      <div className="pt-1 border-t border-white/[0.05] flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-300">
                          Good: {rb.goodQty} Restocked
                        </span>
                        {rb.damagedQty > 0 && (
                          <span className="rounded border border-rose-500/25 bg-rose-500/10 px-1.5 py-0.5 font-semibold text-rose-300">
                            Damaged: {rb.damagedQty} Loss
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-400">
                      Settle:{' '}
                      <strong className="text-white">
                        {isReturn ? '₹0' : fmtINR(fin.expectedSettlement)}
                      </strong>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        order.status === 'Cancelled'
                          ? 'bg-white/[0.06] text-slate-400'
                          : net >= 0
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-rose-500 text-white'
                      }`}
                    >
                      {fmtSignedINR(net)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-white/[0.07] pt-2.5">
                    {(order.status === 'Pending' || order.status === 'Packed/Dispatched') && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(order, 'Delivered')}
                        className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400"
                      >
                        Mark Delivered
                      </button>
                    )}
                    {!isReturn && order.status !== 'Cancelled' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnContext({ order, targetStatus: 'RTO (Courier Return)' })
                          }
                          className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300"
                        >
                          Mark RTO
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnContext({ order, targetStatus: 'Customer Return' })
                          }
                          className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300"
                        >
                          Return
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(order)}
                      className="ml-auto rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300"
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
