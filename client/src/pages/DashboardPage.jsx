import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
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
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All' },
];

const EXPORT_BUTTONS = [
  { type: 'orders', label: 'Orders Report CSV' },
  { type: 'inventory', label: 'Garment Stock CSV' },
  { type: 'packaging', label: 'Packaging CSV' },
  { type: 'expenses', label: 'GST / Expenses CSV' },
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
      link.setAttribute('download', `sellerdesk-${type}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(`Downloaded sellerdesk-${type}.csv`);
    } catch (err) {
      showError(extractApiError(err, `Failed to export ${type} CSV.`));
    } finally {
      setExportingType('');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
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
    returnQcHoldQty: 0,
  };
  const platformPerformance = data?.platformPerformance || [];
  const trendSeries = data?.trendSeries || [];

  const trueProfit = Number(metrics.trueNetProfit) || 0;
  const profitMarginOnRev =
    metrics.totalRevenue > 0 ? ((trueProfit / metrics.totalRevenue) * 100).toFixed(1) : '0.0';
  const hasAnyAlerts =
    alerts.lowStockProducts.length > 0 ||
    alerts.lowStockPackaging.length > 0 ||
    alerts.unsettledDeliveredCount > 0 ||
    (alerts.returnQcHoldQty || 0) > 0;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Command Center</h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Real-time net profit, bank settlements, and multi-marketplace health
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Segmented Switch */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  period === p.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> Log Orders
          </Link>

          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-slate-500" /> Add Lot
          </Link>

          <Link
            to="/expenses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Receipt className="h-3.5 w-3.5 text-amber-600" /> Quick Kharcha
          </Link>

          <Link
            to="/expenses?tab=settlements"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Landmark className="h-3.5 w-3.5 text-emerald-600" /> Record Payout
          </Link>
        </div>
      </section>

      {/* Top 4 Executive KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: True Net Profit */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">True Net Profit</p>
              <MiniSparkline
                tone={trueProfit >= 0 ? 'emerald' : 'rose'}
                series={trendSeries.map((t) => t.netProfit)}
              />
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
            <p
              className={`text-2xl font-bold tracking-tight tabular-nums ${
                trueProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {fmtINR(trueProfit)}
            </p>
            {metrics.totalRevenue > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  trueProfit >= 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {trueProfit >= 0 ? '+' : ''}
                {profitMarginOnRev}%
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Order profit minus overheads ({fmtINR(metrics.operatingOverheads)})
          </p>
        </div>

        {/* Card 2: Bank Received */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">Bank Received</p>
              <MiniSparkline tone="amber" />
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Landmark className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 flex-wrap">
            <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {fmtINR(metrics.totalBankReceived)}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                (metrics.pendingReceivable || 0) > 0
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              Pending: {fmtINR(metrics.pendingReceivable)} ({metrics.unsettledDeliveredCount || 0})
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Total payouts reconciled</p>
        </div>

        {/* Card 3: Inventory Value */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">Inventory Value</p>
              <MiniSparkline tone="indigo" />
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Boxes className="h-5 w-5" />
            </div>
          </div>

          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {fmtINR(metrics.totalInventoryValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {fmtINR(metrics.garmentStockValue)} garments + {fmtINR(metrics.packagingStockValue)} pack
          </p>
        </div>

        {/* Card 4: GST & Tax Summary */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">GST &amp; Tax Summary</p>
              <MiniSparkline tone="sky" />
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-50 text-violet-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
          </div>

          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {fmtINR(metrics.totalGstCollected)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            ITC: {fmtINR(metrics.totalGstItc)} • TDS: {fmtINR(metrics.totalTdsDeducted)}
          </p>
        </div>
      </section>

      {/* Middle Analytics Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Platform Performance Comparison */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mb-4">
            <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
              Platform Performance Comparison
            </h3>
            <p className="text-xs text-slate-500">
              Marketplace volume, returns, packaging spend &amp; net margin breakdown
            </p>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-xs">
              <thead>
                <tr className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-3">Platform</th>
                  <th className="px-3 py-2.5 text-right">Orders</th>
                  <th className="px-3 py-2.5 text-right">Delivered</th>
                  <th className="px-3 py-2.5 text-right">RTO %</th>
                  <th className="px-3 py-2.5 text-right">Pack Cost</th>
                  <th className="px-3 py-2.5 text-right">Settlement</th>
                  <th className="pl-3 py-2.5 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {platformPerformance.map((row) => (
                  <tr key={row.platform} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-3">
                      <PlatformBadge platform={row.platform} />
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-800">
                      {row.totalOrders}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-slate-600">
                      {row.deliveredCount}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span
                        className={
                          row.returnRatePct > 20
                            ? 'font-semibold text-rose-600'
                            : 'text-slate-600'
                        }
                      >
                        {row.returnRatePct}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-slate-600">
                      {fmtINR(row.totalPackagingCost)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">
                      {fmtINR(row.totalSettlement)}
                    </td>
                    <td
                      className={`pl-3 py-3 text-right font-bold ${
                        row.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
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
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 tabular-nums"
              >
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={row.platform} />
                  <span
                    className={`text-sm font-bold ${
                      row.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {row.netProfit >= 0 ? `+${fmtINR(row.netProfit)}` : fmtINR(row.netProfit)}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-500">
                  <span>Orders: {row.totalOrders}</span>
                  <span>Del: {row.deliveredCount}</span>
                  <span>RTO: {row.returnRatePct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Profit Trend */}
        <div className="lg:col-span-5">
          <DailyProfitAreaChart
            trendSeries={trendSeries}
            totalNetProfit={metrics.grossOrderProfit}
          />
        </div>
      </section>

      {/* Bottom 3-Column Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div id="calculator" className="lg:col-span-4 scroll-mt-20">
          <ListingPriceCalculator calculatorDefaults={data?.calculatorDefaults} />
        </div>

        {/* Middle: Low Stock & Alerts */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">Low Stock &amp; Alerts</h3>
            <p className="text-xs text-slate-500">
              Critical operational alerts and action items
            </p>

            {!hasAnyAlerts ? (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-emerald-900">All Operations Healthy</p>
                  <p className="text-[11px] text-emerald-700">
                    Garments, polybags, returns, and payouts are up to date.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {alerts.lowStockPackaging.slice(0, 2).map((pk) => (
                  <Link
                    key={pk.id}
                    to="/inventory?tab=packaging"
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      <span className="truncate">
                        {pk.name} — {pk.currentStock} {pk.unit} left
                      </span>
                    </span>
                    <span className="text-[11px] text-amber-700 shrink-0">Restock →</span>
                  </Link>
                ))}

                {alerts.lowStockProducts.slice(0, 2).map((p) => (
                  <Link
                    key={p.variantId}
                    to="/inventory"
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs font-semibold text-rose-900 hover:bg-rose-100/70 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                      <span className="truncate">
                        {p.productTitle} ({p.color} {p.size}) — {p.stock} left
                      </span>
                    </span>
                    <span className="text-[11px] text-rose-700 shrink-0">Add Lot →</span>
                  </Link>
                ))}

                {(alerts.returnQcHoldQty || 0) > 0 && (
                  <Link
                    to="/return-qc"
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>{alerts.returnQcHoldQty} returned pcs awaiting QC / Wash check</span>
                    </span>
                    <span className="text-[11px] text-amber-700 shrink-0">Inspect →</span>
                  </Link>
                )}

                {alerts.unsettledDeliveredCount > 0 && (
                  <Link
                    to="/expenses?tab=settlements"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors tabular-nums"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Landmark className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        {alerts.unsettledDeliveredCount} Delivered orders awaiting payout (
                        {fmtINR(alerts.pendingReceivable)})
                      </span>
                    </span>
                    <span className="text-[11px] text-emerald-700 shrink-0">Reconcile →</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: 1-Click CSV Exports */}
        <div
          id="exports"
          className="lg:col-span-4 scroll-mt-20 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between"
        >
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">1-Click CSV Exports</h3>
            <p className="text-xs text-slate-500">
              Export transactional data and tax-ready spreadsheets
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {EXPORT_BUTTONS.map((btn) => (
              <button
                key={btn.type}
                type="button"
                disabled={exportingType === btn.type}
                onClick={() => handleExportCsv(btn.type)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-900 disabled:opacity-60 transition-colors"
              >
                {exportingType === btn.type ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                )}
                <span className="truncate">{btn.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={exportingType === 'settlements'}
            onClick={() => handleExportCsv('settlements')}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            {exportingType === 'settlements' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
            ) : (
              <Download className="h-3.5 w-3.5 text-slate-400" />
            )}
            Bank Settlements CSV
          </button>
        </div>
      </section>
    </div>
  );
}
