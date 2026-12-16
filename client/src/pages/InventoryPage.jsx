import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Droplets,
  Edit3,
  IndianRupee,
  Loader2,
  Minus,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import PlatformBadge from '../components/ui/PlatformBadge';
import ProductModal from '../components/inventory/ProductModal';
import AddLotModal from '../components/inventory/AddLotModal';
import PackagingModal from '../components/inventory/PackagingModal';
import StockAdjustModal from '../components/inventory/StockAdjustModal';
import RecipeModal from '../components/inventory/RecipeModal';

const TABS = [
  { id: 'products', label: 'Products & Date Ledger' },
  { id: 'qc', label: 'Return QC & Wash Queue' },
  { id: 'packaging', label: 'Packaging & Consumables' },
  { id: 'recipes', label: 'Packing Recipes' },
];

const PACKAGING_PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon'];
const PACKAGING_CATEGORIES = [
  'All',
  'Platform Polybag',
  'Garment Cover',
  'Tags & Labels',
  'Tape & Stickers',
  'Inserts & Cards',
  'Other',
];

const SIZE_DOT_CLASSES = {
  M: 'bg-indigo-400',
  L: 'bg-emerald-400',
  XL: 'bg-sky-400',
  XXL: 'bg-slate-400',
  S: 'bg-violet-400',
  'Free Size': 'bg-amber-400',
};

const COLOR_SWATCH_MAP = [
  { match: 'black', hex: '#111827', border: 'border-white/25' },
  { match: 'grey', hex: '#6B7280', border: 'border-white/15' },
  { match: 'gray', hex: '#6B7280', border: 'border-white/15' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-400/30' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-400/25' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-400/25' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
];

function getColorSwatch(colorName = '') {
  const lower = String(colorName).toLowerCase();
  return (
    COLOR_SWATCH_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#6366F1',
      border: 'border-indigo-300/30',
    }
  );
}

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
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function StockHealthIndicator({ stock = 0, threshold = 5, unit = 'pcs' }) {
  const qty = Number(stock) || 0;
  const alertAt = Math.max(1, Number(threshold) || 0);
  const healthyCap = Math.max(alertAt * 2, 10);
  const pct = qty <= 0 ? 4 : Math.min(100, Math.max(10, Math.round((qty / healthyCap) * 100)));

  const isLow = qty <= (Number(threshold) || 0);
  const isNear = !isLow && qty <= alertAt * 1.4;

  const barColor = isLow
    ? 'bg-rose-500'
    : isNear
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const labelText = isLow ? 'Low' : isNear ? 'Watch' : 'Healthy';
  const labelColor = isLow
    ? 'text-rose-400'
    : isNear
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="flex items-center gap-2.5">
        <div className="w-14 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-bold text-white tabular-nums">
          {qty} {unit}
        </span>
      </div>
      <span className={`text-[10.5px] font-medium ${labelColor}`}>{labelText}</span>
    </div>
  );
}

