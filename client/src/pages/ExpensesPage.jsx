import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Edit3,
  Landmark,
  Loader2,
  Percent,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useToast } from '../hooks/useToast';
import PlatformBadge from '../components/ui/PlatformBadge';
import ExpenseModal from '../components/finance/ExpenseModal';
import SettlementModal from '../components/finance/SettlementModal';

const TABS = [
  { id: 'expenses', label: 'Expenses & Purchase Bills' },
  { id: 'settlements', label: 'Bank Settlements & Reconciliation' },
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

const CATEGORY_BADGE_MAP = {
  'Garment Purchase': 'border-indigo-200 bg-indigo-50 text-indigo-700',
  'Packaging Purchase': 'border-purple-200 bg-purple-50 text-purple-700',
  'Marketplace Ads': 'border-amber-200 bg-amber-50 text-amber-700',
  'Shipping & Transport': 'border-sky-200 bg-sky-50 text-sky-700',
  'Office & Utilities': 'border-teal-200 bg-teal-50 text-teal-700',
  'Software & Tools': 'border-cyan-200 bg-cyan-50 text-cyan-700',
  'GST / Tax Payment': 'border-rose-200 bg-rose-50 text-rose-700',
  Other: 'border-slate-200 bg-slate-100 text-slate-700',
};

const QUICK_KHARCHA_CHIPS = [
  {
    label: 'Stationery Labels',
    title: 'Stationery Shipping Label Printouts',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'Cash',
  },
  {
    label: 'Tape / Stickers',
    title: 'BOPP Packing Tape & Stickers',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'UPI',
  },
  {
    label: 'Tempo / Auto',
    title: 'Local Tempo Transport (Lot Pickup)',
    category: 'Shipping & Transport',
    platform: 'All',
    paymentMode: 'Cash',
  },
  {
    label: 'Helper / Tea',
    title: 'Packing Helper & Daily Tea Kharcha',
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

export default function ExpensesPage() {
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'settlements' ? 'settlements' : 'expenses';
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

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expensePreset, setExpensePreset] = useState(null);

  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [settlementPreselect, setSettlementPreselect] = useState(null);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab === 'settlements' || qTab === 'expenses') {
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

  const loadAll = useCallback(async () => {
    try {
      await Promise.all([loadExpenses(), loadSettlements()]);
    } catch (err) {
      showError(extractApiError(err, 'Failed to load expenses and settlements.'));
    } finally {
      setLoading(false);
    }
  }, [loadExpenses, loadSettlements, showError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
      showSuccess('Expense bill updated.');
    } else {
      await api.post('/api/expenses', payload);
      showSuccess('Expense logged.');
    }
    await loadExpenses();
  };

  const handleDeleteExpense = async (exp) => {
    if (!window.confirm(`Delete "${exp.title}"?`)) return;
    try {
      await api.delete(`/api/expenses/${exp._id}`);
      showSuccess('Expense deleted.');
      await loadExpenses();
    } catch (err) {
      showError(extractApiError(err, 'Failed to delete expense.'));
    }
  };

  const handleCreateSettlement = async (payload) => {
    await api.post('/api/settlements', payload);
    showSuccess(`Recorded payout ${payload.settlementRef} (${fmtINR(payload.totalAmount)}).`);
    setQuickSelectedIds({});
    await loadSettlements();
  };

  const handleDeleteSettlement = async (settlement) => {
    if (
      !window.confirm(
        `Revert & delete payout "${settlement.settlementRef}"? Linked orders will return to Unsettled status.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/api/settlements/${settlement._id}`);
      showSuccess('Settlement deleted and linked orders reverted to Unsettled.');
      await loadSettlements();
    } catch (err) {
      showError(extractApiError(err, 'Failed to revert settlement.'));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Loading Expenses &amp; Bank Settlements...
        </div>
      </div>
    );
  }

  const packAndOpsSpend =
    (Number(expenseSummary.packagingSpend) || 0) + (Number(expenseSummary.adsAndOpsSpend) || 0);
  const taxTrackedTotal =
    (Number(expenseSummary.totalGstItc) || 0) + (Number(settlementSummary.totalTdsDeducted) || 0);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === 'settlements' ? 'Bank Settlements' : 'Expenses & Settlements'}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {activeTab === 'settlements'
              ? 'Reconcile Meesho, Flipkart, and Amazon NEFT bank payouts with unsettled delivered orders'
              : 'Track supplier bills, ad spend, tiny daily kharcha, GST input credit, and bank payouts'}
          </p>
        </div>

        {activeTab === 'expenses' ? (
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setExpensePreset(null);
              setExpenseModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Expense / Bill
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSettlementPreselect(null);
              setSettlementModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Record Bank Payout
          </button>
        )}
      </section>

      {/* Top 4 KPI Cards (Contextual per tab like Screenshots 8 & 9) */}
      {activeTab === 'settlements' ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Total Bank Received</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Landmark className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(settlementSummary.totalBankReceived)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Verified via UTR</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Pending Receivable</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <p className="text-2xl font-bold text-amber-600 tabular-nums">
                {fmtINR(settlementSummary.pendingReceivable)}
              </p>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 tabular-nums">
                {settlementSummary.unsettledDeliveredCount} orders waiting
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Expected bank payout</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">TDS / TCS Deducted</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-indigo-600 tabular-nums">
              {fmtINR(settlementSummary.totalTdsDeducted)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Claimable in tax</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Ads / Penalties Deducted</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
              {fmtINR(settlementSummary.totalAdsOrPenalty)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Adjusted in payouts</p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Expenses &amp; Purchases</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(expenseSummary.totalExpenses)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Garments {fmtINR(expenseSummary.garmentSpend)} • Small Ops/Pack{' '}
              <strong className="text-slate-700">{fmtINR(packAndOpsSpend)}</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Bank Payouts Received</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Landmark className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              {fmtINR(settlementSummary.totalBankReceived)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {settlements.length} NEFT {settlements.length === 1 ? 'settlement' : 'settlements'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Pending Receivable</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <p className="text-2xl font-bold text-amber-600 tabular-nums">
                {fmtINR(settlementSummary.pendingReceivable)}
              </p>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 tabular-nums">
                {settlementSummary.unsettledDeliveredCount} unsettled orders
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Expected bank payouts</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">GST ITC &amp; TDS</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Percent className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-indigo-600 tabular-nums">
              {fmtINR(taxTrackedTotal)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              ITC {fmtINR(expenseSummary.totalGstItc)} • TDS{' '}
              {fmtINR(settlementSummary.totalTdsDeducted)}
            </p>
          </div>
        </section>
      )}

      {/* Compact 2-Tier Toolbar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-3 space-y-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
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
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'expenses'
                    ? 'Search bill, vendor, or invoice...'
                    : 'Search UTR / payout ref...'
                }
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            {activeTab === 'expenses' && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="block w-full sm:w-44 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'Category: All' : c}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Row 2: Platform Pills + Quick Daily Kharcha Chips */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between border-t border-slate-100 pt-2.5">
          <div className="flex flex-wrap gap-1.5">
            {PLATFORM_PILLS.map((plat) => {
              const active = platformFilter === plat;
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {plat === 'Offline/Other' ? 'Offline' : plat}
                </button>
              );
            })}
          </div>

          {activeTab === 'expenses' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
                <Sparkles className="h-3 w-3 text-emerald-600" /> Quick Kharcha:
              </span>
              {QUICK_KHARCHA_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpensePreset(chip);
                    setExpenseModalOpen(true);
                  }}
                  className="rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                >
                  + {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* TAB 1: EXPENSES & PURCHASE BILLS */}
      {activeTab === 'expenses' && (
        <section>
          {expenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Receipt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                No expenses or purchase bills logged
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                Log Surat garment lots, polybags, tape rolls, stationery label printouts, tempo
                transport, or ads in seconds.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setExpensePreset(null);
                  setExpenseModalOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> Add First Expense / Bill
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs">
                    <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-5 py-3.5">Date &amp; Invoice</th>
                        <th className="px-4 py-3.5">Expense / Bill Title</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Platform</th>
                        <th className="px-4 py-3.5">Mode</th>
                        <th className="px-4 py-3.5 text-right">GST ITC</th>
                        <th className="px-4 py-3.5 text-right">Amount</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {expenses.map((exp) => {
                        const catCls =
                          CATEGORY_BADGE_MAP[exp.category] || CATEGORY_BADGE_MAP.Other;
                        return (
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
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catCls}`}
                              >
                                {exp.category}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <PlatformBadge platform={exp.platform} />
                            </td>

                            <td className="px-4 py-3.5 align-top font-medium text-slate-600 whitespace-nowrap">
                              {exp.paymentMode}
                            </td>

                            <td className="px-4 py-3.5 align-top text-right font-medium text-slate-600 whitespace-nowrap">
                              {fmtINR(exp.gstInputCredit || 0)}
                            </td>

                            <td className="px-4 py-3.5 align-top text-right text-sm font-bold text-slate-900 whitespace-nowrap">
                              {fmtINR(exp.amount)}
                            </td>

                            <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense(exp);
                                    setExpensePreset(null);
                                    setExpenseModalOpen(true);
                                  }}
                                  title="Edit Expense"
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExpense(exp)}
                                  title="Delete Expense"
                                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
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

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {expenses.map((exp) => {
                  const catCls = CATEGORY_BADGE_MAP[exp.category] || CATEGORY_BADGE_MAP.Other;
                  return (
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
                        <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${catCls}`}>
                          {exp.category}
                        </span>
                        <PlatformBadge platform={exp.platform} />
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                          {exp.paymentMode}
                        </span>
                      </div>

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
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700"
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
        </section>
      )}

      {/* TAB 2: BANK SETTLEMENTS & RECONCILIATION (Screenshot 9 2-Column Layout) */}
      {activeTab === 'settlements' && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 8 Cols: Recent Bank Payouts */}
          <div className="lg:col-span-8">
            {filteredSettlements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <Landmark className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  No bank payouts recorded yet
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  Match marketplace NEFT/UTR payouts to orders when Meesho, Flipkart, or Amazon
                  deposits a settlement into your bank account.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSettlementPreselect(null);
                    setSettlementModalOpen(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" /> Record First Bank Payout
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h3 className="text-[15px] font-bold text-slate-900">Recent Bank Payouts</h3>
                  <p className="text-xs text-slate-500">
                    Reconciled NEFT settlements from marketplaces
                  </p>
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-xs">
                    <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Date &amp; UTR Ref</th>
                        <th className="px-4 py-3">Platform</th>
                        <th className="px-4 py-3">Orders</th>
                        <th className="px-4 py-3 text-right">TDS &amp; Ded.</th>
                        <th className="px-4 py-3 text-right">Bank Credited</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {filteredSettlements.map((s) => {
                        const dedTotal =
                          (Number(s.tdsDeducted) || 0) + (Number(s.adsOrPenaltyDeduction) || 0);
                        return (
                          <tr key={s._id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {fmtDate(s.settlementDate)}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                                UTR: {s.settlementRef}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <PlatformBadge platform={s.platform} />
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                {s.linkedOrders?.length || 0}{' '}
                                {(s.linkedOrders?.length || 0) === 1 ? 'order' : 'orders'}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 text-right text-slate-600 whitespace-nowrap">
                              −{fmtINR(dedTotal)}
                            </td>

                            <td className="px-4 py-3.5 text-right font-bold text-emerald-600 whitespace-nowrap">
                              {fmtINR(s.totalAmount)}
                            </td>

                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleDeleteSettlement(s)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors"
                              >
                                Revert
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Bank Payouts Cards */}
                <div className="divide-y divide-slate-100 md:hidden tabular-nums">
                  {filteredSettlements.map((s) => {
                    const dedTotal =
                      (Number(s.tdsDeducted) || 0) + (Number(s.adsOrPenaltyDeduction) || 0);
                    return (
                      <div key={s._id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{fmtDate(s.settlementDate)}</p>
                            <p className="font-mono text-[11px] text-slate-400">
                              UTR: {s.settlementRef}
                            </p>
                          </div>
                          <PlatformBadge platform={s.platform} />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {s.linkedOrders?.length || 0}{' '}
                            {(s.linkedOrders?.length || 0) === 1 ? 'order' : 'orders'}
                          </span>
                          <div className="text-right">
                            <p className="text-sm font-bold text-emerald-600">
                              {fmtINR(s.totalAmount)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              TDS &amp; Ded: −{fmtINR(dedTotal)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteSettlement(s)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors"
                        >
                          Revert Payout
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Unsettled Delivered Orders Quick Reconciliation */}
          <div className="lg:col-span-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 border-t-2 border-t-amber-400 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  Unsettled Delivered Orders
                </h3>
                <p className="text-xs text-slate-500">Ready for reconciliation</p>
              </div>

              {deliveredUnsettledOrders.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 text-center">
                  All delivered orders are reconciled!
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
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums shrink-0">
                          {fmtINR(ord.financials?.expectedSettlement || 0)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-3 tabular-nums">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Selected Sum: {fmtINR(selectedQuickStats.sum)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selectedQuickStats.count}{' '}
                    {selectedQuickStats.count === 1 ? 'order' : 'orders'} selected
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenQuickReconcile}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  Reconcile Selected
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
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
    </div>
  );
}
