import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Percent,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import PlatformBadge, { MarketplaceLogo } from '../components/ui/PlatformBadge';
import { getPlatformButtonTone } from '../lib/platformStyles';
import InfoTooltip from '../components/ui/InfoTooltip';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ExpenseModal from '../components/finance/ExpenseModal';
import SettlementModal from '../components/finance/SettlementModal';
import CsvSettlementImportModal from '../components/finance/CsvSettlementImportModal';
import SupplierTransactionModal from '../components/finance/SupplierTransactionModal';
import GstPrintModal from '../components/finance/GstPrintModal';
import MuiSelectField, { MuiMenuItem } from '../components/ui/MuiSelectField';

const TABS = [
  { id: 'expenses', labelKey: 'expenses.tabExpenses' },
  { id: 'settlements', labelKey: 'expenses.tabSettlements' },
  { id: 'khata', labelKey: 'expenses.tabKhata' },
  { id: 'gst', labelKey: 'expenses.tabGst' },
];

const EXPENSE_CATEGORIES = [
  'All',
  'Garment Purchase',
  'Packaging Purchase',
  'Marketplace Ads',
  'Shipping & Transport',
  'Office & Utilities',
  'Software & Tools',
  'GST / Tax Payment',
  'Other',
];

const PLATFORM_PILLS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

const QUICK_KHARCHA_CHIPS = [
  {
    labelKey: 'expenses.presetLabels',
    titleKey: 'expenses.presetLabelsTitle',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'Cash',
  },
  {
    labelKey: 'expenses.presetTape',
    titleKey: 'expenses.presetTapeTitle',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'UPI',
  },
  {
    labelKey: 'expenses.presetTempo',
    titleKey: 'expenses.presetTempoTitle',
    category: 'Shipping & Transport',
    platform: 'All',
    paymentMode: 'Cash',
  },
  {
    labelKey: 'expenses.presetHelper',
    titleKey: 'expenses.presetHelperTitle',
    category: 'Office & Utilities',
    platform: 'All',
    paymentMode: 'Cash',
  },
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

function fmtMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  });
}

