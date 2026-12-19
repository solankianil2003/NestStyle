import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Plus,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { buildZipBlob } from '../lib/zipBuilder';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import PlatformBadge from '../components/ui/PlatformBadge';
import ProductThumb from '../components/ui/ProductThumb';
import InfoTooltip from '../components/ui/InfoTooltip';
import MiniSparkline from '../components/dashboard/MiniSparkline';
import DailyProfitAreaChart from '../components/dashboard/DailyProfitAreaChart';
import ListingPriceCalculator from '../components/dashboard/ListingPriceCalculator';

const PERIODS = [
  { id: '7d', labelKey: 'dashboard.period7d' },
  { id: '30d', labelKey: 'dashboard.period30d' },
  { id: '90d', labelKey: 'dashboard.period90d' },
  { id: 'all', labelKey: 'dashboard.periodAll' },
];

const EXPORT_BUTTONS = [
  { type: 'orders', labelKey: 'dashboard.csvOrders' },
  { type: 'inventory', labelKey: 'dashboard.csvInventory' },
  { type: 'packaging', labelKey: 'dashboard.csvPackaging' },
  { type: 'expenses', labelKey: 'dashboard.csvExpenses' },
];

const UI_MODE_KEY = 'sellerdesk_dashboard_mode';
const GUIDE_HIDDEN_KEY = 'sellerdesk_hide_guide';

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function DashboardPage() {
  const { canEditWorkspace } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t } = useLanguage();
  const location = useLocation();

  const [period, setPeriod] = useState('all');
  const [uiMode, setUiMode] = useState(() => {
    try {
      return localStorage.getItem(UI_MODE_KEY) === 'full' ? 'full' : 'simple';
    } catch {
      return 'simple';
    }
  });
  const [guideHidden, setGuideHidden] = useState(() => {
    try {
      return localStorage.getItem(GUIDE_HIDDEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [exportingType, setExportingType] = useState('');
  const [designRankTab, setDesignRankTab] = useState('winners');

  const handleModeChange = (nextMode) => {
    setUiMode(nextMode);
    try {
      localStorage.setItem(UI_MODE_KEY, nextMode);
    } catch {
    }
  };

  const toggleGuideVisibility = (hide) => {
    setGuideHidden(hide);
    try {
      localStorage.setItem(GUIDE_HIDDEN_KEY, String(hide));
    } catch {
    }
  };

  const loadOverview = useCallback(async () => {
    try {
      const { data: resp } = await api.get(`/api/dashboard/overview?period=${period}`);
      setData(resp);
    } catch (err) {
      showError(extractApiError(err, t('dashboard.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [period, showError, t]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (loading || !location.hash) return;
    const targetId = location.hash.replace('#', '');
    if (targetId === 'exports') {
      handleModeChange('full');
    }
    setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }, [loading, location.hash]);

  const handleExportCsv = async (type) => {
    setExportingType(type);
    try {
      const response = await api.get(`/api/dashboard/export/${type}`, {
        responseType: 'blob',
      });
      const filename = `sellerdesk-${type}.csv`;
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(t('dashboard.downloadedCsv', { filename }));
    } catch (err) {
      showError(extractApiError(err, t('dashboard.exportFailed', { type })));
    } finally {
      setExportingType('');
    }
  };

  const handleExportAllZip = async () => {
    setExportingType('all-zip');
    try {
      const types = ['orders', 'inventory', 'packaging', 'expenses', 'settlements'];
      const responses = await Promise.all(
        types.map((type) =>
          api.get(`/api/dashboard/export/${type}`, { responseType: 'arraybuffer' })
        )
      );
      const entries = responses.map((res, idx) => ({
        name: `sellerdesk-${types[idx]}.csv`,
        bytes: new Uint8Array(res.data),
      }));
      const zipBlob = buildZipBlob(entries);
      const filename = `sellerdesk-all-reports-${new Date().toISOString().slice(0, 10)}.zip`;
      const url = window.URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(t('dashboard.downloadedCsv', { filename }));
    } catch (err) {
      showError(extractApiError(err, t('dashboard.exportFailed', { type: 'zip' })));
    } finally {
      setExportingType('');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          {t('dashboard.loading')}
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
  const productPerformance = data?.productPerformance || [];
  const trendSeries = data?.trendSeries || [];
  const calcDefaults = data?.calculatorDefaults || {};

  const topWinningDesigns = [...productPerformance].sort(
    (a, b) =>
      b.estimatedProfit - a.estimatedProfit || b.dispatchedUnits - a.dispatchedUnits
  );
  const highRtoDesigns = productPerformance
    .filter((r) => r.returnUnits > 0 || r.returnRatePct > 0)
    .sort((a, b) => b.returnRatePct - a.returnRatePct || b.returnUnits - a.returnUnits);
  const highRtoCount = highRtoDesigns.filter(
    (r) => r.returnRatePct >= 20 && r.dispatchedUnits + r.returnUnits >= 2
  ).length;
  const displayedDesigns =
    designRankTab === 'rtoAlert' ? highRtoDesigns : topWinningDesigns;

  const trueProfit = Number(metrics.trueNetProfit) || 0;
  const hasBankPayouts = Boolean(metrics.hasBankPayouts);
  const bankAmt = Number(metrics.totalBankReceived) || 0;
  const profitMarginOnBank =
    bankAmt > 0 ? ((trueProfit / bankAmt) * 100).toFixed(1) : '0.0';
  const hasAnyAlerts =
    alerts.lowStockProducts.length > 0 ||
    alerts.lowStockPackaging.length > 0 ||
    (alerts.pendingReceivable || 0) > 0 ||
    (alerts.returnQcHoldQty || 0) > 0;

  const step1Done =
    (calcDefaults.recipes?.length || 0) > 0 ||
    (metrics.packagingStockValue || 0) > 0 ||
    (metrics.packagingUsedCost || 0) > 0 ||
    (alerts.lowStockPackaging?.length || 0) > 0;
  const step2Done = (calcDefaults.products?.length || 0) > 0;
  const step3Done = (metrics.totalDispatchedUnits || 0) > 0;
  const step4Done = hasBankPayouts;

  const setupSteps = [
    {
      id: 'step1',
      num: '1',
      done: step1Done,
      title: t('dashboard.step1Title'),
      desc: t('dashboard.step1Desc'),
      to: '/inventory?tab=packaging',
      idleBadge: 'bg-sky-100 text-sky-700',
      hoverBorder: 'hover:border-sky-300',
    },
    {
      id: 'step2',
      num: '2',
      done: step2Done,
      title: t('dashboard.step2Title'),
      desc: t('dashboard.step2Desc'),
      to: '/inventory',
      idleBadge: 'bg-violet-100 text-violet-700',
      hoverBorder: 'hover:border-violet-300',
    },
    {
      id: 'step3',
      num: '3',
      done: step3Done,
      title: t('dashboard.step3Title'),
      desc: t('dashboard.step3Desc'),
      to: '/orders',
      idleBadge: 'bg-amber-100 text-amber-800',
      hoverBorder: 'hover:border-amber-300',
    },
    {
      id: 'step4',
      num: '4',
      done: step4Done,
      title: t('dashboard.step4Title'),
      desc: t('dashboard.step4Desc'),
      to: '/expenses?tab=settlements',
      idleBadge: 'bg-emerald-100 text-emerald-700',
      hoverBorder: 'hover:border-emerald-300',
    },
  ];
  const stepsCompleted = setupSteps.filter((s) => s.done).length;
  const setupProgressPct = Math.round((stepsCompleted / 4) * 100);
  const showSetupGuide = !guideHidden || stepsCompleted < 4;

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('dashboard.title')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => handleModeChange('simple')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                uiMode === 'simple'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs shadow-emerald-600/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('dashboard.simpleView')}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('full')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                uiMode === 'full'
                  ? 'bg-gradient-to-r from-indigo-600 to-sky-600 text-white shadow-xs shadow-indigo-600/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('dashboard.detailedView')}
            </button>
          </div>

          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                  period === p.id
                    ? 'bg-gradient-to-r from-slate-800 to-indigo-900 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {t(p.labelKey)}
              </button>
            ))}
          </div>

          {canEditWorkspace && (
            <>
              <Link
                to="/orders"
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-emerald-600/20 hover:brightness-105 transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 shrink-0" /> {t('dashboard.logOrders')}
              </Link>

              <Link
                to="/inventory"
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-sky-800 hover:bg-sky-100/80 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5 text-sky-600 shrink-0" /> {t('dashboard.addLot')}
              </Link>

              {uiMode === 'full' && (
                <Link
                  to="/expenses?tab=settlements"
                  className="sd-btn-press hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-indigo-800 hover:bg-indigo-100/80 transition-colors whitespace-nowrap shrink-0"
                >
                  <Landmark className="h-3.5 w-3.5 text-indigo-600 shrink-0" /> {t('dashboard.recordPayout')}
                </Link>
              )}
            </>
          )}
        </div>
      </section>

      {showSetupGuide ? (
        <section className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-sky-50/40 p-4 sm:p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('dashboard.setupGuideTitle', { done: stepsCompleted })}
              </h3>
              <p className="text-xs text-slate-500">{t('dashboard.setupGuideSub')}</p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/guide"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline whitespace-nowrap"
              >
                {t('nav.guide')} →
              </Link>
              {stepsCompleted === 4 && (
                <button
                  type="button"
                  onClick={() => toggleGuideVisibility(true)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap"
                >
                  {t('dashboard.hideGuide')}
                </button>
              )}
            </div>
          </div>

          <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 transition-all duration-500 ease-out"
              style={{ width: `${Math.max(6, setupProgressPct)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {setupSteps.map((st, idx) => (
              <Link
                key={st.id}
                to={st.to}
                className={`sd-card-hover sd-stagger-${idx + 1} flex flex-col justify-between rounded-xl border px-3.5 py-3 ${
                  st.done
                    ? 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/75 to-white hover:border-emerald-300'
                    : `border-slate-200/90 bg-white ${st.hoverBorder}`
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{st.title}</p>
                    {st.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${st.idleBadge}`}
                      >
                        {st.num}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{st.desc}</p>
                </div>
                <p
                  className={`mt-2 text-[11px] font-semibold ${
                    st.done ? 'text-emerald-700' : 'text-indigo-700'
                  }`}
                >
                  {st.done ? t('dashboard.stepDone') : t('dashboard.stepNext')}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toggleGuideVisibility(false)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            {t('dashboard.showGuide', { done: stepsCompleted })}
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className={`sd-card-hover sd-stagger-1 rounded-2xl border p-5 ${
            !hasBankPayouts
              ? 'border-slate-200/90 bg-gradient-to-br from-emerald-50/45 via-white to-white'
              : trueProfit >= 0
                ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/75 via-white to-white'
                : 'border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-white'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-600">{t('dashboard.realProfit')}</p>
              <MiniSparkline
                tone={!hasBankPayouts ? 'emerald' : trueProfit >= 0 ? 'emerald' : 'rose'}
                series={trendSeries.map((pt) => pt.dispatchedUnits || 0)}
              />
            </div>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                !hasBankPayouts || trueProfit >= 0
                  ? 'border-emerald-200/80 bg-emerald-100/80 text-emerald-700'
                  : 'border-rose-200/80 bg-rose-100/80 text-rose-700'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>

          {hasBankPayouts ? (
            <>
              <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                <p
                  className={`text-2xl font-bold tracking-tight tabular-nums ${
                    trueProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {fmtINR(trueProfit)}
                </p>
                {bankAmt > 0 && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      trueProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    · {trueProfit >= 0 ? '+' : ''}
                    {profitMarginOnBank}%
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {t('dashboard.realProfitFormulaSub', {
                  stock: fmtINR(metrics.netGarmentCostUsed),
                  pack: fmtINR(metrics.packagingUsedCost),
                  extra: fmtINR(metrics.extraExpenses ?? metrics.operatingOverheads),
                })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-800 tabular-nums">
                ₹0
              </p>
              <p className="mt-1 text-xs text-slate-500 font-medium">
                {t('dashboard.addBankPayoutHint')}
              </p>
            </>
          )}
        </div>

        <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-600">{t('dashboard.bankReceived')}</p>
              <MiniSparkline
                tone="indigo"
                series={trendSeries.map((pt) => pt.bankReceived || 0)}
              />
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
              <Landmark className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {fmtINR(metrics.totalBankReceived)}
            </p>
            {(metrics.pendingReceivable || 0) > 0 && (
              <span className="text-xs font-semibold text-amber-700 tabular-nums">
                ·{' '}
                {t('dashboard.pendingBadge', {
                  amount: fmtINR(metrics.pendingReceivable),
                  count: metrics.unsettledDeliveredCount || 0,
                })}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {t('dashboard.cashflowSub', {
              cashflow: fmtINR(metrics.cashflowNet || 0),
            })}
          </p>
        </div>

        <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50/65 via-white to-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-600">
                {t('dashboard.inventoryValue')}
              </p>
              <MiniSparkline tone="amber" />
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
              <Boxes className="h-4 w-4" />
            </div>
          </div>

          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {fmtINR(metrics.totalInventoryValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {t('dashboard.inventorySub', {
              garments: fmtINR(metrics.garmentStockValue),
              pack: fmtINR(metrics.packagingStockValue),
            })}
          </p>
        </div>

        {uiMode === 'simple' ? (
          <Link
            to="/orders"
            className="sd-card-hover sd-stagger-4 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/70 via-white to-white p-5 hover:border-sky-300 block"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-600">
                  {t('dashboard.ordersAndReturns')}
                </p>
                <MiniSparkline
                  tone="sky"
                  series={trendSeries.map((pt) => pt.dispatchedUnits || 0)}
                />
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
                <ShoppingCart className="h-4 w-4" />
              </div>
            </div>

            <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {(metrics.totalDispatchedUnits || 0).toLocaleString('en-IN')} {t('common.pcs')}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {(metrics.totalDeliveredUnits || 0) > 0 || (metrics.totalReturnedUnits || 0) > 0
                ? t('dashboard.ordersDeliveredReturned', {
                    delivered: metrics.totalDeliveredUnits || 0,
                    returned: metrics.totalReturnedUnits || 0,
                  })
                : t('dashboard.ordersPendingToSend', {
                    dispatched: metrics.totalDispatchedUnits || 0,
                  })}
            </p>
          </Link>
        ) : (
          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-violet-200/75 bg-gradient-to-br from-violet-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5 min-w-0">
                <p className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <span>{t('dashboard.gstTaxSummary')}</span>
                  <InfoTooltip text={t('tooltips.gst')} />
                </p>
                <MiniSparkline tone="violet" />
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-200/80 bg-violet-100/80 text-violet-700">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
            </div>

            <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {fmtINR(metrics.totalGstCollected)}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500 tabular-nums">
              <span>
                {t('dashboard.gstSub', {
                  itc: fmtINR(metrics.totalGstItc),
                  tds: fmtINR(metrics.totalTdsDeducted),
                })}
              </span>
              <InfoTooltip text={`${t('tooltips.itc')} ${t('tooltips.tds')}`} />
            </p>
          </div>
        )}
      </section>

      {uiMode === 'simple' ? (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
          <div id="calculator" className="lg:col-span-6 scroll-mt-20">
            <ListingPriceCalculator
              calculatorDefaults={data?.calculatorDefaults}
              defaultAdvancedOpen={false}
            />
          </div>

          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="sd-card-hover overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
              <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-500" />
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-slate-900">
                      {t('dashboard.lowStockAlertsTitle')}
                    </h3>
                    <p className="text-xs text-slate-500">{t('dashboard.lowStockAlertsSub')}</p>
                  </div>
                </div>

                {!hasAnyAlerts ? (
                  <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/55 p-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {t('dashboard.allHealthyTitle')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t('dashboard.allHealthySub')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {alerts.lowStockPackaging.slice(0, 2).map((pk) => (
                      <Link
                        key={pk.id}
                        to="/inventory?tab=packaging"
                        className="flex items-center justify-between gap-2 rounded-lg px-2 -mx-2 py-2.5 text-xs font-semibold text-slate-800 hover:bg-amber-50/70 hover:text-amber-900 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.packLeft', {
                              name: pk.name,
                              qty: pk.currentStock,
                              unit: pk.unit,
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-amber-700 shrink-0 whitespace-nowrap">
                          {t('dashboard.restockArrow')}
                        </span>
                      </Link>
                    ))}

                    {alerts.lowStockProducts.slice(0, 2).map((p) => (
                      <Link
                        key={p.variantId}
                        to="/inventory"
                        className="flex items-center justify-between gap-2 rounded-lg px-2 -mx-2 py-2.5 text-xs font-semibold text-slate-800 hover:bg-rose-50/70 hover:text-rose-900 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ProductThumb
                            imageUrl={p.imageUrl}
                            title={p.productTitle}
                            subtitle={`${p.color} · ${p.size}`}
                            size="xs"
                            zoomable={false}
                          />
                          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.productLeft', {
                              title: p.productTitle,
                              color: p.color,
                              size: p.size,
                              qty: p.stock,
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-rose-700 shrink-0 whitespace-nowrap">
                          {t('dashboard.addLotArrow')}
                        </span>
                      </Link>
                    ))}

                  {(alerts.returnQcHoldQty || 0) > 0 && (
                    <Link
                      to="/return-qc"
                      className="flex items-center justify-between gap-2 rounded-lg px-2 -mx-2 py-2.5 text-xs font-semibold text-slate-800 hover:bg-amber-50/70 hover:text-amber-900 transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                        <span className="truncate">
                          {t('dashboard.qcAwaitingMsg', { count: alerts.returnQcHoldQty })}
                        </span>
                      </span>
                      <span className="text-[11px] text-amber-700 shrink-0 whitespace-nowrap">
                        {t('dashboard.inspectArrow')}
                      </span>
                    </Link>
                  )}

                  {(alerts.pendingReceivable || 0) > 0 && (
                    <Link
                      to="/expenses?tab=settlements"
                      className="flex items-center justify-between gap-2 rounded-lg px-2 -mx-2 py-2.5 text-xs font-semibold text-slate-800 hover:bg-indigo-50/70 hover:text-indigo-900 transition-colors tabular-nums"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Landmark className="h-4 w-4 text-indigo-600 shrink-0" />
                        <span className="truncate">
                          {t('dashboard.deliveredAwaitingPayout', {
                            count: alerts.unsettledDeliveredCount,
                            amount: fmtINR(alerts.pendingReceivable),
                          })}
                        </span>
                      </span>
                      <span className="text-[11px] text-indigo-700 shrink-0 whitespace-nowrap">
                        {t('dashboard.matchArrow')}
                      </span>
                    </Link>
                  )}
                </div>
              )}
              </div>
            </div>

            <div className="sd-card-hover flex-1 overflow-hidden rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-between">
              <div className="h-1 w-full bg-gradient-to-r from-fuchsia-500 via-sky-500 to-amber-500" />
              <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  {t('dashboard.appQuickTitle')}
                </h3>
                <p className="text-xs text-slate-500">{t('dashboard.appQuickSub')}</p>

                <div className="mt-3 divide-y divide-slate-100 text-xs tabular-nums">
                  {platformPerformance.map((row) => {
                    const bankVal = Number(row.bankReceived ?? row.totalSettlement) || 0;
                    const profitVal = Number(row.realProfit ?? row.netProfit) || 0;
                    const dispPcs = row.dispatchedUnits ?? row.totalOrders ?? 0;
                    const retPcs = row.returnUnits ?? row.returnCount ?? 0;
                    return (
                      <div
                        key={row.platform}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlatformBadge platform={row.platform} />
                          <span className="text-slate-500 truncate">
                            {dispPcs} sent · {retPcs} ret
                          </span>
                        </div>
                        <span
                          className={`font-bold whitespace-nowrap ${
                            bankVal === 0 && profitVal <= 0
                              ? 'text-slate-500'
                              : profitVal >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                          }`}
                        >
                          {profitVal >= 0 ? `+${fmtINR(profitVal)}` : fmtINR(profitVal)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleModeChange('full')}
                className="sd-btn-press mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 hover:brightness-105 transition-all"
              >
                {t('dashboard.showFullReportBtn')}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
              <div className="h-1 w-full bg-gradient-to-r from-fuchsia-500 via-sky-500 to-amber-500" />
              <div className="p-5">
              <div className="mb-4">
                <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
                  {t('dashboard.platformComparison')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('dashboard.platformComparisonSub')}
                </p>
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">{t('dashboard.colPlatform')}</th>
                      <th className="px-3 py-2.5 text-right">{t('dashboard.colDispatchedPcs')}</th>
                      <th className="px-3 py-2.5 text-right">{t('dashboard.colDelivered')}</th>
                      <th className="px-3 py-2.5 text-right">
                        <span className="inline-flex items-center justify-end gap-1">
                          {t('dashboard.colRtoPct')}
                          <InfoTooltip text={t('tooltips.rto')} />
                        </span>
                      </th>
                      <th className="px-3 py-2.5 text-right">{t('dashboard.colPackCost')}</th>
                      <th className="px-3 py-2.5 text-right">{t('dashboard.colBankReceived')}</th>
                      <th className="pl-3 py-2.5 text-right">{t('dashboard.colNetProfit')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {platformPerformance.map((row) => {
                      const bankVal = Number(row.bankReceived ?? row.totalSettlement) || 0;
                      const profitVal = Number(row.realProfit ?? row.netProfit) || 0;
                      const dispPcs = row.dispatchedUnits ?? row.totalOrders ?? 0;
                      const delPcs = row.deliveredUnits ?? row.deliveredCount ?? 0;
                      const retPcs = row.returnUnits ?? row.returnCount ?? 0;
                      return (
                        <tr key={row.platform} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 pr-3">
                            <PlatformBadge platform={row.platform} />
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-slate-800">
                            {dispPcs}
                          </td>
                          <td className="px-3 py-3 text-right font-medium text-slate-600">
                            {delPcs}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span
                              className={
                                row.returnRatePct > 20
                                  ? 'font-semibold text-rose-600'
                                  : 'text-slate-600'
                              }
                            >
                              {retPcs} ({row.returnRatePct}%)
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            {fmtINR(row.totalPackagingCost)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-slate-900">
                            {fmtINR(bankVal)}
                          </td>
                          <td
                            className={`pl-3 py-3 text-right font-bold ${
                              bankVal === 0 && profitVal <= 0
                                ? 'text-slate-500'
                                : profitVal >= 0
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                            }`}
                          >
                            {profitVal >= 0 ? `+${fmtINR(profitVal)}` : fmtINR(profitVal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {platformPerformance.map((row) => {
                  const bankVal = Number(row.bankReceived ?? row.totalSettlement) || 0;
                  const profitVal = Number(row.realProfit ?? row.netProfit) || 0;
                  const dispPcs = row.dispatchedUnits ?? row.totalOrders ?? 0;
                  const delPcs = row.deliveredUnits ?? row.deliveredCount ?? 0;
                  return (
                    <div
                      key={row.platform}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 tabular-nums"
                    >
                      <div className="flex items-center justify-between">
                        <PlatformBadge platform={row.platform} />
                        <span
                          className={`text-sm font-bold ${
                            bankVal === 0 && profitVal <= 0
                              ? 'text-slate-500'
                              : profitVal >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                          }`}
                        >
                          {profitVal >= 0 ? `+${fmtINR(profitVal)}` : fmtINR(profitVal)}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-500">
                        <span>{t('dashboard.mobileOrders', { count: dispPcs })}</span>
                        <span>{t('dashboard.mobileDel', { count: delPcs })}</span>
                        <span>{t('dashboard.mobileRto', { pct: row.returnRatePct })}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <DailyProfitAreaChart
                trendSeries={trendSeries}
                totalDispatchedUnits={metrics.totalDispatchedUnits || 0}
                totalBankReceived={metrics.totalBankReceived || 0}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
            <div id="calculator" className="lg:col-span-4 scroll-mt-20">
              <ListingPriceCalculator
                calculatorDefaults={data?.calculatorDefaults}
                defaultAdvancedOpen={true}
              />
            </div>

            <div className="lg:col-span-4 overflow-hidden rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-between">
              <div>
                <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-500" />
                <div className="p-5">
                <h3 className="text-[15px] font-bold text-slate-900">
                  {t('dashboard.lowStockAlertsTitle')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('dashboard.lowStockAlertsSub')}
                </p>

                {!hasAnyAlerts ? (
                  <div className="mt-5 flex items-center gap-3 pt-4 border-t border-slate-100">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {t('dashboard.allHealthyTitle')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t('dashboard.allHealthySub')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {alerts.lowStockPackaging.slice(0, 2).map((pk) => (
                      <Link
                        key={pk.id}
                        to="/inventory?tab=packaging"
                        className="flex items-center justify-between gap-2 py-2.5 text-xs font-semibold text-slate-800 hover:text-emerald-700 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.packLeft', {
                              name: pk.name,
                              qty: pk.currentStock,
                              unit: pk.unit,
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-emerald-700 shrink-0 inline-flex items-center gap-0.5">
                          {t('dashboard.restockArrow')}
                          <ChevronRight className="h-3 w-3" />
                        </span>
                      </Link>
                    ))}

                    {alerts.lowStockProducts.slice(0, 2).map((p) => (
                      <Link
                        key={p.variantId}
                        to="/inventory"
                        className="flex items-center justify-between gap-2 py-2.5 text-xs font-semibold text-slate-800 hover:text-emerald-700 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ProductThumb
                            imageUrl={p.imageUrl}
                            title={p.productTitle}
                            subtitle={`${p.color} · ${p.size}`}
                            size="xs"
                            zoomable={false}
                          />
                          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.productLeft', {
                              title: p.productTitle,
                              color: p.color,
                              size: p.size,
                              qty: p.stock,
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-emerald-700 shrink-0">
                          {t('dashboard.addLotArrow')}
                        </span>
                      </Link>
                    ))}

                    {(alerts.returnQcHoldQty || 0) > 0 && (
                      <Link
                        to="/return-qc"
                        className="flex items-center justify-between gap-2 py-2.5 text-xs font-semibold text-slate-800 hover:text-emerald-700 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.qcAwaitingMsg', { count: alerts.returnQcHoldQty })}
                          </span>
                        </span>
                        <span className="text-[11px] text-emerald-700 shrink-0">
                          {t('dashboard.inspectArrow')}
                        </span>
                      </Link>
                    )}

                    {(alerts.pendingReceivable || 0) > 0 && (
                      <Link
                        to="/expenses?tab=settlements"
                        className="flex items-center justify-between gap-2 py-2.5 text-xs font-semibold text-slate-800 hover:text-emerald-700 transition-colors tabular-nums"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Landmark className="h-4 w-4 text-slate-600 shrink-0" />
                          <span className="truncate">
                            {t('dashboard.deliveredAwaitingPayout', {
                              count: alerts.unsettledDeliveredCount,
                              amount: fmtINR(alerts.pendingReceivable),
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-emerald-700 shrink-0">
                          {t('dashboard.matchArrow')}
                        </span>
                      </Link>
                    )}
                  </div>
                )}
                </div>
              </div>
            </div>

            <div
              id="exports"
              className="lg:col-span-4 scroll-mt-20 overflow-hidden rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-between"
            >
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500" />
              <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">{t('dashboard.csvTitle')}</h3>
                <p className="text-xs text-slate-500">
                  {t('dashboard.csvSub')}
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
                    <span className="truncate">{t(btn.labelKey)}</span>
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
                {t('dashboard.csvSettlements')}
              </button>

              <button
                type="button"
                disabled={exportingType === 'all-zip'}
                onClick={handleExportAllZip}
                className="sd-btn-press mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 hover:brightness-105 disabled:opacity-60 transition-all"
              >
                {exportingType === 'all-zip' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                )}
                {t('dashboard.csvAllZip') || 'Download All Sheets (.zip)'}
              </button>
              </div>
            </div>
          </section>
        </>
      )}

      {productPerformance.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500" />
          <div className="p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  {t('dashboard.designRankTitle')}
                </h3>
                <p className="text-xs text-slate-500">{t('dashboard.designRankSub')}</p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setDesignRankTab('winners')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    designRankTab === 'winners'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('dashboard.designWinnersTab')} ({topWinningDesigns.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDesignRankTab('rtoAlert')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    designRankTab === 'rtoAlert'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{t('dashboard.designRtoAlertTab')}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      designRankTab === 'rtoAlert'
                        ? 'bg-white/20 text-white'
                        : highRtoCount > 0
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {highRtoCount > 0 ? highRtoCount : highRtoDesigns.length}
                  </span>
                </button>
              </div>
            </div>

            {displayedDesigns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                {t('dashboard.designRankEmptyRto')}
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 pr-3">{t('dashboard.colDesign')}</th>
                        <th className="px-3 py-2.5 text-right">{t('dashboard.colDispatchedPcs')}</th>
                        <th className="px-3 py-2.5 text-right">{t('dashboard.colDelivered')}</th>
                        <th className="px-3 py-2.5 text-right">{t('dashboard.colRtoPct')}</th>
                        <th className="px-3 py-2.5 text-right">{t('dashboard.colRevenue')}</th>
                        <th className="px-3 py-2.5 text-right">{t('dashboard.colCostUsed')}</th>
                        <th className="pl-3 py-2.5 text-right">{t('dashboard.colEstProfit')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedDesigns.slice(0, 10).map((row) => {
                        const isHighRto =
                          row.returnRatePct >= 20 && row.dispatchedUnits + row.returnUnits >= 2;
                        const profit = Number(row.estimatedProfit) || 0;
                        return (
                          <tr key={row.productId} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 pr-3">
                              <div className="flex items-center gap-2.5">
                                <ProductThumb
                                  imageUrl={row.imageUrl}
                                  title={row.title}
                                  subtitle={row.category}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                                    {row.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500">{row.category}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-slate-800">
                              {row.dispatchedUnits}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-600">
                              {row.deliveredUnits}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                  isHighRto
                                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                                    : 'border-slate-200 bg-slate-50 text-slate-600'
                                }`}
                              >
                                {row.returnUnits} ({row.returnRatePct}%)
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right text-slate-700">
                              {fmtINR(row.totalRevenue)}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-600">
                              {fmtINR(row.garmentCostUsed)}
                            </td>
                            <td
                              className={`pl-3 py-3 text-right font-bold ${
                                profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {profit >= 0 ? `+${fmtINR(profit)}` : fmtINR(profit)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:hidden tabular-nums">
                  {displayedDesigns.slice(0, 8).map((row) => {
                    const isHighRto =
                      row.returnRatePct >= 20 && row.dispatchedUnits + row.returnUnits >= 2;
                    const profit = Number(row.estimatedProfit) || 0;
                    return (
                      <div
                        key={row.productId}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ProductThumb
                              imageUrl={row.imageUrl}
                              title={row.title}
                              subtitle={row.category}
                              size="xs"
                              zoomable={false}
                            />
                            <p className="text-xs font-bold text-slate-900 truncate">{row.title}</p>
                          </div>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {profit >= 0 ? `+${fmtINR(profit)}` : fmtINR(profit)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {row.dispatchedUnits} {t('common.pcs')} · Del {row.deliveredUnits}
                          </span>
                          <span
                            className={
                              isHighRto ? 'font-semibold text-rose-600' : 'text-slate-600'
                            }
                          >
                            RTO: {row.returnUnits} ({row.returnRatePct}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
