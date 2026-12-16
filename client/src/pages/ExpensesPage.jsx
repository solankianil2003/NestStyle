import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Edit3,
  Landmark,
  Loader2,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Search,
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
  'Garment Purchase': 'border-indigo-500/30 bg-indigo-500/15 text-indigo-300',
  'Packaging Purchase': 'border-purple-500/30 bg-purple-500/15 text-purple-300',
  'Marketplace Ads': 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  'Shipping & Transport': 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  'Office & Utilities': 'border-teal-500/30 bg-teal-500/15 text-teal-300',
  'Software & Tools': 'border-cyan-500/30 bg-cyan-500/15 text-cyan-300',
  'GST / Tax Payment': 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  Other: 'border-white/[0.1] bg-white/[0.05] text-slate-300',
};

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

  const [activeTab, setActiveTab] = useState('expenses');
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

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [settlementModalOpen, setSettlementModalOpen] = useState(false);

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
    const { data } = await api.get('/api/settlements');
    setSettlements(data.settlements || []);
    if (data.summary) setSettlementSummary(data.summary);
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

  const handleSaveExpense = async (payload, expenseId) => {
    if (expenseId) {
      await api.put(`/api/expenses/${expenseId}`, payload);
      showSuccess('Expense bill updated.');
    } else {
      await api.post('/api/expenses', payload);
      showSuccess('Expense bill added.');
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
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#111522]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          Loading Expenses &amp; Settlements...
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
      {/* 1. TOP 4 KPI CARDS WITH TINTED ICON BADGES */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Expenses & Purchases */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Expenses &amp; Purchases
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-white tabular-nums">
                {fmtINR(expenseSummary.totalExpenses)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/15 text-rose-400">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            Garments: {fmtINR(expenseSummary.garmentSpend)} • Pack &amp; Ads:{' '}
            {fmtINR(packAndOpsSpend)}
          </p>
        </div>

        {/* Card 2: Bank Payouts Received */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bank Payouts Received
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#10B981] tabular-nums">
                {fmtINR(settlementSummary.totalBankReceived)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/15 text-emerald-400">
              <Landmark className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            {settlements.length} {settlements.length === 1 ? 'payout' : 'payouts'} •
            Ads/Penalties: {fmtINR(settlementSummary.totalAdsOrPenalty)}
          </p>
        </div>

        {/* Card 3: Pending Receivable */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pending Receivable
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#F59E0B] tabular-nums">
                {fmtINR(settlementSummary.pendingReceivable)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/15 text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex flex-col items-start gap-1">
            <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
              {settlementSummary.unsettledDeliveredCount} unsettled delivered orders
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              Expected marketplace payout
            </span>
          </div>
        </div>

        {/* Card 4: GST ITC & TDS Tracked */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                GST ITC &amp; TDS Tracked
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-sky-400 tabular-nums">
                {fmtINR(taxTrackedTotal)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/15 text-indigo-400">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            ITC: {fmtINR(expenseSummary.totalGstItc)} • TDS:{' '}
            {fmtINR(settlementSummary.totalTdsDeducted)}
          </p>
        </div>
      </section>

      {/* 2. COMPACT 2-TIER TOOLBAR */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111522] p-3 space-y-3 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        {/* Row 1: Segmented Tabs + Search + Category Dropdown + Primary CTA */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap gap-1 self-start rounded-xl border border-white/[0.06] bg-[#0A0D14] p-1">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold transition-all ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'expenses'
                    ? 'Search bill title, vendor, or invoice no...'
                    : 'Search UTR, order ID, or notes...'
                }
                className="block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {activeTab === 'expenses' && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="block w-full sm:w-44 rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-xs sm:text-sm text-white focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Categories' : c}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'expenses' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:bg-indigo-500 transition-colors shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add Expense / Bill
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSettlementModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:bg-indigo-500 transition-colors shrink-0"
              >
                <Plus className="h-4 w-4" />
                Record Bank Payout
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Platform Pills */}
        <div className="flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
          {PLATFORM_PILLS.map((plat) => {
            const active = platformFilter === plat;
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-all ${
                  active
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                    : 'border-white/[0.08] bg-[#0D101B] text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {plat}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. TAB 1: EXPENSES & PURCHASE BILLS */}
      {activeTab === 'expenses' && (
        <section>
          {expenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.3)]">
                <Receipt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                No expenses or purchase bills logged
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Log Surat garment lots, packaging bundles, Meesho/Flipkart ads, and GST bills to
                track ITC and cash outflow.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" /> Add First Expense / Bill
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
                  <h3 className="text-sm font-bold text-white">Expenses &amp; Purchase Bills</h3>
                  <span className="rounded-full border border-white/[0.08] bg-[#161B2E] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                    {expenses.length} {expenses.length === 1 ? 'record' : 'records'}
                  </span>
                </div>
                <div className="overflow-x-auto bg-[#0D101B]">
                  <table className="min-w-full divide-y divide-white/[0.06] text-sm">
                    <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Date &amp; Invoice</th>
                        <th className="px-4 py-3.5">Expense / Bill Title</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Platform</th>
                        <th className="px-4 py-3.5">Payment</th>
                        <th className="px-4 py-3.5 text-right">GST ITC</th>
                        <th className="px-4 py-3.5 text-right">Amount</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] tabular-nums">
                      {expenses.map((exp) => {
                        const catCls =
                          CATEGORY_BADGE_MAP[exp.category] || CATEGORY_BADGE_MAP.Other;
                        return (
                          <tr key={exp._id} className="hover:bg-white/[0.025] transition-colors">
                            <td className="px-5 py-4 align-top whitespace-nowrap">
                              <p className="text-xs font-semibold text-white">
                                {fmtDate(exp.expenseDate)}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                                {exp.invoiceNumber ? `#${exp.invoiceNumber}` : '—'}
                              </p>
                            </td>

                            <td className="px-4 py-4 align-top">
                              <p className="text-xs sm:text-sm font-semibold text-white">
                                {exp.title}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {exp.vendorName || '—'}
                              </p>
                            </td>

                            <td className="px-4 py-4 align-top whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catCls}`}
                              >
                                {exp.category}
                              </span>
                            </td>

                            <td className="px-4 py-4 align-top whitespace-nowrap">
                              <PlatformBadge platform={exp.platform} />
                            </td>

                            <td className="px-4 py-4 align-top text-xs font-medium text-slate-300 whitespace-nowrap">
                              {exp.paymentMode}
                            </td>

                            <td className="px-4 py-4 align-top text-right text-xs font-medium text-slate-300 whitespace-nowrap">
                              {fmtINR(exp.gstInputCredit || 0)}
                            </td>

                            <td className="px-4 py-4 align-top text-right text-sm font-bold text-white whitespace-nowrap">
                              {fmtINR(exp.amount)}
                            </td>

                            <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense(exp);
                                    setExpenseModalOpen(true);
                                  }}
                                  title="Edit Expense"
                                  className="rounded-lg border border-white/[0.08] bg-[#161B2E] p-1.5 text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExpense(exp)}
                                  title="Delete Expense"
                                  className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 transition-colors"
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
                {expenses.map((exp) => {
                  const catCls = CATEGORY_BADGE_MAP[exp.category] || CATEGORY_BADGE_MAP.Other;
                  return (
                    <div
                      key={exp._id}
                      className="rounded-2xl border border-white/[0.08] bg-[#111522] p-4 shadow-sm space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-white">{exp.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {fmtDate(exp.expenseDate)}
                            {exp.invoiceNumber ? ` • #${exp.invoiceNumber}` : ''}
                          </p>
                          {exp.vendorName && (
                            <p className="text-xs text-slate-500 mt-0.5">{exp.vendorName}</p>
                          )}
                        </div>
                        <p className="text-sm font-bold text-white tabular-nums shrink-0">
                          {fmtINR(exp.amount)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-semibold ${catCls}`}
                        >
                          {exp.category}
                        </span>
                        <PlatformBadge platform={exp.platform} />
                        <span className="rounded-md border border-white/[0.07] bg-[#0D101B] px-2 py-0.5 text-slate-300">
                          {exp.paymentMode}
                        </span>
                        {exp.gstInputCredit > 0 && (
                          <span className="rounded-md border border-indigo-500/25 bg-indigo-500/15 px-2 py-0.5 font-semibold text-indigo-300 tabular-nums">
                            ITC: {fmtINR(exp.gstInputCredit)}
                          </span>
                        )}
                      </div>

                      <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(exp);
                            setExpenseModalOpen(true);
                          }}
                          className="rounded-lg border border-white/[0.08] bg-[#161B2E] px-3 py-1 text-xs font-semibold text-slate-200"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300"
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

      {/* 4. TAB 2: BANK SETTLEMENTS & RECONCILIATION */}
      {activeTab === 'settlements' && (
        <section>
          {filteredSettlements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.3)]">
                <Landmark className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                No bank payouts recorded yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Match marketplace NEFT/UTR payouts to orders when Meesho, Flipkart, or Amazon
                deposits a settlement into your bank account.
              </p>
              <button
                type="button"
                onClick={() => setSettlementModalOpen(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" /> Record First Bank Payout
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Bank Settlements &amp; Reconciliation
                    </h3>
                  </div>
                  <span className="rounded-full border border-white/[0.08] bg-[#161B2E] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                    {filteredSettlements.length}{' '}
                    {filteredSettlements.length === 1 ? 'payout' : 'payouts'}
                  </span>
                </div>
                <div className="overflow-x-auto bg-[#0D101B]">
                  <table className="min-w-full divide-y divide-white/[0.06] text-sm">
                    <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Settlement Date &amp; UTR</th>
                        <th className="px-4 py-3.5">Platform</th>
                        <th className="px-4 py-3.5">Linked Orders</th>
                        <th className="px-4 py-3.5 text-right">TDS &amp; Deductions</th>
                        <th className="px-4 py-3.5 text-right">Bank Credited</th>
                        <th className="px-5 py-3.5 text-right">Revert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] tabular-nums">
                      {filteredSettlements.map((s) => (
                        <tr key={s._id} className="hover:bg-white/[0.025] transition-colors">
                          <td className="px-5 py-4 align-top whitespace-nowrap">
                            <p className="text-xs font-semibold text-white">
                              {fmtDate(s.settlementDate)}
                            </p>
                            <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                              {s.settlementRef}
                            </p>
                            {s.notes && (
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[220px]">
                                {s.notes}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-4 align-top whitespace-nowrap">
                            <PlatformBadge platform={s.platform} />
                          </td>

                          <td className="px-4 py-4 align-top text-xs">
                            <span className="inline-flex items-center rounded-full border border-indigo-500/25 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                              {s.linkedOrders?.length || 0}{' '}
                              {(s.linkedOrders?.length || 0) === 1 ? 'order' : 'orders'}
                            </span>
                            {s.linkedOrders?.length > 0 && (
                              <p className="text-slate-500 truncate max-w-[240px] mt-1 font-mono text-[11px]">
                                {s.linkedOrders.map((l) => `#${l.orderNumber}`).join(', ')}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-4 align-top text-right text-xs text-slate-400 whitespace-nowrap">
                            <p>TDS: {fmtINR(s.tdsDeducted)}</p>
                            <p className="text-slate-500 mt-0.5">
                              Ads/Pen: {fmtINR(s.adsOrPenaltyDeduction)}
                            </p>
                          </td>

                          <td className="px-4 py-4 align-top text-right text-sm font-bold text-[#10B981] whitespace-nowrap">
                            +{fmtINR(s.totalAmount)}
                          </td>

                          <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDeleteSettlement(s)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                            >
                              <RotateCcw className="h-3 w-3" /> Revert
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards (< md) */}
              <div className="space-y-3 md:hidden">
                {filteredSettlements.map((s) => (
                  <div
                    key={s._id}
                    className="rounded-2xl border border-white/[0.08] bg-[#111522] p-4 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-white">
                          {s.settlementRef}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          <PlatformBadge platform={s.platform} />
                          <span>{fmtDate(s.settlementDate)}</span>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#10B981] tabular-nums">
                        +{fmtINR(s.totalAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                      <span className="rounded-full border border-indigo-500/25 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                        {s.linkedOrders?.length || 0} orders linked
                      </span>
                      <span>
                        TDS: {fmtINR(s.tdsDeducted)} | Ads: {fmtINR(s.adsOrPenaltyDeduction)}
                      </span>
                    </div>
                    <div className="flex justify-end border-t border-white/[0.07] pt-2.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteSettlement(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300"
                      >
                        <RotateCcw className="h-3 w-3" /> Revert &amp; Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <ExpenseModal
        isOpen={expenseModalOpen}
        initialExpense={editingExpense}
        onClose={() => setExpenseModalOpen(false)}
        onSave={handleSaveExpense}
      />

      <SettlementModal
        isOpen={settlementModalOpen}
        onClose={() => setSettlementModalOpen(false)}
        onSave={handleCreateSettlement}
      />
    </div>
  );
}