export default function InventoryPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [activeTab, setActiveTab] = useState('products');
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState([]);
  const [productSummary, setProductSummary] = useState({
    totalProducts: 0,
    totalVariants: 0,
    totalGarmentUnits: 0,
    totalGarmentValue: 0,
    lowStockCount: 0,
  });

  const [returnHolds, setReturnHolds] = useState([]);
  const [returnHoldSummary, setReturnHoldSummary] = useState({
    pendingQcQty: 0,
    washHoldQty: 0,
    activeHoldQty: 0,
    restockedQty: 0,
    damagedQty: 0,
  });

  const [packagingItems, setPackagingItems] = useState([]);
  const [packagingSummary, setPackagingSummary] = useState({
    totalItems: 0,
    totalStockValue: 0,
    lowStockCount: 0,
  });

  const [recipes, setRecipes] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [pkgPlatformFilter, setPkgPlatformFilter] = useState('All');
  const [pkgCategoryFilter, setPkgCategoryFilter] = useState('All');
  const [starterLoading, setStarterLoading] = useState(false);
  const [resolvingKey, setResolvingKey] = useState('');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [addLotModalOpen, setAddLotModalOpen] = useState(false);
  const [lotInitialProductId, setLotInitialProductId] = useState('');

  const [packagingModalOpen, setPackagingModalOpen] = useState(false);
  const [editingPackaging, setEditingPackaging] = useState(null);
  const [adjustContext, setAdjustContext] = useState(null);
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState(null);

  const loadAllInventory = useCallback(async () => {
    try {
      const [prodRes, holdRes, pkgRes, recRes] = await Promise.all([
        api.get('/api/products'),
        api.get('/api/return-holds'),
        api.get('/api/packaging'),
        api.get('/api/packing-recipes'),
      ]);

      setProducts(prodRes.data.products || []);
      if (prodRes.data.summary) setProductSummary(prodRes.data.summary);

      setReturnHolds(holdRes.data.items || []);
      if (holdRes.data.summary) setReturnHoldSummary(holdRes.data.summary);

      setPackagingItems(pkgRes.data.items || []);
      if (pkgRes.data.summary) setPackagingSummary(pkgRes.data.summary);

      setRecipes(recRes.data.recipes || []);
    } catch (err) {
      showError(extractApiError(err, 'Failed to load inventory data.'));
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadAllInventory();
  }, [loadAllInventory]);

  const totalPackUnits = useMemo(
    () => packagingItems.reduce((sum, it) => sum + (Number(it.currentStock) || 0), 0),
    [packagingItems]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      if (
        p.title.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q)
      ) {
        return true;
      }
      if (
        (p.ledger || []).some(
          (row) =>
            (row.activity || '').toLowerCase().includes(q) ||
            (row.sublabel || '').toLowerCase().includes(q) ||
            fmtDate(row.date).toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return (p.variants || []).some(
        (v) =>
          v.color.toLowerCase().includes(q) || v.size.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery]);

  const filteredHolds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return returnHolds;
    return returnHolds.filter((h) => {
      const hay = `${h.productTitle} ${h.color} ${h.size} ${h.platform} ${h.returnType} ${h.status} ${fmtDate(h.returnDate)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [returnHolds, searchQuery]);

  const pendingQcHolds = useMemo(
    () => filteredHolds.filter((h) => h.status === 'Pending QC'),
    [filteredHolds]
  );
  const washQueueHolds = useMemo(
    () => filteredHolds.filter((h) => h.status === 'Needs Wash'),
    [filteredHolds]
  );
  const resolvedHolds = useMemo(
    () => filteredHolds.filter((h) => h.status === 'Restocked' || h.status === 'Damaged'),
    [filteredHolds]
  );

  const filteredPackaging = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packagingItems.filter((item) => {
      if (pkgPlatformFilter !== 'All' && item.platform !== pkgPlatformFilter) return false;
      if (pkgCategoryFilter !== 'All' && item.category !== pkgCategoryFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [packagingItems, pkgPlatformFilter, pkgCategoryFilter, searchQuery]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.platform.toLowerCase().includes(q) ||
        (r.items || []).some((it) => it.packagingItem?.name?.toLowerCase().includes(q))
    );
  }, [recipes, searchQuery]);

  const handleSaveProduct = async (payload, productId) => {
    if (productId) {
      await api.put(`/api/products/${productId}`, payload);
      showSuccess('Design updated successfully.');
    } else {
      await api.post('/api/products', payload);
      showSuccess('Design & opening lot added to inventory.');
    }
    await loadAllInventory();
  };

  const handleSaveLot = async (productId, payload) => {
    await api.post(`/api/products/${productId}/lots`, payload);
    showSuccess('Manufacturer lot added & date ledger updated.');
    await loadAllInventory();
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete "${product.title}" and all its color/size variants?`)) return;
    try {
      await api.delete(`/api/products/${product._id}`);
      showSuccess(`Deleted ${product.title}.`);
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, 'Failed to delete product.'));
    }
  };

  const handleResolveHoldIds = async (holdIds = [], action) => {
    if (!holdIds || holdIds.length === 0) return;
    const key = `${holdIds.join(',')}:${action}`;
    setResolvingKey(key);
    try {
      await Promise.all(
        holdIds.map((id) => api.patch(`/api/return-holds/${id}/resolve`, { action }))
      );
      const labelMap = {
        ADD_TO_STOCK: 'Approved & added back to sellable stock.',
        WASHED_ADD_TO_STOCK: 'Washed & added back to sellable stock.',
        MOVE_TO_WASH: 'Moved to Wash / Repack queue.',
        MARK_DAMAGED: 'Marked as Damaged (excluded from sellable stock).',
      };
      showSuccess(labelMap[action] || 'Return QC updated.');
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, 'Failed to resolve return QC item.'));
    } finally {
      setResolvingKey('');
    }
  };

  const handleSavePackaging = async (payload, itemId) => {
    if (itemId) {
      await api.put(`/api/packaging/${itemId}`, payload);
      showSuccess('Packaging item updated.');
    } else {
      await api.post('/api/packaging', payload);
      showSuccess('Packaging item added.');
    }
    await loadAllInventory();
  };

  const handleStarterKit = async () => {
    setStarterLoading(true);
    try {
      const { data } = await api.post('/api/packaging/starter-kit');
      if (data.addedCount > 0) {
        showSuccess(`Added ${data.addedCount} Indian e-commerce starter packaging items!`);
      } else {
        showSuccess('All starter kit items are already in your packaging inventory.');
      }
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, 'Failed to load starter kit.'));
    } finally {
      setStarterLoading(false);
    }
  };

  const handleDeletePackaging = async (item) => {
    if (!window.confirm(`Delete packaging item "${item.name}"?`)) return;
    try {
      await api.delete(`/api/packaging/${item._id}`);
      showSuccess('Packaging item deleted.');
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, 'Failed to delete item.'));
    }
  };

  const handleConfirmStockAdjust = async ({ context, qty, costValue, reason }) => {
    if (context.mode === 'pkg-bundle') {
      await api.patch(`/api/packaging/${context.item._id}/stock`, {
        bundleQty: qty,
        bundleCost: costValue || 0,
        note: reason,
      });
      showSuccess(`Added bundle (${qty} ${context.item.unit}) to ${context.item.name}`);
    } else if (context.mode === 'pkg-wastage') {
      await api.patch(`/api/packaging/${context.item._id}/stock`, {
        delta: -qty,
        changeType: 'Wastage/Damage',
        reason: reason || 'Packaging wastage / damage',
      });
      showSuccess(`Logged wastage (-${qty} ${context.item.unit}) for ${context.item.name}`);
    }
    await loadAllInventory();
  };

  const handleSaveRecipe = async (payload, recipeId) => {
    if (recipeId) {
      await api.put(`/api/packing-recipes/${recipeId}`, payload);
      showSuccess('Packing recipe updated.');
    } else {
      await api.post('/api/packing-recipes', payload);
      showSuccess('Packing recipe saved.');
    }
    await loadAllInventory();
  };

  const handleDeleteRecipe = async (recipe) => {
    if (!window.confirm(`Delete recipe "${recipe.name}"?`)) return;
    try {
      await api.delete(`/api/packing-recipes/${recipe._id}`);
      showSuccess('Packing recipe deleted.');
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, 'Failed to delete recipe.'));
    }
  };

  const handlePrimaryToolbarAction = () => {
    if (activeTab === 'products') {
      if (products.length > 0) {
        setLotInitialProductId(products[0]._id);
        setAddLotModalOpen(true);
      } else {
        setEditingProduct(null);
        setProductModalOpen(true);
      }
    } else if (activeTab === 'qc') {
      loadAllInventory();
    } else if (activeTab === 'packaging') {
      setEditingPackaging(null);
      setPackagingModalOpen(true);
    } else if (activeTab === 'recipes') {
      setEditingRecipe(null);
      setRecipeModalOpen(true);
    }
  };

  const primaryActionLabel =
    activeTab === 'products'
      ? 'Add Manufacturer Lot'
      : activeTab === 'qc'
        ? 'Refresh Queue'
        : activeTab === 'packaging'
          ? 'Add Packaging Item'
          : 'New Recipe';

  const searchPlaceholder =
    activeTab === 'products'
      ? 'Search by design, date, batch...'
      : activeTab === 'qc'
        ? 'Search returned design, platform, or size...'
        : activeTab === 'packaging'
          ? 'Search polybag, neck label, hang tag, tape...'
          : 'Search recipe name or platform...';

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#111522]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          Loading Inventory &amp; Date Ledger...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. TOP 4 KPI CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Sellable Garment Stock */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Sellable Garment Stock
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-white tabular-nums">
                {productSummary.totalGarmentUnits.toLocaleString('en-IN')} pcs
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/15 text-indigo-400">
              <Shirt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400">Ready to ship</p>
        </div>

        {/* Card 2: Purchase Stock Value */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Purchase Stock Value
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-white tabular-nums">
                {fmtINR(productSummary.totalGarmentValue)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400">
            @ wholesale purchase cost
          </p>
        </div>

        {/* Card 3: Return QC / Wash Hold */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Return QC / Wash Hold
              </p>
              <p
                className={`mt-2 text-2xl sm:text-[26px] font-bold tabular-nums ${
                  returnHoldSummary.activeHoldQty > 0 ? 'text-amber-400' : 'text-white'
                }`}
              >
                {returnHoldSummary.activeHoldQty} pcs
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            {returnHoldSummary.pendingQcQty} Pending QC • {returnHoldSummary.washHoldQty} Wash Hold
          </p>
        </div>

        {/* Card 4: Packaging Stock Value */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Packaging Stock Value
              </p>
              <p className="mt-2 text-2xl sm:text-[26px] font-bold text-white tabular-nums">
                {fmtINR(packagingSummary.totalStockValue)}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/15 text-sky-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-400 tabular-nums">
            {totalPackUnits.toLocaleString('en-IN')} pack items
          </p>
        </div>
      </section>

      {/* 2. UNIFIED NAVIGATION & ACTION TOOLBAR */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#111522] p-2 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.06] bg-[#0A0D14] p-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === 'qc' && (
                  <span
                    className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                      returnHoldSummary.activeHoldQty > 0
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'bg-white/[0.08] text-slate-300'
                    }`}
                  >
                    {returnHoldSummary.activeHoldQty}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 px-1 xl:px-0">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {activeTab === 'products' && products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#161B2E] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:border-indigo-500/40 hover:text-white transition-colors shrink-0"
            >
              <Plus className="h-4 w-4 text-indigo-400" />
              New Design
            </button>
          )}

          <button
            type="button"
            onClick={handlePrimaryToolbarAction}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:bg-indigo-500 transition-colors shrink-0"
          >
            {activeTab === 'qc' ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {primaryActionLabel}
          </button>
        </div>
      </div>

      {/* TAB 1: PRODUCTS & DATE LEDGER */}
      {activeTab === 'products' && (
        <section className="space-y-5">
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.3)]">
                <Shirt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">No garment designs added yet</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Add a manufacturer design lot with wholesale cost and size quantities to start
                tracking your interconnected Date-Wise Stock &amp; Order Ledger.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" /> Add First Design Lot
              </button>
            </div>
          ) : (
            filteredProducts.map((product) => {
              const firstVar = product.variants?.[0];
              const wholesaleCost = Number(firstVar?.costPrice) || 0;
              const sizeStock = product.sizeStock || {};
              const standardSizeList = ['M', 'L', 'XL', 'XXL'];
              const extraSizes = Object.keys(sizeStock).filter(
                (k) => !standardSizeList.includes(k) && (Number(sizeStock[k]) || 0) > 0
              );
              const displayedSizes = [...standardSizeList, ...extraSizes];
              const ledger = product.ledger || [];

              return (
                <div
                  key={product._id}
                  className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
                >
                  {/* Card Header */}
                  <div className="flex flex-col gap-3 border-b border-white/[0.07] bg-[#131827] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/15 text-indigo-400">
                        <Shirt className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-white truncate">
                            {product.title}
                          </h3>
                          <span className="rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                            {product.brand}
                          </span>
                          {product.activeHoldCount > 0 && (
                            <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                              {product.activeHoldCount} in QC Hold
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                          {product.supplierName || 'Direct Manufacturer Lot'} • Wholesale Cost:{' '}
                          <strong className="text-slate-200">{fmtINR(wholesaleCost)}/pc</strong> •
                          No Selling Price
                          {Number(product.extraTagPackingCost) > 0 && (
                            <span className="text-emerald-400">
                              {' '}
                              • Tag/Pack: ₹{product.extraTagPackingCost}/pc
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setLotInitialProductId(product._id);
                          setAddLotModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#161B2E] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-indigo-500/40 hover:bg-[#1B223A] transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5 text-indigo-400" /> Add Lot
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(product);
                          setProductModalOpen(true);
                        }}
                        title="Edit Design"
                        className="rounded-xl border border-white/[0.08] bg-[#161B2E] p-2 text-slate-300 hover:bg-white/[0.08] hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        title="Delete Design"
                        className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* CURRENT SIZE STOCK Strip */}
                  <div className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.06] bg-[#0F1320] px-5 py-3 tabular-nums">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Current Size Stock:
                    </span>
                    {displayedSizes.map((sz) => {
                      const qty = Number(sizeStock[sz]) || 0;
                      const dotCls = SIZE_DOT_CLASSES[sz] || 'bg-indigo-400';
                      return (
                        <span
                          key={sz}
                          className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#161B2E] px-3 py-1 text-xs font-semibold text-white"
                        >
                          <span className={`h-2 w-2 rounded-full ${dotCls}`} />
                          <span>
                            {sz}: {qty} pcs
                          </span>
                        </span>
                      );
                    })}
                  </div>

                  {/* Embedded Date-Wise Stock & Order Ledger */}
                  <div className="bg-[#0D101B] p-4 sm:p-5 space-y-3">
                    <div>
                      <h4 className="text-sm font-bold text-white">
                        Date-Wise Stock &amp; Order Ledger
                      </h4>
                      <p className="text-xs text-slate-500">
                        Chronological lot inwards, order dispatches, and return QC hold tracking
                      </p>
                    </div>

                    {ledger.length === 0 ? (
                      <p className="rounded-xl border border-white/[0.06] bg-[#111522] p-4 text-xs text-slate-400">
                        No inward or dispatch activity recorded yet.
                      </p>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-hidden rounded-xl border border-white/[0.07]">
                          <table className="min-w-full divide-y divide-white/[0.06] text-xs">
                            <thead className="bg-[#111522] text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                              <tr>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Activity / Source</th>
                                <th className="px-4 py-3">Size Breakdown</th>
                                <th className="px-4 py-3">Stock Change</th>
                                <th className="px-4 py-3">Balance Left</th>
                                <th className="px-4 py-3 text-right">QC / Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] tabular-nums">
                              {ledger.map((row) => {
                                const isInward = row.type === 'LOT_INWARD';
                                const isDispatch = row.type === 'ORDER_DISPATCH';
                                const isReturn = row.type === 'RETURN_HOLD';
                                const isHoldActive =
                                  isReturn &&
                                  (row.qcStatus === 'Pending QC' ||
                                    row.qcStatus === 'Needs Wash');

                                const activityPillCls = isInward
                                  ? 'border-indigo-500/35 bg-indigo-500/15 text-indigo-300'
                                  : isDispatch
                                    ? 'border-fuchsia-500/35 bg-fuchsia-500/15 text-fuchsia-300'
                                    : isReturn
                                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                      : 'border-white/[0.1] bg-[#161B2E] text-slate-300';

                                return (
                                  <tr key={row.id} className="hover:bg-white/[0.02]">
                                    <td className="px-4 py-3.5 font-medium text-slate-200 whitespace-nowrap">
                                      {fmtDate(row.date)}
                                    </td>

                                    <td className="px-4 py-3.5 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${activityPillCls}`}
                                      >
                                        {row.activity}
                                      </span>
                                    </td>

                                    <td className="px-4 py-3.5 font-medium text-slate-300">
                                      {row.sizeBreakdown || '—'}
                                    </td>

                                    <td className="px-4 py-3.5 font-bold whitespace-nowrap">
                                      {isHoldActive ? (
                                        <span className="text-amber-400">
                                          0 added (
                                          {row.qcStatus === 'Needs Wash' ? 'Wash Hold' : 'QC Hold'})
                                        </span>
                                      ) : isReturn && row.qcStatus === 'Damaged' ? (
                                        <span className="text-rose-400">0 added (Damaged)</span>
                                      ) : row.stockDelta > 0 ? (
                                        <span className="text-emerald-400">
                                          +{row.stockDelta} pcs
                                        </span>
                                      ) : row.stockDelta < 0 ? (
                                        <span className="text-rose-400">
                                          {row.stockDelta} pcs
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">0 pcs</span>
                                      )}
                                    </td>

                                    <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">
                                      {row.balanceLeft} pcs
                                    </td>

                                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                      {isInward && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                                          <CheckCircle2 className="h-3 w-3" /> Verified Inward
                                        </span>
                                      )}

                                      {isDispatch && (
                                        <span className="inline-flex items-center rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                                          Auto-Deducted
                                        </span>
                                      )}

                                      {isHoldActive && (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            disabled={Boolean(resolvingKey)}
                                            onClick={() =>
                                              handleResolveHoldIds(
                                                row.holdIds,
                                                row.qcStatus === 'Needs Wash'
                                                  ? 'WASHED_ADD_TO_STOCK'
                                                  : 'ADD_TO_STOCK'
                                              )
                                            }
                                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                                          >
                                            {row.qcStatus === 'Needs Wash'
                                              ? 'Washed & Add'
                                              : 'Add to Stock'}
                                          </button>
                                          {row.qcStatus === 'Pending QC' && (
                                            <button
                                              type="button"
                                              disabled={Boolean(resolvingKey)}
                                              onClick={() =>
                                                handleResolveHoldIds(row.holdIds, 'MOVE_TO_WASH')
                                              }
                                              className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
                                            >
                                              Wash Hold
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={Boolean(resolvingKey)}
                                            onClick={() =>
                                              handleResolveHoldIds(row.holdIds, 'MARK_DAMAGED')
                                            }
                                            className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                                          >
                                            Damaged
                                          </button>
                                        </div>
                                      )}

                                      {isReturn && row.qcStatus === 'Restocked' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                                          <Check className="h-3 w-3" /> Restocked
                                        </span>
                                      )}

                                      {isReturn && row.qcStatus === 'Damaged' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                                          <X className="h-3 w-3" /> Damaged Loss
                                        </span>
                                      )}

                                      {!isInward && !isDispatch && !isReturn && (
                                        <span className="rounded-full border border-white/[0.08] bg-[#161B2E] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                                          {row.qcStatus}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Ledger Cards (< md) */}
                        <div className="space-y-2.5 md:hidden">
                          {ledger.map((row) => {
                            const isReturn = row.type === 'RETURN_HOLD';
                            const isHoldActive =
                              isReturn &&
                              (row.qcStatus === 'Pending QC' || row.qcStatus === 'Needs Wash');
                            return (
                              <div
                                key={row.id}
                                className="rounded-xl border border-white/[0.07] bg-[#111522] p-3.5 text-xs space-y-2 tabular-nums"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-white">
                                    {fmtDate(row.date)}
                                  </span>
                                  <span className="text-slate-300 font-semibold">
                                    {row.activity}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-slate-400">
                                  <span>{row.sizeBreakdown}</span>
                                  <strong className="text-white">Bal: {row.balanceLeft} pcs</strong>
                                </div>
                                {isHoldActive && (
                                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/[0.06]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleResolveHoldIds(
                                          row.holdIds,
                                          row.qcStatus === 'Needs Wash'
                                            ? 'WASHED_ADD_TO_STOCK'
                                            : 'ADD_TO_STOCK'
                                        )
                                      }
                                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                                    >
                                      Add to Stock
                                    </button>
                                    {row.qcStatus === 'Pending QC' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleResolveHoldIds(row.holdIds, 'MOVE_TO_WASH')
                                        }
                                        className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300"
                                      >
                                        Wash Hold
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleResolveHoldIds(row.holdIds, 'MARK_DAMAGED')
                                      }
                                      className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300"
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
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: RETURN QC & WASH QUEUE */}
      {activeTab === 'qc' && (
        <section className="space-y-6">
          {/* Section A: Pending Inspection */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white">Pending Inspection (QC Hold)</h3>
                  <p className="text-[11px] text-slate-400">
                    Returned RTO &amp; Customer pieces awaiting physical check before restock
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300 tabular-nums">
                {returnHoldSummary.pendingQcQty} pcs
              </span>
            </div>

            {pendingQcHolds.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No returned pieces pending QC inspection.
              </div>
            ) : (
              <div className="overflow-x-auto bg-[#0D101B]">
                <table className="min-w-full divide-y divide-white/[0.06] text-xs">
                  <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Date &amp; Platform</th>
                      <th className="px-4 py-3">Return Type</th>
                      <th className="px-4 py-3">Design</th>
                      <th className="px-4 py-3">Color &amp; Size</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-5 py-3 text-right">QC Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] tabular-nums">
                    {pendingQcHolds.map((h) => {
                      const dot = getColorSwatch(h.color);
                      return (
                        <tr key={h._id} className="hover:bg-white/[0.025]">
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <p className="font-semibold text-white">{fmtDate(h.returnDate)}</p>
                            <div className="mt-1">
                              <PlatformBadge platform={h.platform} />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                              {h.returnType}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-white">
                            {h.productTitle}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#161B2E] px-2.5 py-1 text-xs font-medium text-slate-200">
                              <span
                                className={`h-2.5 w-2.5 rounded-full border ${dot.border}`}
                                style={{ backgroundColor: dot.hex }}
                              />
                              {h.color} • {h.size}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-amber-300 whitespace-nowrap">
                            {h.remainingQty} pcs
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolveHoldIds([h._id], 'ADD_TO_STOCK')}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                <Check className="h-3.5 w-3.5" /> Add to Stock
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolveHoldIds([h._id], 'MOVE_TO_WASH')}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                              >
                                <Droplets className="h-3.5 w-3.5" /> Move to Wash
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolveHoldIds([h._id], 'MARK_DAMAGED')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                              >
                                <X className="h-3.5 w-3.5" /> Mark Damaged
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section B: In Wash / Repack */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/15 text-sky-400">
                  <Droplets className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white">In Wash / Repack Queue</h3>
                  <p className="text-[11px] text-slate-400">
                    Pieces sent for washing, ironing, or fresh polybag repack
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-300 tabular-nums">
                {returnHoldSummary.washHoldQty} pcs
              </span>
            </div>

            {washQueueHolds.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No pieces currently in the wash / repack queue.
              </div>
            ) : (
              <div className="overflow-x-auto bg-[#0D101B]">
                <table className="min-w-full divide-y divide-white/[0.06] text-xs">
                  <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Date &amp; Platform</th>
                      <th className="px-4 py-3">Design</th>
                      <th className="px-4 py-3">Color &amp; Size</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] tabular-nums">
                    {washQueueHolds.map((h) => {
                      const dot = getColorSwatch(h.color);
                      return (
                        <tr key={h._id} className="hover:bg-white/[0.025]">
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <p className="font-semibold text-white">{fmtDate(h.returnDate)}</p>
                            <div className="mt-1">
                              <PlatformBadge platform={h.platform} />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-white">
                            {h.productTitle}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#161B2E] px-2.5 py-1 text-xs font-medium text-slate-200">
                              <span
                                className={`h-2.5 w-2.5 rounded-full border ${dot.border}`}
                                style={{ backgroundColor: dot.hex }}
                              />
                              {h.color} • {h.size}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-sky-300 whitespace-nowrap">
                            {h.remainingQty} pcs
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() =>
                                  handleResolveHoldIds([h._id], 'WASHED_ADD_TO_STOCK')
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                <Check className="h-3.5 w-3.5" /> Washed &amp; Add
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(resolvingKey)}
                                onClick={() => handleResolveHoldIds([h._id], 'MARK_DAMAGED')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                              >
                                <X className="h-3.5 w-3.5" /> Mark Damaged
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section C: Resolved QC History */}
          {resolvedHolds.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Resolved QC History ({resolvedHolds.length})
                </h3>
              </div>
              <div className="overflow-x-auto bg-[#0D101B]">
                <table className="min-w-full divide-y divide-white/[0.06] text-xs">
                  <tbody className="divide-y divide-white/[0.05] tabular-nums">
                    {resolvedHolds.slice(0, 20).map((h) => (
                      <tr key={h._id}>
                        <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap">
                          {fmtDate(h.resolvedAt || h.returnDate)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <PlatformBadge platform={h.platform} />
                        </td>
                        <td className="px-4 py-2.5 font-medium text-white">
                          {h.productTitle} ({h.color} / {h.size})
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-200">
                          {h.qty} pcs
                        </td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              h.status === 'Restocked'
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: PACKAGING & CONSUMABLES */}
      {activeTab === 'packaging' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {PACKAGING_PLATFORMS.map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPkgPlatformFilter(plat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    pkgPlatformFilter === plat
                      ? 'bg-indigo-600 text-white'
                      : 'border border-white/[0.07] bg-[#0D101B] text-slate-400 hover:text-white'
                  }`}
                >
                  {plat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={pkgCategoryFilter}
                onChange={(e) => setPkgCategoryFilter(e.target.value)}
                className="rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-1.5 text-xs font-medium text-white focus:border-indigo-500/60 focus:outline-none"
              >
                {PACKAGING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleStarterKit}
                disabled={starterLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-60"
              >
                {starterLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                One-Click Starter Kit
              </button>
            </div>
          </div>

          {filteredPackaging.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-600" />
              <h3 className="mt-3 text-base font-bold text-white">No packaging consumables yet</h3>
              <p className="mt-1 text-sm text-slate-400">
                Use &ldquo;One-Click Starter Kit&rdquo; to pre-fill Meesho/Flipkart/Amazon
                polybags, NestStyle neck labels, hang tags, size stickers, tape &amp; thermal labels.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
              <div className="overflow-x-auto bg-[#0D101B]">
                <table className="min-w-full divide-y divide-white/[0.06] text-sm">
                  <thead className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Consumable Item</th>
                      <th className="px-4 py-3">Category &amp; Platform</th>
                      <th className="px-4 py-3 text-right">Stock Level</th>
                      <th className="px-4 py-3 text-right">Cost / Unit</th>
                      <th className="px-4 py-3 text-right">Stock Value</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] tabular-nums">
                    {filteredPackaging.map((item) => {
                      const val =
                        (Number(item.currentStock) || 0) * (Number(item.costPerUnit) || 0);
                      return (
                        <tr key={item._id} className="hover:bg-white/[0.025]">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-white">{item.name}</p>
                            {item.notes && (
                              <p className="text-xs text-slate-400 mt-0.5">{item.notes}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md border border-white/[0.08] bg-[#161B2E] px-2.5 py-0.5 text-xs font-medium text-slate-300">
                                {item.category}
                              </span>
                              <PlatformBadge platform={item.platform} />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <StockHealthIndicator
                              stock={item.currentStock}
                              threshold={item.lowStockThreshold}
                              unit={item.unit}
                            />
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <p className="font-semibold text-white">
                              ₹{Number(item.costPerUnit || 0).toFixed(2)}
                            </p>
                            {item.lastBundleCost > 0 && (
                              <p className="text-[11px] text-slate-500">
                                Last: ₹{item.lastBundleCost} / {item.lastBundleQty} {item.unit}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-slate-200 whitespace-nowrap">
                            {fmtINR(val)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAdjustContext({ mode: 'pkg-bundle', item })}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
                              >
                                <PackagePlus className="h-3.5 w-3.5" /> Bundle
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdjustContext({ mode: 'pkg-wastage', item })}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                              >
                                <Minus className="h-3 w-3" /> Wastage
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPackaging(item);
                                  setPackagingModalOpen(true);
                                }}
                                className="rounded-lg border border-white/[0.08] bg-[#161B2E] p-1.5 text-slate-300 hover:bg-white/[0.08]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePackaging(item)}
                                className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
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
          )}
        </section>
      )}

      {/* TAB 4: PACKING RECIPES */}
      {activeTab === 'recipes' && (
        <section className="space-y-4">
          {filteredRecipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#111522] p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-600" />
              <h3 className="mt-3 text-base font-bold text-white">No packing recipes yet</h3>
              <p className="mt-1 text-sm text-slate-400">
                Build a recipe for Meesho, Flipkart, or Amazon to auto-deduct exact packaging
                consumables when orders dispatch.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingRecipe(null);
                  setRecipeModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" /> Create Packing Recipe
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredRecipes.map((recipe) => (
                <div
                  key={recipe._id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <PlatformBadge platform={recipe.platform} />
                          {recipe.isDefaultForPlatform && (
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                              Default
                            </span>
                          )}
                        </div>
                        <h4 className="mt-2.5 text-base font-bold text-white">{recipe.name}</h4>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecipe(recipe);
                            setRecipeModalOpen(true);
                          }}
                          className="rounded-lg border border-white/[0.08] bg-[#161B2E] p-1.5 text-slate-300 hover:bg-white/[0.08]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipe(recipe)}
                          className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <ul className="mt-4 divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-[#0D101B] px-3.5 py-1 text-xs tabular-nums">
                      {(recipe.items || []).map((entry, idx) => {
                        const pkg = entry.packagingItem;
                        const lineCost =
                          (Number(pkg?.costPerUnit) || 0) * (Number(entry.quantityPerOrder) || 0);
                        return (
                          <li
                            key={pkg?._id || idx}
                            className="flex items-center justify-between py-2.5 gap-2"
                          >
                            <span className="text-slate-300 font-medium truncate">
                              {entry.quantityPerOrder} {pkg?.unit || 'pcs'} × {pkg?.name || 'Item'}
                            </span>
                            <span className="font-semibold text-white shrink-0">
                              ₹{lineCost.toFixed(2)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-indigo-500/25 bg-[#151B33] px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                      Total Packing Cost / Order
                    </span>
                    <span className="text-lg font-bold text-white tabular-nums">
                      ₹{Number(recipe.totalPackagingCostPerOrder || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Modals */}
      <ProductModal
        isOpen={productModalOpen}
        initialProduct={editingProduct}
        defaultExtraCost={
          (recipes.find((r) => r.isDefaultForPlatform) || recipes[0])
            ?.totalPackagingCostPerOrder ??
          user?.defaultBufferSettings?.packagingCostPerOrder ??
          12
        }
        onClose={() => setProductModalOpen(false)}
        onSave={handleSaveProduct}
      />

      <AddLotModal
        isOpen={addLotModalOpen}
        products={products}
        initialProductId={lotInitialProductId}
        onClose={() => setAddLotModalOpen(false)}
        onSaveLot={handleSaveLot}
        onSwitchToNewDesign={() => {
          setEditingProduct(null);
          setProductModalOpen(true);
        }}
      />

      <PackagingModal
        isOpen={packagingModalOpen}
        initialItem={editingPackaging}
        onClose={() => setPackagingModalOpen(false)}
        onSave={handleSavePackaging}
      />

      <StockAdjustModal
        context={adjustContext}
        onClose={() => setAdjustContext(null)}
        onConfirm={handleConfirmStockAdjust}
      />

      <RecipeModal
        isOpen={recipeModalOpen}
        initialRecipe={editingRecipe}
        packagingItems={packagingItems}
        onClose={() => setRecipeModalOpen(false)}
        onSave={handleSaveRecipe}
      />
    </div>
  );
}