export default function ExpensesPage() {
  const { canEditWorkspace } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const initialTab = TABS.some((x) => x.id === rawTab) ? rawTab : 'expenses';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);

  const [expenses, setExpenses] = useState([]);
  const [expenseSummary, setExpenseSummary] = useState({
    totalExpenses: 0,
    garmentSpend: 0,
    packagingSpend: 0,
    adsAndOpsSpend: 0,
    totalGstItc: 0,
  });

  const [settlements, setSettlements] = useState([]);
  const [settlementSummary, setSettlementSummary] = useState({
    totalBankReceived: 0,
    pendingReceivable: 0,
    unsettledDeliveredCount: 0,
    totalTdsDeducted: 0,
    totalAdsOrPenalty: 0,
  });
  const [unsettledOrders, setUnsettledOrders] = useState([]);
  const [quickSelectedIds, setQuickSelectedIds] = useState({});

  const [suppliers, setSuppliers] = useState([]);
  const [supplierSummary, setSupplierSummary] = useState({
    totalSuppliers: 0,
    totalPurchases: 0,
    totalPaid: 0,
    totalDue: 0,
    suppliersWithDue: 0,
  });
  const [expandedSuppliers, setExpandedSuppliers] = useState({});
  const [khataModalOpen, setKhataModalOpen] = useState(false);
  const [khataPreselect, setKhataPreselect] = useState({ supplier: '', type: 'payment' });

  const [gstMonth, setGstMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [gstReport, setGstReport] = useState(null);
  const [gstLoading, setGstLoading] = useState(false);
  const [gstPrintOpen, setGstPrintOpen] = useState(false);
  const [gstDownloadingCsv, setGstDownloadingCsv] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expensePreset, setExpensePreset] = useState(null);

  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [settlementPreselect, setSettlementPreselect] = useState(null);
  const [csvSettlementOpen, setCsvSettlementOpen] = useState(false);
  const [showOrderMatchPanel, setShowOrderMatchPanel] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (TABS.some((x) => x.id === qTab)) {
      setActiveTab(qTab);
    }
  }, [searchParams]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'expenses' ? {} : { tab: tabId }, { replace: true });
  };

  const loadExpenses = useCallback(async () => {
    const params = new URLSearchParams();
    if (categoryFilter !== 'All') params.set('category', categoryFilter);
    if (platformFilter !== 'All') params.set('platform', platformFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    const { data } = await api.get(`/api/expenses?${params.toString()}`);
    setExpenses(data.expenses || []);
    if (data.summary) setExpenseSummary(data.summary);
  }, [categoryFilter, platformFilter, searchQuery]);

  const loadSettlements = useCallback(async () => {
    const [setRes, unsetRes] = await Promise.all([
      api.get('/api/settlements'),
      api.get('/api/settlements/unsettled-orders'),
    ]);
    setSettlements(setRes.data.settlements || []);
    if (setRes.data.summary) setSettlementSummary(setRes.data.summary);
    setUnsettledOrders(unsetRes.data.orders || []);
  }, []);

  const loadSuppliers = useCallback(async () => {
    const { data } = await api.get('/api/suppliers');
    setSuppliers(data.suppliers || []);
    if (data.summary) setSupplierSummary(data.summary);
  }, []);

  const loadGstReport = useCallback(
    async (monthVal = gstMonth) => {
      setGstLoading(true);
      try {
        const params = monthVal ? `?month=${encodeURIComponent(monthVal)}` : '';
        const { data } = await api.get(`/api/dashboard/gst-summary${params}`);
        setGstReport(data);
        if (data?.month && data.month !== gstMonth) {
          setGstMonth(data.month);
        }
      } catch (err) {
        showError(extractApiError(err, t('expenses.loadFailed')));
      } finally {
        setGstLoading(false);
      }
    },
    [gstMonth, showError, t]
  );

  const loadAll = useCallback(async () => {
    try {
      await Promise.all([loadExpenses(), loadSettlements(), loadSuppliers()]);
    } catch (err) {
      showError(extractApiError(err, t('expenses.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [loadExpenses, loadSettlements, loadSuppliers, showError, t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === 'gst') {
      loadGstReport(gstMonth);
    }
  }, [activeTab, gstMonth, loadGstReport]);

  const filteredSettlements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return settlements.filter((s) => {
      if (platformFilter !== 'All' && s.platform !== platformFilter) return false;
      if (!q) return true;
      const inRef = s.settlementRef?.toLowerCase().includes(q);
      const inNotes = s.notes?.toLowerCase().includes(q);
      const inOrders = (s.linkedOrders || []).some((l) =>
        l.orderNumber?.toLowerCase().includes(q)
      );
      return Boolean(inRef || inNotes || inOrders);
    });
  }, [settlements, platformFilter, searchQuery]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.supplierName?.toLowerCase().includes(q) ||
        (s.ledger || []).some(
          (entry) =>
            entry.title?.toLowerCase().includes(q) ||
            entry.reference?.toLowerCase().includes(q)
        )
    );
  }, [suppliers, searchQuery]);

  const supplierNames = useMemo(
    () => suppliers.map((s) => s.supplierName).filter(Boolean),
    [suppliers]
  );

  const deliveredUnsettledOrders = useMemo(
    () =>
      unsettledOrders.filter(
        (o) =>
          o.status === 'Delivered' &&
          (platformFilter === 'All' || o.platform === platformFilter)
      ),
    [unsettledOrders, platformFilter]
  );

  const selectedQuickStats = useMemo(() => {
    const ids = Object.keys(quickSelectedIds).filter((id) => quickSelectedIds[id]);
    const matched = deliveredUnsettledOrders.filter((o) => ids.includes(o._id));
    const sum = matched.reduce(
      (acc, o) => acc + (Number(o.financials?.expectedSettlement) || 0),
      0
    );
    return { count: matched.length, sum, orders: matched };
  }, [quickSelectedIds, deliveredUnsettledOrders]);

  const handleOpenQuickReconcile = () => {
    if (selectedQuickStats.orders.length === 0) {
      setSettlementPreselect(null);
      setSettlementModalOpen(true);
      return;
    }
    const primaryPlatform = selectedQuickStats.orders[0].platform || 'Meesho';
    const preMap = {};
    let platSum = 0;
    for (const o of selectedQuickStats.orders) {
      if (o.platform === primaryPlatform) {
        const val = Number(o.financials?.expectedSettlement) || 0;
        preMap[o._id] = String(val);
        platSum += val;
      }
    }
    setSettlementPreselect({
      platform: primaryPlatform,
      totalAmount: Math.round(platSum * 100) / 100,
      selectedMap: preMap,
    });
    setSettlementModalOpen(true);
  };

  const handleSaveExpense = async (payload, expenseId) => {
    if (expenseId) {
      await api.put(`/api/expenses/${expenseId}`, payload);
      showSuccess(t('expenses.toastExpUpdated'));
    } else {
      await api.post('/api/expenses', payload);
      showSuccess(t('expenses.toastExpAdded'));
    }
    await Promise.all([loadExpenses(), loadSuppliers()]);
  };

  const handleDeleteExpense = (exp) => {
    setConfirmState({
      title: t('common.delete'),
      message: t('expenses.confirmDeleteExpense', { title: exp.title }),
      confirmLabel: t('common.delete'),
      action: async () => {
        try {
          await api.delete(`/api/expenses/${exp._id}`);
          showSuccess(t('expenses.toastExpDeleted'));
          await Promise.all([loadExpenses(), loadSuppliers()]);
        } catch (err) {
          showError(extractApiError(err, t('expenses.deleteExpFailed')));
        }
      },
    });
  };

  const handleCreateSettlement = async (payload) => {
    const { data } = await api.post('/api/settlements', payload);
    const savedRef =
      data?.settlement?.settlementRef || payload.settlementRef || tEnum('platform', payload.platform);
    showSuccess(
      t('expenses.toastPayoutRecorded', {
        ref: savedRef,
        amount: fmtINR(payload.totalAmount),
      })
    );
    setQuickSelectedIds({});
    await loadSettlements();
  };

  const handleDeleteSettlement = (settlement) => {
    setConfirmState({
      title: t('expenses.undoPayment'),
      message: t('expenses.confirmUndoPayout', { ref: settlement.settlementRef }),
      confirmLabel: t('expenses.undoPayment'),
      action: async () => {
        try {
          await api.delete(`/api/settlements/${settlement._id}`);
          showSuccess(t('expenses.toastPayoutUndone'));
          await loadSettlements();
        } catch (err) {
          showError(extractApiError(err, t('expenses.undoSetFailed')));
        }
      },
    });
  };

  const handleSaveKhataEntry = async (payload) => {
    await api.post('/api/suppliers/transactions', payload);
    showSuccess(t('expenses.toastKhataSaved', { supplier: payload.supplierName }));
    await loadSuppliers();
  };

  const handleDeleteKhataEntry = (entry, supplierName) => {
    setConfirmState({
      title: t('common.delete'),
      message: t('expenses.confirmDeleteKhata', {
        supplier: supplierName,
        amount: fmtINR(entry.amount),
      }),
      confirmLabel: t('common.delete'),
      action: async () => {
        try {
          await api.delete(`/api/suppliers/transactions/${entry.rawId}`);
          showSuccess(t('expenses.toastKhataDeleted'));
          await loadSuppliers();
        } catch (err) {
          showError(extractApiError(err, t('common.genericError')));
        }
      },
    });
  };

  const handleDownloadGstCsv = async () => {
    setGstDownloadingCsv(true);
    try {
      const targetMonth = gstReport?.month || gstMonth;
      const response = await api.get(
        `/api/dashboard/gst-summary?month=${encodeURIComponent(targetMonth)}&format=csv`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `gst-ca-summary-${targetMonth}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showSuccess(t('expenses.gstCsvDownloaded', { month: targetMonth }));
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setGstDownloadingCsv(false);
    }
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
          {t('expenses.loading')}
        </div>
      </div>
    );
  }

  const packAndOpsSpend =
    (Number(expenseSummary.packagingSpend) || 0) + (Number(expenseSummary.adsAndOpsSpend) || 0);
  const taxTrackedTotal =
    (Number(expenseSummary.totalGstItc) || 0) + (Number(settlementSummary.totalTdsDeducted) || 0);
  const gstSummary = gstReport?.summary || {};
  const availableMonths = gstReport?.availableMonths?.length
    ? gstReport.availableMonths
    : [gstMonth];

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === 'settlements'
              ? t('expenses.titleSettlements')
              : activeTab === 'khata'
                ? t('expenses.titleKhata')
                : activeTab === 'gst'
                  ? t('expenses.titleGst')
                  : t('expenses.titleExpenses')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {activeTab === 'settlements'
              ? t('expenses.subSettlements')
              : activeTab === 'khata'
                ? t('expenses.subKhata')
                : activeTab === 'gst'
                  ? t('expenses.subGst')
                  : t('expenses.subExpenses')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'gst' && (
            <>
              <div className="w-36">
                <MuiSelectField
                  compact
                  value={gstMonth}
                  onChange={(e) => setGstMonth(e.target.value)}
                  ariaLabel={t('expenses.gstMonthLabel')}
                >
                  {availableMonths.map((m) => (
                    <MuiMenuItem key={m} value={m}>
                      {fmtMonthLabel(m)}
                    </MuiMenuItem>
                  ))}
                </MuiSelectField>
              </div>
              <button
                type="button"
                disabled={gstDownloadingCsv || gstLoading}
                onClick={handleDownloadGstCsv}
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {gstDownloadingCsv ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                )}
                {t('expenses.gstDownloadCsvBtn')}
              </button>
              <button
                type="button"
                disabled={!gstReport || gstLoading}
                onClick={() => setGstPrintOpen(true)}
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 hover:brightness-105 disabled:opacity-60"
              >
                <Printer className="h-3.5 w-3.5" />
                {t('expenses.gstPrintCaBtn')}
              </button>
            </>
          )}

          {canEditWorkspace && activeTab === 'expenses' && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpensePreset(null);
                setExpenseModalOpen(true);
              }}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-rose-600/20 hover:brightness-105 transition-all"
            >
              <Plus className="h-4 w-4" />
              {t('expenses.addExpenseBtn')}
            </button>
          )}

          {canEditWorkspace && activeTab === 'settlements' && (
            <>
              <button
                type="button"
                onClick={() => setCsvSettlementOpen(true)}
                className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-sky-800 hover:bg-sky-100/80 transition-colors"
              >
                <Upload className="h-3.5 w-3.5 text-sky-600" />
                {t('expenses.importPayoutCsvBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettlementPreselect(null);
                  setSettlementModalOpen(true);
                }}
                className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-emerald-600/20 hover:brightness-105 transition-all"
              >
                <Plus className="h-4 w-4" />
                {t('expenses.recordPayoutBtn')}
              </button>
            </>
          )}

          {canEditWorkspace && activeTab === 'khata' && (
            <button
              type="button"
              onClick={() => {
                setKhataPreselect({ supplier: '', type: 'payment' });
                setKhataModalOpen(true);
              }}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-amber-600/20 hover:brightness-105 transition-all"
            >
              <Plus className="h-4 w-4" />
              {t('expenses.khataAddEntryBtn')}
            </button>
          )}
        </div>
      </section>

      {activeTab === 'settlements' && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.totalBankReceived')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <Landmark className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(settlementSummary.totalBankReceived)}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <span>{t('expenses.verifiedViaUtr')}</span>
              <InfoTooltip text={t('tooltips.utr')} />
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {(settlementSummary.pendingReceivable || 0) > 0
                  ? t('expenses.pendingFromApps')
                  : t('expenses.payoutEntriesCount')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            {(settlementSummary.pendingReceivable || 0) > 0 ? (
              <>
                <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                  <p className="text-2xl font-bold text-amber-600 tabular-nums">
                    {fmtINR(settlementSummary.pendingReceivable)}
                  </p>
                  <span className="text-[11px] font-semibold text-amber-800 tabular-nums">
                    ·{' '}
                    {t('expenses.ordersWaiting', {
                      count: settlementSummary.unsettledDeliveredCount,
                    })}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{t('expenses.expectedBankPayout')}</p>
              </>
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {settlements.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">{t('expenses.lumpSumModeSub')}</p>
              </>
            )}
          </div>

          <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-violet-200/75 bg-gradient-to-br from-violet-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                <span>{t('expenses.tdsDeducted')}</span>
                <InfoTooltip text={t('tooltips.tds')} />
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-200/80 bg-violet-100/80 text-violet-700">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(settlementSummary.totalTdsDeducted)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('expenses.claimableInTax')}</p>
          </div>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-rose-200/75 bg-gradient-to-br from-rose-50/60 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.adsPenaltiesDeducted')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-100/80 text-rose-700">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                (settlementSummary.totalAdsOrPenalty || 0) > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {fmtINR(settlementSummary.totalAdsOrPenalty)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('expenses.adjustedInPayouts')}</p>
          </div>
        </section>
      )}

      {activeTab === 'expenses' && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-rose-200/75 bg-gradient-to-br from-rose-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.expensesPurchases')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-100/80 text-rose-700">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(expenseSummary.totalExpenses)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('expenses.garmentsAndSmallOps', {
                garments: fmtINR(expenseSummary.garmentSpend),
                ops: fmtINR(packAndOpsSpend),
              })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.bankPayoutsReceived')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <Landmark className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(settlementSummary.totalBankReceived)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {settlements.length === 1
                ? t('expenses.neftSettlement', { count: settlements.length })
                : t('expenses.neftSettlements', { count: settlements.length })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {(settlementSummary.pendingReceivable || 0) > 0
                  ? t('expenses.pendingFromApps')
                  : t('expenses.stockPurchasesKpi')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            {(settlementSummary.pendingReceivable || 0) > 0 ? (
              <>
                <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                  <p className="text-2xl font-bold text-amber-600 tabular-nums">
                    {fmtINR(settlementSummary.pendingReceivable)}
                  </p>
                  <span className="text-[11px] font-semibold text-amber-800 tabular-nums">
                    ·{' '}
                    {t('expenses.unsettledOrdersBadge', {
                      count: settlementSummary.unsettledDeliveredCount,
                    })}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{t('expenses.expectedBankPayouts')}</p>
              </>
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {fmtINR(
                    (Number(expenseSummary.garmentSpend) || 0) +
                      (Number(expenseSummary.packagingSpend) || 0)
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">{t('expenses.stockPurchasesSub')}</p>
              </>
            )}
          </div>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                <span>{t('expenses.gstItcAndTds')}</span>
                <InfoTooltip text={t('tooltips.itc')} />
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(taxTrackedTotal)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('expenses.itcAndTdsLine', {
                itc: fmtINR(expenseSummary.totalGstItc),
                tds: fmtINR(settlementSummary.totalTdsDeducted),
              })}
            </p>
          </div>
        </section>
      )}

      {activeTab === 'khata' && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.khataTotalSuppliers')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {supplierSummary.totalSuppliers}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t('expenses.khataSuppliersWithDue', { count: supplierSummary.suppliersWithDue })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.khataTotalPurchases')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(supplierSummary.totalPurchases)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('expenses.khataTotalPurchasesSub')}</p>
          </div>

          <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.khataTotalPaid')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(supplierSummary.totalPaid)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('expenses.khataTotalPaidSub')}</p>
          </div>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.khataTotalDue')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                (supplierSummary.totalDue || 0) > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {fmtINR(supplierSummary.totalDue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('expenses.khataTotalDueSub')}</p>
          </div>
        </section>
      )}

      {activeTab === 'gst' && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.gstTaxableSales')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(gstSummary.taxableSales)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('expenses.gstOrdersFooter', {
                active: gstSummary.activeOrdersCount || 0,
                ret: gstSummary.returnedOrdersCount || 0,
              })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.gstOutputTax')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-indigo-600 tabular-nums">
              {fmtINR(gstSummary.outputGst)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('expenses.gstGrossSales')}: {fmtINR(gstSummary.grossSales)}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.gstInputItc')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(gstSummary.inputGstItc)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              TDS: {fmtINR(gstSummary.tdsCredit)}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/70 via-white to-white p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-600">
                {t('expenses.gstNetPayable')}
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
                <Landmark className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                (gstSummary.netGstPayable || 0) > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {fmtINR(gstSummary.netGstPayable)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {gstReport?.gstNumber
                ? `GSTIN: ${gstReport.gstNumber}`
                : t('expenses.gstNotSet')}
            </p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200/90 bg-white p-3 space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-slate-100 p-1">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t(tab.labelKey)}
                </button>
              );
            })}
          </div>

          {activeTab !== 'gst' && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'expenses'
                      ? t('expenses.searchExpensePlaceholder')
                      : activeTab === 'khata'
                        ? t('expenses.khataSearchPlaceholder')
                        : t('expenses.searchUtrPlaceholder')
                  }
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              {activeTab === 'expenses' && (
                <div className="w-full sm:w-48">
                  <MuiSelectField
                    compact
                    surface="subtle"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    ariaLabel={t('expenses.categoryAll')}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <MuiMenuItem key={c} value={c}>
                        {c === 'All' ? t('expenses.categoryAll') : tEnum('expenseCategory', c)}
                      </MuiMenuItem>
                    ))}
                  </MuiSelectField>
                </div>
              )}
            </div>
          )}
        </div>

        {(activeTab === 'expenses' || activeTab === 'settlements') && (
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap gap-1.5">
              {PLATFORM_PILLS.map((plat) => {
                const active = platformFilter === plat;
                return (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatformFilter(plat)}
                    className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${getPlatformButtonTone(plat, active)}`}
                  >
                    <MarketplaceLogo platform={plat} size="xs" />
                    <span>{tEnum('platform', plat)}</span>
                  </button>
                );
              })}
            </div>

            {canEditWorkspace && activeTab === 'expenses' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">
                  {t('expenses.quickSpendLabel')}
                </span>
                {QUICK_KHARCHA_CHIPS.map((chip) => (
                  <button
                    key={chip.labelKey}
                    type="button"
                    onClick={() => {
                      setEditingExpense(null);
                      setExpensePreset({
                        title: t(chip.titleKey),
                        category: chip.category,
                        platform: chip.platform,
                        paymentMode: chip.paymentMode,
                      });
                      setExpenseModalOpen(true);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:bg-white hover:text-emerald-700 transition-colors"
                  >
                    + {t(chip.labelKey)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {activeTab === 'expenses' && (
        <section>
          {expenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600">
                <Receipt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {t('expenses.emptyExpTitle')}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                {t('expenses.emptyExpSub')}
              </p>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpensePreset(null);
                    setExpenseModalOpen(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" /> {t('expenses.addFirstExpBtn')}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">{t('expenses.colDateInvoice')}</th>
                        <th className="px-4 py-3.5">{t('expenses.colExpTitle')}</th>
                        <th className="px-4 py-3.5">{t('expenses.colCategory')}</th>
                        <th className="px-4 py-3.5">{t('expenses.colPlatform')}</th>
                        <th className="px-4 py-3.5">{t('expenses.colMode')}</th>
                        <th className="px-4 py-3.5 text-right">
                          <span className="inline-flex items-center justify-end gap-1">
                            <span>{t('expenses.colGstItc')}</span>
                            <InfoTooltip text={t('tooltips.itc')} />
                          </span>
                        </th>
                        <th className="px-4 py-3.5 text-right">{t('expenses.colAmount')}</th>
                        <th className="px-5 py-3.5 text-right">{t('expenses.colActions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {expenses.map((exp) => (
                        <tr key={exp._id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-5 py-3.5 align-top whitespace-nowrap">
                            <p className="font-semibold text-slate-900">
                              {fmtDate(exp.expenseDate)}
                            </p>
                            <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                              {exp.invoiceNumber ? `#${exp.invoiceNumber}` : '—'}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold text-slate-900">{exp.title}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {exp.vendorName || '—'}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <span className="inline-flex items-center rounded-md border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {tEnum('expenseCategory', exp.category)}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <PlatformBadge platform={exp.platform} />
                          </td>

                          <td className="px-4 py-3.5 align-top font-medium text-slate-600 whitespace-nowrap">
                            {tEnum('paymentMode', exp.paymentMode)}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right font-medium text-slate-600 whitespace-nowrap">
                            {fmtINR(exp.gstInputCredit || 0)}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right text-sm font-bold text-slate-900 whitespace-nowrap">
                            {fmtINR(exp.amount)}
                          </td>

                          <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                            {canEditWorkspace ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense(exp);
                                    setExpensePreset(null);
                                    setExpenseModalOpen(true);
                                  }}
                                  title={t('common.edit')}
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExpense(exp)}
                                  title={t('common.delete')}
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] font-medium text-slate-400">
                                {t('workspace.readOnlyShort')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3 md:hidden">
                {expenses.map((exp) => (
                  <div
                    key={exp._id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900">{exp.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {fmtDate(exp.expenseDate)}
                          {exp.invoiceNumber ? ` • #${exp.invoiceNumber}` : ''}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                        {fmtINR(exp.amount)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-md border border-slate-200/90 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                        {tEnum('expenseCategory', exp.category)}
                      </span>
                      <PlatformBadge platform={exp.platform} />
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        {tEnum('paymentMode', exp.paymentMode)}
                      </span>
                    </div>

                    {canEditWorkspace && (
                      <div className="flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(exp);
                            setExpensePreset(null);
                            setExpenseModalOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                        >
                          {t('common.edit')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === 'settlements' && (
        <section className="space-y-5">
          <div>
            {filteredSettlements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Landmark className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {t('expenses.emptySetTitle')}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  {t('expenses.emptySetSub')}
                </p>
                {canEditWorkspace && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettlementPreselect(null);
                      setSettlementModalOpen(true);
                    }}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" /> {t('expenses.recordFirstPayoutBtn')}
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h3 className="text-[15px] font-bold text-slate-900">
                    {t('expenses.recentPayoutsTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('expenses.recentPayoutsSub')}</p>
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">
                          <span className="inline-flex items-center gap-1">
                            <span>{t('expenses.colDateUtr')}</span>
                            <InfoTooltip text={t('tooltips.utr')} />
                          </span>
                        </th>
                        <th className="px-4 py-3">{t('expenses.colPlatform')}</th>
                        <th className="px-4 py-3">{t('expenses.colPayoutType')}</th>
                        <th className="px-4 py-3 text-right">
                          <span className="inline-flex items-center justify-end gap-1">
                            <span>{t('expenses.colTdsDed')}</span>
                            <InfoTooltip text={t('tooltips.tds')} />
                          </span>
                        </th>
                        <th className="px-4 py-3 text-right">{t('expenses.colBankCredited')}</th>
                        <th className="px-5 py-3 text-right">{t('expenses.colAction')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {filteredSettlements.map((s) => {
                        const dedTotal =
                          (Number(s.tdsDeducted) || 0) + (Number(s.adsOrPenaltyDeduction) || 0);
                        const linkedCount = s.linkedOrders?.length || 0;
                        return (
                          <tr key={s._id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {fmtDate(s.settlementDate)}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                                {s.settlementRef ? `UTR: ${s.settlementRef}` : '—'}
                              </p>
                              {s.notes && (
                                <p className="text-[11px] text-slate-500 mt-0.5">{s.notes}</p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <PlatformBadge platform={s.platform} />
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {linkedCount > 0 ? (
                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  {linkedCount}{' '}
                                  {linkedCount === 1 ? t('common.order') : t('common.orders')}
                                </span>
                              ) : (
                                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                  {t('expenses.lumpSumBadge')}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-right text-slate-600 whitespace-nowrap">
                              {dedTotal > 0 ? `−${fmtINR(dedTotal)}` : '₹0'}
                            </td>

                            <td className="px-4 py-3.5 text-right font-bold text-emerald-600 whitespace-nowrap">
                              {fmtINR(s.totalAmount)}
                            </td>

                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              {canEditWorkspace ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSettlement(s)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors"
                                >
                                  {t('expenses.undoPayment')}
                                </button>
                              ) : (
                                <span className="text-[11px] font-medium text-slate-400">
                                  {t('workspace.readOnlyShort')}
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
                  {filteredSettlements.map((s) => {
                    const dedTotal =
                      (Number(s.tdsDeducted) || 0) + (Number(s.adsOrPenaltyDeduction) || 0);
                    const linkedCount = s.linkedOrders?.length || 0;
                    return (
                      <div key={s._id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{fmtDate(s.settlementDate)}</p>
                            <p className="font-mono text-[11px] text-slate-400">
                              {s.settlementRef ? `UTR: ${s.settlementRef}` : '—'}
                            </p>
                            {s.notes && (
                              <p className="text-[11px] text-slate-500 mt-0.5">{s.notes}</p>
                            )}
                          </div>
                          <PlatformBadge platform={s.platform} />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          {linkedCount > 0 ? (
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              {linkedCount}{' '}
                              {linkedCount === 1 ? t('common.order') : t('common.orders')}
                            </span>
                          ) : (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              {t('expenses.lumpSumBadge')}
                            </span>
                          )}
                          <div className="text-right">
                            <p className="text-sm font-bold text-emerald-600">
                              {fmtINR(s.totalAmount)}
                            </p>
                            {dedTotal > 0 && (
                              <p className="text-[11px] text-slate-500">
                                {t('expenses.colTdsDed')}: −{fmtINR(dedTotal)}
                              </p>
                            )}
                          </div>
                        </div>

                        {canEditWorkspace && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSettlement(s)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors"
                          >
                            {t('expenses.undoPayment')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {canEditWorkspace && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <button
                type="button"
                onClick={() => setShowOrderMatchPanel((prev) => !prev)}
                className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('expenses.optionalOrderLinkTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('expenses.optionalOrderLinkSub', { count: deliveredUnsettledOrders.length })}
                  </p>
                </div>
                {showOrderMatchPanel ? (
                  <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                )}
              </button>

              {showOrderMatchPanel && (
                <div className="border-t border-slate-100 p-5 space-y-4">
                  {deliveredUnsettledOrders.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 text-center">
                      {t('expenses.allMatched')}
                    </p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
                      {deliveredUnsettledOrders.map((ord) => {
                        const checked = Boolean(quickSelectedIds[ord._id]);
                        return (
                          <label
                            key={ord._id}
                            className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                              checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setQuickSelectedIds((prev) => ({
                                    ...prev,
                                    [ord._id]: !prev[ord._id],
                                  }))
                                }
                                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span className="font-mono font-semibold text-slate-800 truncate">
                                {ord.orderNumber}
                              </span>
                              <PlatformBadge platform={ord.platform} />
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums shrink-0">
                              {fmtINR(ord.financials?.expectedSettlement || 0)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {selectedQuickStats.count > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 tabular-nums">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {t('expenses.selectedSum', { amount: fmtINR(selectedQuickStats.sum) })}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {selectedQuickStats.count === 1
                            ? t('expenses.orderSelected', { count: selectedQuickStats.count })
                            : t('expenses.ordersSelected', { count: selectedQuickStats.count })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenQuickReconcile}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                      >
                        {t('expenses.matchSelectedBtn')}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === 'khata' && (
        <section className="space-y-4">
          {filteredSuppliers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600">
                <Wallet className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {t('expenses.khataEmptyTitle')}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                {t('expenses.khataEmptySub')}
              </p>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={() => {
                    setKhataPreselect({ supplier: '', type: 'opening_due' });
                    setKhataModalOpen(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  <Plus className="h-4 w-4" /> {t('expenses.khataAddFirstBtn')}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSuppliers.map((sup) => {
                const isOpen = Boolean(expandedSuppliers[sup.supplierKey]);
                const hasDue = sup.balanceDue > 0.01;
                const isAdvance = sup.balanceDue < -0.01;

                return (
                  <div
                    key={sup.supplierKey}
                    className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white"
                  >
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSuppliers((prev) => ({
                            ...prev,
                            [sup.supplierKey]: !prev[sup.supplierKey],
                          }))
                        }
                        className="flex flex-1 items-center gap-3 text-left min-w-0"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-sm font-extrabold text-amber-700">
                          {sup.supplierName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {sup.supplierName}
                            </p>
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">
                              {sup.billCount} {t('expenses.khataBillsShort')} · {sup.paymentCount}{' '}
                              {t('expenses.khataPaymentsShort')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {t('expenses.khataPurchasedLabel')}: {fmtINR(sup.totalPurchases)} •{' '}
                            {t('expenses.khataPaidLabel')}: {fmtINR(sup.totalPaid)}
                            {sup.lastActivityDate
                              ? ` • ${fmtDate(sup.lastActivityDate)}`
                              : ''}
                          </p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      <div className="flex items-center justify-between gap-3 sm:justify-end border-t border-slate-100 pt-2.5 sm:border-t-0 sm:pt-0">
                        <div className="text-left sm:text-right tabular-nums">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            {isAdvance
                              ? t('expenses.khataAdvanceBadge')
                              : hasDue
                                ? t('expenses.khataDueBadge')
                                : t('expenses.khataSettledBadge')}
                          </p>
                          <p
                            className={`text-base font-extrabold ${
                              hasDue
                                ? 'text-amber-600'
                                : isAdvance
                                  ? 'text-sky-600'
                                  : 'text-emerald-600'
                            }`}
                          >
                            {fmtINR(Math.abs(sup.balanceDue))}
                          </p>
                        </div>

                        {canEditWorkspace && (
                          <button
                            type="button"
                            onClick={() => {
                              setKhataPreselect({ supplier: sup.supplierName, type: 'payment' });
                              setKhataModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t('expenses.khataRecordPayBtn')}
                          </button>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3">
                        {(sup.ledger || []).length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            {t('expenses.khataNoEntriesYet')}
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200/70 text-xs tabular-nums">
                            {sup.ledger.map((entry) => {
                              const isPayment = entry.entryType === 'payment';
                              return (
                                <div
                                  key={entry.id}
                                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span
                                        className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                          isPayment
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                            : 'border-rose-200 bg-rose-50 text-rose-700'
                                        }`}
                                      >
                                        {isPayment
                                          ? t('expenses.khataTypePayment')
                                          : entry.entryType === 'opening_due'
                                            ? t('expenses.khataTypeOpeningDue')
                                            : t('expenses.khataTypeBill')}
                                      </span>
                                      <span className="font-semibold text-slate-800">
                                        {entry.title}
                                      </span>
                                      {entry.reference && (
                                        <span className="font-mono text-[11px] text-slate-500">
                                          #{entry.reference}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                      {fmtDate(entry.date)} · {tEnum('paymentMode', entry.paymentMode)}
                                      {entry.notes ? ` · ${entry.notes}` : ''}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    <span
                                      className={`text-sm font-bold ${
                                        isPayment ? 'text-emerald-600' : 'text-rose-600'
                                      }`}
                                    >
                                      {isPayment ? `−${fmtINR(entry.amount)}` : `+${fmtINR(entry.amount)}`}
                                    </span>
                                    {canEditWorkspace && entry.deletable && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteKhataEntry(entry, sup.supplierName)}
                                        title={t('common.delete')}
                                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'gst' && (
        <section className="space-y-4">
          {gstLoading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-[15px] font-bold text-slate-900">
                      {t('expenses.gstHsnTableTitle')}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {t('expenses.gstHsnTableSub', { month: fmtMonthLabel(gstReport?.month || gstMonth) })}
                    </p>
                  </div>
                  <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                    {t('expenses.gstCaBadge')}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs tabular-nums">
                    <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">HSN</th>
                        <th className="px-4 py-3 text-right">GST %</th>
                        <th className="px-4 py-3 text-right">Units</th>
                        <th className="px-4 py-3 text-right">{t('expenses.gstGrossSales')}</th>
                        <th className="px-4 py-3 text-right">{t('expenses.gstTaxableSales')}</th>
                        <th className="px-4 py-3 text-right">CGST</th>
                        <th className="px-4 py-3 text-right">SGST</th>
                        <th className="px-5 py-3 text-right">{t('expenses.gstOutputTax')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(gstReport?.hsnBreakdown || []).length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                            {t('expenses.gstNoHsnRows')}
                          </td>
                        </tr>
                      ) : (
                        (gstReport?.hsnBreakdown || []).map((row) => (
                          <tr key={`${row.hsnCode}-${row.gstPct}`} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-mono font-bold text-slate-900">
                              {row.hsnCode}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-600">{row.gstPct}%</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-800">
                              {row.units}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-700">
                              {fmtINR(row.grossValue)}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-700">
                              {fmtINR(row.taxableValue)}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-600">
                              {fmtINR(row.cgst)}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-600">
                              {fmtINR(row.sgst)}
                            </td>
                            <td className="px-5 py-3 text-right font-bold text-indigo-600">
                              {fmtINR(row.outputGst)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {(gstReport?.platformSummary || []).length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <h3 className="text-[15px] font-bold text-slate-900">
                      {t('expenses.gstPlatformTableTitle')}
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-xs tabular-nums">
                      <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">{t('expenses.colPlatform')}</th>
                          <th className="px-4 py-3 text-right">{t('common.orders')}</th>
                          <th className="px-4 py-3 text-right">{t('expenses.gstGrossSales')}</th>
                          <th className="px-4 py-3 text-right">{t('expenses.gstBankSettled')}</th>
                          <th className="px-5 py-3 text-right">TDS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {gstReport.platformSummary.map((row) => (
                          <tr key={row.platform} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <PlatformBadge platform={row.platform} />
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-800">
                              {row.ordersCount}
                            </td>
                            <td className="px-4 py-3 text-right text-slate-700">
                              {fmtINR(row.grossSales)}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-emerald-600">
                              {fmtINR(row.bankSettled)}
                            </td>
                            <td className="px-5 py-3 text-right text-slate-600">
                              {fmtINR(row.tdsDeducted)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <ExpenseModal
        isOpen={expenseModalOpen}
        initialExpense={editingExpense}
        initialPreset={expensePreset}
        onClose={() => setExpenseModalOpen(false)}
        onSave={handleSaveExpense}
      />

      <SettlementModal
        isOpen={settlementModalOpen}
        initialPreselect={settlementPreselect}
        onClose={() => setSettlementModalOpen(false)}
        onSave={handleCreateSettlement}
      />

      {csvSettlementOpen && (
        <CsvSettlementImportModal
          onClose={() => setCsvSettlementOpen(false)}
          onImported={() => loadSettlements()}
        />
      )}

      <SupplierTransactionModal
        isOpen={khataModalOpen}
        initialSupplier={khataPreselect.supplier}
        initialType={khataPreselect.type}
        existingSuppliers={supplierNames}
        onClose={() => setKhataModalOpen(false)}
        onSave={handleSaveKhataEntry}
      />

      {gstPrintOpen && gstReport && (
        <GstPrintModal report={gstReport} onClose={() => setGstPrintOpen(false)} />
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
