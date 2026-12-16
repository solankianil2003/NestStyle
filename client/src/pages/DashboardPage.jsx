import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Download,
  Landmark,
  Loader2,
  Plus,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import PlatformBadge from '../components/ui/PlatformBadge';
import MiniSparkline from '../components/dashboard/MiniSparkline';
import DailyProfitAreaChart from '../components/dashboard/DailyProfitAreaChart';
import ListingPriceCalculator from '../components/dashboard/ListingPriceCalculator';

const PERIODS = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
  { id: 'all', label: 'All Time' },
];

const EXPORT_BUTTONS = [
  { type: 'orders', label: 'Export Orders CSV' },
  { type: 'inventory', label: 'Export Garment Stock CSV' },
  { type: 'packaging', label: 'Export Packaging CSV' },
  { type: 'expenses', label: 'Export Expenses CSV' },
  { type: 'settlements', label: 'Export Settlements CSV' },
];

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function DashboardPage() {
  const { showSuccess, showError } = useToast();
  const location = useLocation();

  const [period, setPeriod] = useState('all');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [exportingType, setExportingType] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const { data: resp } = await api.get(`/api/dashboard/overview?period=${period}`);
      setData(resp);
    } catch (err) {
      showError(extractApiError(err, 'Failed to load dashboard overview.'));
    } finally {
      setLoading(false);
    }
  }, [period, showError]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (loading || !location.hash) return;
    const targetId = location.hash.replace('#', '');
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, location.hash]);

  const handleExportCsv = async (type) => {
    setExportingType(type);
    try {
      const response = await api.get(`/api/dashboard/export/${type}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `nextstyle-${type}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(`Downloaded nextstyle-${type}.csv`);
    } catch (err) {
      showError(extractApiError(err, `Failed to export ${type} CSV.`));
    } finally {
      setExportingType('');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#111522]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          Loading Command Center analytics...
        </div>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const alerts = data?.alerts || {
    lowStockProducts: [],
    lowStockPackaging: [],
    unsettledDeliveredCount: 0,
    pendingReceivable: 0,
  };
  const platformPerformance = data?.platformPerformance || [];
  const trendSeries = data?.trendSeries || [];
  const recentOrders = data?.recentOrders || [];
  const recentMovements = data?.recentMovements || [];

  const hasLowStock =
    alerts.lowStockProducts.length > 0 || alerts.lowStockPackaging.length > 0;
  const trueProfit = Number(metrics.trueNetProfit) || 0;
  const profitMarginOnRev =
    metrics.totalRevenue > 0
      ? ((trueProfit / metrics.totalRevenue) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-5">
      {/* Header Row: Brand Pill, Title, Segmented Period Selector, Quick Actions */}
      <section className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-white">
              Command Center
            </h2>
          </div>

          <div className="inline-flex self-start rounded-xl border border-white/[0.08] bg-[#111522] p-1">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  period === p.id
                    ? 'bg-[#20273F] text-white shadow-sm border border-white/[0.08]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Actions: 2x2 on Mobile, Inline Row on Desktop */}
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          <Link
            to="/orders"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500 transition-colors"
          >
            <Plus className="h-4 w-4" /> New Order
          </Link>
          <Link
            to="/inventory"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141928] px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-200 hover:border-white/[0.18] hover:bg-[#191F33] transition-colors"
          >
            <Boxes className="h-4 w-4 text-indigo-400" /> Add Stock
          </Link>
          <Link
            to="/expenses"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141928] px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-200 hover:border-white/[0.18] hover:bg-[#191F33] transition-colors"
          >
            <Receipt className="h-4 w-4 text-slate-300" /> Log Expense
          </Link>
          <Link
            to="/expenses"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#141928] px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-200 hover:border-emerald-500/30 hover:bg-[#191F33] transition-colors"
          >
            <Landmark className="h-4 w-4 text-emerald-400" /> Record Payout
          </Link>
        </div>
      </section>

      {/* Top 4 Executive KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: True Net Profit */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              True Net Business Profit
            </p>
            <MiniSparkline
              tone={trueProfit >= 0 ? 'emerald' : 'rose'}
              series={trendSeries.map((t) => t.netProfit)}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
            <p
              className={`text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums ${
                trueProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {trueProfit >= 0 ? `+${fmtINR(trueProfit)}` : fmtINR(trueProfit)}
            </p>
            {metrics.totalRevenue > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  trueProfit >= 0
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {profitMarginOnRev}%
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Order Profit {fmtINR(metrics.grossOrderProfit)} − Overheads{' '}
            {fmtINR(metrics.operatingOverheads)}
          </p>
        </div>

        {/* Card 2: Bank Received vs Pending */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Bank Received vs Pending
            </p>
            <MiniSparkline tone="amber" />
          </div>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-white tabular-nums">
              {fmtINR(metrics.totalBankReceived)}
            </p>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                (metrics.pendingReceivable || 0) > 0
                  ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-400'
              }`}
            >
              Pending: {fmtINR(metrics.pendingReceivable)} ({metrics.unsettledDeliveredCount || 0})
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Total Payouts Reconciled</p>
        </div>

        {/* Card 3: Total Inventory Value */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Total Inventory Value
            </p>
            <MiniSparkline tone="indigo" />
          </div>
          <p className="mt-2 text-2xl sm:text-[26px] font-bold tracking-tight text-white tabular-nums">
            {fmtINR(metrics.totalInventoryValue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {fmtINR(metrics.garmentStockValue)} ({metrics.garmentStockUnits || 0} pcs) +{' '}
            {fmtINR(metrics.packagingStockValue)} Pack
          </p>
        </div>

        {/* Card 4: GST & Tax Summary */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              GST &amp; Tax Summary
            </p>
            <MiniSparkline tone="sky" />
          </div>
          <p className="mt-2 text-2xl sm:text-[26px] font-bold tracking-tight text-white tabular-nums">
            {fmtINR(metrics.totalGstCollected)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Output GST • ITC: {fmtINR(metrics.totalGstItc)} • TDS:{' '}
            {fmtINR(metrics.totalTdsDeducted)}
          </p>
        </div>
      </section>

      {/* Actionable Alerts Banner (Sleek Obsidian Style) */}
      {(hasLowStock || alerts.unsettledDeliveredCount > 0) && (
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {hasLowStock && (
            <div className="rounded-2xl border border-amber-500/25 bg-[#151722] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-300">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  Low Stock Alerts (
                  {alerts.lowStockProducts.length + alerts.lowStockPackaging.length} items)
                </div>
                <Link
                  to="/inventory"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
                >
                  Restock <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {alerts.lowStockProducts.map((p) => (
                  <span
                    key={p.variantId}
                    className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 tabular-nums"
                  >
                    {p.sku} ({p.color}/{p.size}): {p.stock} left
                  </span>
                ))}
                {alerts.lowStockPackaging.map((pk) => (
                  <span
                    key={pk.id}
                    className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 tabular-nums"
                  >
                    {pk.name}: {pk.currentStock} {pk.unit} left
                  </span>
                ))}
              </div>
            </div>
          )}

          {alerts.unsettledDeliveredCount > 0 && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-indigo-500/25 bg-[#131729] px-5 py-4">
              <p className="text-xs sm:text-sm font-medium text-slate-300 tabular-nums">
                <strong className="text-white">{alerts.unsettledDeliveredCount}</strong> delivered
                orders totaling{' '}
                <strong className="text-indigo-300">{fmtINR(alerts.pendingReceivable)}</strong> are
                awaiting bank payout reconciliation.
              </p>
              <Link
                to="/expenses"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300 shrink-0"
              >
                Reconcile <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>
      )}

      {/* Middle Analytics Row: 7 Cols Platform Performance + 5 Cols Daily Profit Area Chart */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Platform Performance Comparison */}
        <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-white tracking-tight">
                Platform Performance Comparison
              </h3>
              <p className="text-xs text-slate-400">
                Order volume, return rate, packaging spend &amp; net profit across marketplaces.
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-indigo-400 shrink-0" />
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0D101B]">
            <table className="min-w-full divide-y divide-white/[0.06] text-xs">
              <thead>
                <tr className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-3 py-3 text-right">Orders</th>
                  <th className="px-3 py-3 text-right">Delivered</th>
                  <th className="px-3 py-3 text-right">Return / RTO %</th>
                  <th className="px-3 py-3 text-right">Pack Cost</th>
                  <th className="px-3 py-3 text-right">Settlement</th>
                  <th className="px-4 py-3 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] tabular-nums">
                {platformPerformance.map((row) => (
                  <tr key={row.platform} className="hover:bg-white/[0.025] transition-colors">
                    <td className="px-4 py-3">
                      <PlatformBadge platform={row.platform} />
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-slate-200">
                      {row.totalOrders}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-slate-300">
                      {row.deliveredCount}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-300">
                      <span
                        className={
                          row.returnRatePct > 20 ? 'font-semibold text-rose-400' : 'text-slate-300'
                        }
                      >
                        {row.returnRatePct}% ({row.returnCount})
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-slate-400">
                      {fmtINR(row.totalPackagingCost)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-white">
                      {fmtINR(row.totalSettlement)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        row.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {row.netProfit >= 0 ? `+${fmtINR(row.netProfit)}` : fmtINR(row.netProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {platformPerformance.map((row) => (
              <div
                key={row.platform}
                className="rounded-xl border border-white/[0.07] bg-[#0D101B] p-3.5 tabular-nums"
              >
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={row.platform} />
                  <span
                    className={`text-sm font-bold ${
                      row.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {row.netProfit >= 0 ? `+${fmtINR(row.netProfit)}` : fmtINR(row.netProfit)}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs text-slate-400">
                  <span>Orders: {row.totalOrders}</span>
                  <span>Del: {row.deliveredCount}</span>
                  <span>RTO: {row.returnRatePct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Smooth SVG Area/Wave Chart */}
        <div className="lg:col-span-5">
          <DailyProfitAreaChart
            trendSeries={trendSeries}
            totalNetProfit={metrics.grossOrderProfit}
          />
        </div>
      </section>

      {/* Bottom 3-Column Row: Calculator (5) + Recent Activity (4) + CSV Exports (3) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div id="calculator" className="lg:col-span-5 scroll-mt-20">
          <ListingPriceCalculator calculatorDefaults={data?.calculatorDefaults} />
        </div>

        {/* Middle: Recent Stock Movements & Orders */}
        <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)] space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">Recent Stock Movements</h3>
              <Link
                to="/inventory"
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                History →
              </Link>
            </div>
            {recentMovements.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No stock movements logged yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/[0.05] text-xs tabular-nums">
                {recentMovements.map((m) => (
                  <li key={m._id} className="flex items-center justify-between py-2.5 gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="truncate font-medium text-slate-200">{m.itemName}</span>
                      <span className="shrink-0 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                        {m.changeType}
                      </span>
                    </div>
                    <span
                      className={`font-bold shrink-0 ${
                        m.delta > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Recent Orders</h3>
              <Link
                to="/orders"
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                View All →
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">No orders logged yet.</p>
            ) : (
              <ul className="mt-2.5 divide-y divide-white/[0.05] text-xs tabular-nums">
                {recentOrders.map((ord) => {
                  const net = Number(ord.financials?.netProfit) || 0;
                  return (
                    <li key={ord._id} className="flex items-center justify-between py-2 gap-2">
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-semibold text-white">
                          #{ord.orderNumber}
                        </span>
                        <span className="ml-2 text-slate-400">
                          ({ord.platform}) • {ord.status}
                        </span>
                      </div>
                      <span
                        className={`font-bold shrink-0 ${
                          net >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {net >= 0 ? `+${fmtINR(net)}` : fmtINR(net)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: 1-Click CSV Reports */}
        <div
          id="exports"
          className="lg:col-span-3 scroll-mt-20 flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
        >
          <div>
            <h3 className="text-[15px] font-bold text-white">1-Click CSV Reports</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Excel-ready spreadsheets scoped to your account.
            </p>
          </div>
          <div className="mt-4 space-y-2">
            {EXPORT_BUTTONS.map((btn) => (
              <button
                key={btn.type}
                type="button"
                disabled={exportingType === btn.type}
                onClick={() => handleExportCsv(btn.type)}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#151A2B] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-indigo-500/40 hover:bg-[#192036] hover:text-white disabled:opacity-60 transition-colors"
              >
                <span className="truncate">{btn.label}</span>
                {exportingType === btn.type ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-400 shrink-0" />
                ) : (
                  <Download className="h-4 w-4 text-slate-400 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
