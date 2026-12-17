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
import { useToast } from '../hooks/useToast';
import PlatformBadge from '../components/ui/PlatformBadge';
import OrderModal from '../components/orders/OrderModal';

const QUEUE_TABS = [
  { id: 'Pending QC', label: 'Pending Inspection' },
  { id: 'Needs Wash', label: 'In Wash / Repack' },
  { id: 'Damaged', label: 'Damaged Loss' },
  { id: 'Resolved', label: 'Resolved History' },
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
  const { showSuccess, showError } = useToast();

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

  const [activeTab, setActiveTab] = useState('Pending QC');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [resolvingKey, setResolvingKey] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [holdRes, prodRes, recRes] = await Promise.all([
        api.get('/api/return-holds'),
        api.get('/api/products'),
        api.get('/api/packing-recipes'),
      ]);
      setItems(holdRes.data.items || []);
      if (holdRes.data.summary) setSummary(holdRes.data.summary);
      setProducts(prodRes.data.products || []);
      setRecipes(recRes.data.recipes || []);
    } catch (err) {
      showError(extractApiError(err, 'Failed to load Return QC Queue.'));
    } finally {
      setLoading(false);
    }
  }, [showError]);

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

  const handleResolve = async (holdId, action) => {
    setResolvingKey(`${holdId}:${action}`);
    try {
      await api.patch(`/api/return-holds/${holdId}/resolve`, { action });
      const msgMap = {
        ADD_TO_STOCK: 'Piece verified & added back to sellable stock.',
        MOVE_TO_WASH: 'Moved to Wash / Repack queue.',
        WASHED_ADD_TO_STOCK: 'Washed, repacked & added to sellable stock.',
        MARK_DAMAGED: 'Marked as Damaged (excluded from sellable stock).',
      };
      showSuccess(msgMap[action] || 'QC decision saved.');
      await loadData();
    } catch (err) {
      showError(extractApiError(err, 'Failed to update QC item.'));
    } finally {
      setResolvingKey('');
    }
  };

  const handleSaveReturn = async (payload) => {
    await api.post('/api/orders/daily-return', payload);
    showSuccess('Return logged into QC Hold Queue.');
    await loadData();
  };

  const handleSaveDispatch = async (payload) => {
    await api.post('/api/orders/daily-dispatch', payload);
    showSuccess('Daily orders dispatched & stock updated.');
    await loadData();
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Loading Return QC &amp; Wash Queue...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Return QC &amp; Wash Queue
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Inspect RTO and customer returns before manually approving items back into sellable
            stock
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReturnModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
        >
          <RotateCcw className="h-4 w-4" /> Log Daily Return
        </button>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold text-slate-500">Pending Inspection</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.pendingQcQty} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500">Not added to stock yet</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold text-slate-500">In Wash / Repack</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-600">
              <Droplets className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.washHoldQty} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500">Dust or trial wear</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold text-slate-500">Damaged / Defective</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <Trash2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
            {summary.damagedQty} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Booked as {fmtINR(damagedLossValue)} loss
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold text-slate-500">Restocked</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <PackageCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {summary.restockedQty} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500">Verified sellable items</p>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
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
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {count !== null ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatformFilter(p)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  platformFilter === p
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search design or note..."
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Queue Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {visibleItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
            <p className="text-sm font-bold text-slate-900">
              No items in &ldquo;{QUEUE_TABS.find((t) => t.id === activeTab)?.label}&rdquo;
            </p>
            <p className="text-xs text-slate-500">
              When RTO or customer returns arrive, log them here so sellable stock stays 100%
              accurate.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-xs">
                <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Date &amp; Type</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Design / Color &amp; Size</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Reason / Note</th>
                    <th className="px-5 py-3 text-right">QC Decision</th>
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
                            className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                              h.returnType === 'RTO'
                                ? 'border-sky-200 bg-sky-50 text-sky-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}
                          >
                            {h.returnType}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <PlatformBadge platform={h.platform} />
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {h.designTitle || h.productTitle}
                          </p>
                          <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                            <span
                              className={`h-2 w-2 rounded-full border ${dot.border}`}
                              style={{ backgroundColor: dot.hex }}
                            />
                            {h.color} • {h.size}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                          {qtyShown} {qtyShown === 1 ? 'pc' : 'pcs'}
                        </td>

                        <td className="px-4 py-3.5 text-slate-500 max-w-xs">
                          {h.notes || (h.returnType === 'RTO' ? 'Courier return package' : 'Customer return check')}
                        </td>

                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {h.status === 'Pending QC' && (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolve(h._id, 'ADD_TO_STOCK')}
                                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                Add to Stock
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolve(h._id, 'MOVE_TO_WASH')}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
                              >
                                Move to Wash
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolve(h._id, 'MARK_DAMAGED')}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                Damaged
                              </button>
                            </div>
                          )}

                          {h.status === 'Needs Wash' && (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolve(h._id, 'WASHED_ADD_TO_STOCK')}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" /> Washed &amp; Add to Stock
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolve(h._id, 'MARK_DAMAGED')}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                Damaged
                              </button>
                            </div>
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
                              {h.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="divide-y divide-slate-100 md:hidden tabular-nums">
              {visibleItems.map((h) => {
                const dot = getColorDot(h.color);
                const qtyShown = h.status === 'Pending QC' || h.status === 'Needs Wash' ? h.remainingQty : h.qty;
                return (
                  <div key={h._id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PlatformBadge platform={h.platform} />
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                              h.returnType === 'RTO'
                                ? 'border-sky-200 bg-sky-50 text-sky-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}
                          >
                            {h.returnType}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {fmtDate(h.returnDate)}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {h.designTitle || h.productTitle}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900">
                        {qtyShown} {qtyShown === 1 ? 'pc' : 'pcs'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                        <span
                          className={`h-2 w-2 rounded-full border ${dot.border}`}
                          style={{ backgroundColor: dot.hex }}
                        />
                        {h.color} • {h.size}
                      </div>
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
                          {h.status}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      {h.notes || (h.returnType === 'RTO' ? 'Courier return package' : 'Customer return check')}
                    </p>

                    {h.status === 'Pending QC' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h._id, 'ADD_TO_STOCK')}
                          className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          Add to Stock
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h._id, 'MOVE_TO_WASH')}
                          className="w-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
                        >
                          Move to Wash
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h._id, 'MARK_DAMAGED')}
                          className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Damaged
                        </button>
                      </div>
                    )}

                    {h.status === 'Needs Wash' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h._id, 'WASHED_ADD_TO_STOCK')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Washed &amp; Add to Stock
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(resolvingKey)}
                          onClick={() => handleResolve(h._id, 'MARK_DAMAGED')}
                          className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Damaged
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

      {/* Bottom In Wash / Repack Queue Quick Strip (shown when viewing Pending Inspection) */}
      {activeTab === 'Pending QC' && washQueueItems.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">In Wash / Repack Queue</h3>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {summary.washHoldQty} pcs in queue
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
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-800">
                      <span
                        className={`h-2 w-2 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      {w.color} • {w.size}
                    </span>
                    <span className="font-bold text-slate-900">{w.remainingQty} pcs</span>
                    <span className="text-slate-500">{w.notes || w.designTitle}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(resolvingKey)}
                      onClick={() => handleResolve(w._id, 'WASHED_ADD_TO_STOCK')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Check className="h-3 w-3" /> Washed &amp; Add to Stock
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(resolvingKey)}
                      onClick={() => handleResolve(w._id, 'MARK_DAMAGED')}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Damaged
                    </button>
                  </div>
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
        onClose={() => setReturnModalOpen(false)}
        onSaveDispatch={handleSaveDispatch}
        onSaveReturn={handleSaveReturn}
      />
    </div>
  );
}
