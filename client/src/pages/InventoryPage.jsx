import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  History,
  IndianRupee,
  Loader2,
  Minus,
  Package,
  PackagePlus,
  Plus,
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
  { id: 'packaging', label: 'Packaging & Consumables' },
  { id: 'recipes', label: 'Packing Recipes' },
  { id: 'history', label: 'Stock History' },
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
  M: 'bg-indigo-500',
  L: 'bg-emerald-500',
  XL: 'bg-sky-500',
  XXL: 'bg-slate-400',
  S: 'bg-violet-500',
  'Free Size': 'bg-amber-500',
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
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function StockHealthIndicator({ stock = 0, threshold = 5, unit = 'pcs' }) {
  const qty = Number(stock) || 0;
  const alertAt = Math.max(1, Number(threshold) || 0);
  const healthyCap = Math.max(alertAt * 2.5, 100);
  const pct = qty <= 0 ? 4 : Math.min(100, Math.max(8, Math.round((qty / healthyCap) * 100)));

  const isLow = qty <= (Number(threshold) || 0);
  const isNear = !isLow && qty <= alertAt * 1.4;

  const barColor = isLow ? 'bg-rose-500' : isNear ? 'bg-amber-500' : 'bg-emerald-500';
  const pillCls = isLow
    ? 'bg-rose-50 text-rose-700 border-rose-200'
    : isNear
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  const pillLabel = isLow ? 'Low' : isNear ? 'Alert' : 'Healthy';

  return (
    <div className="inline-flex items-center justify-end gap-2.5 tabular-nums">
      <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-bold text-slate-900">
        {qty} {unit}
      </span>
      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pillCls}`}>
        {pillLabel}
      </span>
    </div>
  );
}

export default function InventoryPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'products'
  );
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState([]);
  const [productSummary, setProductSummary] = useState({
    totalProducts: 0,
    totalVariants: 0,
    totalGarmentUnits: 0,
    totalGarmentValue: 0,
    lowStockCount: 0,
  });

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
  const [movements, setMovements] = useState([]);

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

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab && TABS.some((t) => t.id === qTab)) {
      setActiveTab(qTab);
    }
  }, [searchParams]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams(nextTab === 'products' ? {} : { tab: nextTab }, { replace: true });
  };

  const loadAllInventory = useCallback(async () => {
    try {
      const [prodRes, holdRes, pkgRes, recRes, movRes] = await Promise.all([
        api.get('/api/products'),
        api.get('/api/return-holds'),
        api.get('/api/packaging'),
        api.get('/api/packing-recipes'),
        api.get('/api/stock-movements?limit=60'),
      ]);

      setProducts(prodRes.data.products || []);
      if (prodRes.data.summary) setProductSummary(prodRes.data.summary);

      if (holdRes.data.summary) setReturnHoldSummary(holdRes.data.summary);

      setPackagingItems(pkgRes.data.items || []);
      if (pkgRes.data.summary) setPackagingSummary(pkgRes.data.summary);

      setRecipes(recRes.data.recipes || []);
      setMovements(movRes.data.movements || []);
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

  const avgPackCostPerOrder = useMemo(() => {
    if (recipes.length === 0) return 0;
    const sum = recipes.reduce(
      (acc, r) => acc + (Number(r.totalPackagingCostPerOrder) || 0),
      0
    );
    return sum / recipes.length;
  }, [recipes]);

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
        (v) => v.color.toLowerCase().includes(q) || v.size.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery]);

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

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return movements;
    return movements.filter(
      (m) =>
        (m.itemName || '').toLowerCase().includes(q) ||
        (m.changeType || '').toLowerCase().includes(q) ||
        (m.note || '').toLowerCase().includes(q)
    );
  }, [movements, searchQuery]);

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
        showSuccess(`Added ${data.addedCount} starter packaging items!`);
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
    } else if (activeTab === 'packaging') {
      setEditingPackaging(null);
      setPackagingModalOpen(true);
    } else if (activeTab === 'recipes') {
      setEditingRecipe(null);
      setRecipeModalOpen(true);
    } else {
      loadAllInventory();
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Loading Inventory &amp; Date Ledger...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === 'packaging' ? 'Packaging & Consumables' : 'Inventory & Date Ledger'}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {activeTab === 'packaging'
              ? 'Track every polybag, hang tag, sticker, tape roll, and per-order packing cost'
              : 'Purchase-based manufacturer lots and date-wise size movement across designs'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'packaging' && (
            <button
              type="button"
              onClick={handleStarterKit}
              disabled={starterLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {starterLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              )}
              One-Click Starter Kit
            </button>
          )}

          {activeTab === 'products' && products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Plus className="h-3.5 w-3.5 text-slate-500" /> New Design
            </button>
          )}

          <button
            type="button"
            onClick={handlePrimaryToolbarAction}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            {activeTab === 'products'
              ? 'Add Manufacturer Lot'
              : activeTab === 'packaging'
                ? 'Add Packaging Item'
                : activeTab === 'recipes'
                  ? 'New Recipe'
                  : 'Refresh Log'}
          </button>
        </div>
      </section>

      {/* Top 4 KPI Cards (Contextual per tab like Screenshots 2 & 3) */}
      {activeTab === 'packaging' ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Total Pack Items</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {totalPackUnits.toLocaleString('en-IN')} pcs
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {packagingSummary.totalItems} consumables tracked
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Packaging Value</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <IndianRupee className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(packagingSummary.totalStockValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Weighted average cost</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Avg Pack Cost / Order</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
              ₹{avgPackCostPerOrder.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Across {recipes.length} active recipes</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Low Stock Alerts</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <p
                className={`text-2xl font-bold tabular-nums ${
                  packagingSummary.lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {packagingSummary.lowStockCount} items
              </p>
              {packagingSummary.lowStockCount > 0 && (
                <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700">
                  Reorder soon
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {packagingSummary.lowStockCount > 0 ? 'Action required' : 'All supplies stocked'}
            </p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Sellable Garment Stock</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Shirt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {productSummary.totalGarmentUnits.toLocaleString('en-IN')} pcs
            </p>
            <p className="mt-1 text-xs text-slate-500">Ready to ship</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Purchase Stock Value</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <IndianRupee className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(productSummary.totalGarmentValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">At wholesale cost only</p>
          </div>

          <Link
            to="/return-qc"
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-amber-300 transition-colors block"
          >
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Return QC / Wash Hold</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <p
                className={`text-2xl font-bold tabular-nums ${
                  returnHoldSummary.activeHoldQty > 0 ? 'text-amber-600' : 'text-slate-900'
                }`}
              >
                {returnHoldSummary.activeHoldQty} pcs
              </p>
              {returnHoldSummary.activeHoldQty > 0 && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">
                  Awaiting check →
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {returnHoldSummary.pendingQcQty} Pending QC • {returnHoldSummary.washHoldQty} Wash Hold
            </p>
          </Link>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold text-slate-500">Packaging Stock Value</p>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(packagingSummary.totalStockValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {totalPackUnits.toLocaleString('en-IN')} pack items
            </p>
          </div>
        </section>
      )}

      {/* Unified Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'packaging' && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              {PACKAGING_PLATFORMS.map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPkgPlatformFilter(plat)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    pkgPlatformFilter === plat
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {plat}
                </button>
              ))}
            </div>
          )}

          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'packaging'
                  ? 'Search polybag, label, tape...'
                  : 'Search design or supplier...'
              }
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: PRODUCTS & DATE LEDGER */}
      {activeTab === 'products' && (
        <section className="space-y-5">
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Shirt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                No garment designs added yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                Add a manufacturer design lot with wholesale cost and size quantities to start
                tracking your Date-Wise Stock &amp; Order Ledger.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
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
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  {/* Card Header */}
                  <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                        <Shirt className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 truncate">
                            {product.title}
                          </h3>
                          <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {product.brand}
                          </span>
                          {product.activeHoldCount > 0 && (
                            <Link
                              to="/return-qc"
                              className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums"
                            >
                              {product.activeHoldCount} in QC Hold
                            </Link>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {product.supplierName || 'Direct Manufacturer Lot'} • Wholesale Cost:{' '}
                          <strong className="text-slate-700">{fmtINR(wholesaleCost)}/pc</strong>
                          {Number(product.extraTagPackingCost) > 0 && (
                            <span className="text-emerald-700">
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
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5 text-emerald-600" /> Add Lot
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(product);
                          setProductModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-slate-500" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        title="Delete Design"
                        className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Current Size Stock Pills */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3 tabular-nums">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                      Current Size Stock:
                    </span>
                    {displayedSizes.map((sz) => {
                      const qty = Number(sizeStock[sz]) || 0;
                      const dotCls = SIZE_DOT_CLASSES[sz] || 'bg-emerald-500';
                      return (
                        <span
                          key={sz}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-2xs"
                        >
                          <span className={`h-2 w-2 rounded-full ${dotCls}`} />
                          {sz}: {qty} pcs
                        </span>
                      );
                    })}
                  </div>

                  {/* Embedded Date-Wise Stock & Order Ledger */}
                  <div className="p-4 sm:p-5 space-y-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Date-Wise Stock &amp; Order Ledger
                      </h4>
                      <p className="text-xs text-slate-500">
                        Chronological size movement, inwards, dispatches, and returns
                      </p>
                    </div>

                    {ledger.length === 0 ? (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                        No inward or dispatch activity recorded yet.
                      </p>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="min-w-full divide-y divide-slate-100 text-xs">
                            <thead>
                              <tr className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                                <th className="py-2.5 pr-4">Date</th>
                                <th className="px-4 py-2.5">Activity / Source</th>
                                <th className="px-4 py-2.5">Size Breakdown</th>
                                <th className="px-4 py-2.5">Stock Change</th>
                                <th className="px-4 py-2.5">Balance Left</th>
                                <th className="pl-4 py-2.5 text-right">QC / Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 tabular-nums">
                              {ledger.map((row) => {
                                const isInward = row.type === 'LOT_INWARD';
                                const isDispatch = row.type === 'ORDER_DISPATCH';
                                const isReturn = row.type === 'RETURN_HOLD';
                                const isHoldActive =
                                  isReturn &&
                                  (row.qcStatus === 'Pending QC' ||
                                    row.qcStatus === 'Needs Wash');

                                return (
                                  <tr key={row.id} className="hover:bg-slate-50/70">
                                    <td className="py-3 pr-4 font-medium text-slate-700 whitespace-nowrap">
                                      {fmtDate(row.date)}
                                    </td>

                                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-800">
                                      {row.activity}
                                    </td>

                                    <td className="px-4 py-3 text-slate-600 font-medium">
                                      {row.sizeBreakdown || '—'}
                                    </td>

                                    <td className="px-4 py-3 font-bold whitespace-nowrap">
                                      {isHoldActive ? (
                                        <span className="text-amber-600">
                                          0 added (
                                          {row.qcStatus === 'Needs Wash' ? 'Wash Hold' : 'QC Hold'})
                                        </span>
                                      ) : isReturn && row.qcStatus === 'Damaged' ? (
                                        <span className="text-rose-600">0 added (Damaged)</span>
                                      ) : row.stockDelta > 0 ? (
                                        <span className="text-emerald-600">
                                          +{row.stockDelta} pcs
                                        </span>
                                      ) : row.stockDelta < 0 ? (
                                        <span className="text-rose-600">{row.stockDelta} pcs</span>
                                      ) : (
                                        <span className="text-slate-400">0 pcs</span>
                                      )}
                                    </td>

                                    <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                                      {row.balanceLeft} pcs
                                    </td>

                                    <td className="pl-4 py-3 text-right whitespace-nowrap">
                                      {isInward && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          <CheckCircle2 className="h-3 w-3" /> Verified Bill
                                        </span>
                                      )}

                                      {isDispatch && (
                                        <span className="text-slate-500 font-medium">
                                          Auto-deducted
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
                                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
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
                                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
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
                                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                          >
                                            Damaged
                                          </button>
                                        </div>
                                      )}

                                      {isReturn && row.qcStatus === 'Restocked' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          <Check className="h-3 w-3" /> Restocked
                                        </span>
                                      )}

                                      {isReturn && row.qcStatus === 'Damaged' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                          <X className="h-3 w-3" /> Damaged Loss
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
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2 tabular-nums"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {fmtDate(row.date)}
                                  </span>
                                  <span className="text-slate-700 font-semibold">
                                    {row.activity}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-slate-500">
                                  <span>{row.sizeBreakdown}</span>
                                  <strong className="text-slate-900">
                                    Bal: {row.balanceLeft} pcs
                                  </strong>
                                </div>
                                {isHoldActive && (
                                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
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
                                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"
                                    >
                                      Add to Stock
                                    </button>
                                    {row.qcStatus === 'Pending QC' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleResolveHoldIds(row.holdIds, 'MOVE_TO_WASH')
                                        }
                                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700"
                                      >
                                        Wash Hold
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleResolveHoldIds(row.holdIds, 'MARK_DAMAGED')
                                      }
                                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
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

      {/* TAB 2: PACKAGING & CONSUMABLES (2-Column Screenshot 3 Layout) */}
      {activeTab === 'packaging' && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 8 Cols: Micro-Packaging Stock */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">Micro-Packaging Stock</h3>
                  <p className="text-xs text-slate-500">
                    Inventory breakdown, unit costs, and reorder alerts
                  </p>
                </div>

                <select
                  value={pkgCategoryFilter}
                  onChange={(e) => setPkgCategoryFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-emerald-600 focus:outline-none"
                >
                  {PACKAGING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'All Categories' : cat}
                    </option>
                  ))}
                </select>
              </div>

              {filteredPackaging.length === 0 ? (
                <div className="py-10 text-center">
                  <Package className="mx-auto h-10 w-10 text-slate-300" />
                  <h4 className="mt-3 text-sm font-bold text-slate-900">
                    No packaging consumables yet
                  </h4>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    Click &ldquo;One-Click Starter Kit&rdquo; above to pre-fill Meesho, Flipkart
                    &amp; Amazon polybags, hang tags, labels &amp; tape in seconds.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-3 hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-xs">
                      <thead>
                        <tr className="text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 pr-3">Item &amp; Category</th>
                          <th className="px-3 py-2.5">Platform</th>
                          <th className="px-3 py-2.5 text-right">Cost / Unit</th>
                          <th className="px-3 py-2.5 text-right">Stock Level</th>
                          <th className="pl-3 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {filteredPackaging.map((item) => (
                          <tr key={item._id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-slate-900">{item.name}</p>
                              <p className="text-[11px] text-slate-500">{item.category}</p>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <PlatformBadge platform={item.platform} />
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                              ₹{Number(item.costPerUnit || 0).toFixed(2)} / {item.unit}
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <StockHealthIndicator
                                stock={item.currentStock}
                                threshold={item.lowStockThreshold}
                                unit={item.unit}
                              />
                            </td>
                            <td className="pl-3 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setAdjustContext({ mode: 'pkg-bundle', item })}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                                >
                                  <PackagePlus className="h-3 w-3 text-emerald-600" /> + Bundle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAdjustContext({ mode: 'pkg-wastage', item })}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700"
                                >
                                  <Minus className="h-3 w-3" /> Wastage
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPackaging(item);
                                    setPackagingModalOpen(true);
                                  }}
                                  title="Edit Item"
                                  className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePackaging(item)}
                                  title="Delete Item"
                                  className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Packaging Cards */}
                  <div className="mt-3 space-y-2.5 md:hidden tabular-nums">
                    {filteredPackaging.map((item) => (
                      <div
                        key={item._id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">{item.name}</p>
                            <p className="text-[11px] text-slate-500">{item.category}</p>
                          </div>
                          <PlatformBadge platform={item.platform} />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="font-semibold text-slate-900">
                            ₹{Number(item.costPerUnit || 0).toFixed(2)} / {item.unit}
                          </span>
                          <StockHealthIndicator
                            stock={item.currentStock}
                            threshold={item.lowStockThreshold}
                            unit={item.unit}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setAdjustContext({ mode: 'pkg-bundle', item })}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                          >
                            <PackagePlus className="h-3.5 w-3.5 text-emerald-600" /> + Bundle
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdjustContext({ mode: 'pkg-wastage', item })}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700"
                          >
                            <Minus className="h-3.5 w-3.5" /> Wastage
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPackaging(item);
                              setPackagingModalOpen(true);
                            }}
                            title="Edit Item"
                            aria-label={`Edit ${item.name}`}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePackaging(item)}
                            title="Delete Item"
                            aria-label={`Delete ${item.name}`}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right 4 Cols: Platform Packing Recipes (Cost/Order) */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    Platform Packing Recipes (Cost/Order)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Automatic packaging cost deduction per order
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecipe(null);
                    setRecipeModalOpen(true);
                  }}
                  className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  + Recipe
                </button>
              </div>

              {recipes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    No platform recipes yet. Create a recipe so orders auto-deduct polybags, tags
                    &amp; labels.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecipe(null);
                      setRecipeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Create Recipe
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {recipes.map((recipe) => (
                    <div
                      key={recipe._id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlatformBadge platform={recipe.platform} />
                          <span className="truncate text-xs font-bold text-slate-900">
                            {recipe.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecipe(recipe);
                            setRecipeModalOpen(true);
                          }}
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-3.5 py-2.5 text-[11px] text-slate-600 tabular-nums">
                        {(recipe.items || []).map((entry, idx) => {
                          const pkg = entry.packagingItem;
                          const lineCost =
                            (Number(pkg?.costPerUnit) || 0) * (Number(entry.quantityPerOrder) || 0);
                          return (
                            <div key={pkg?._id || idx} className="flex justify-between gap-1 truncate">
                              <span className="truncate">
                                {entry.quantityPerOrder}× {pkg?.name?.split(' ')[0] || 'Item'}
                              </span>
                              <span className="font-semibold text-slate-800">
                                ₹{lineCost.toFixed(2)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="bg-emerald-50 px-3.5 py-2 flex items-center justify-between text-xs font-bold text-emerald-800 tabular-nums">
                        <span>Total Cost / Order:</span>
                        <span>₹{Number(recipe.totalPackagingCostPerOrder || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: PACKING RECIPES */}
      {activeTab === 'recipes' && (
        <section className="space-y-4">
          {filteredRecipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-900">No packing recipes yet</h3>
              <p className="mt-1 text-sm text-slate-500">
                Build a recipe for Meesho, Flipkart, or Amazon to auto-deduct exact packaging
                consumables when orders dispatch.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingRecipe(null);
                  setRecipeModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> Create Packing Recipe
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredRecipes.map((recipe) => (
                <div
                  key={recipe._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <PlatformBadge platform={recipe.platform} />
                          {recipe.isDefaultForPlatform && (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Default
                            </span>
                          )}
                        </div>
                        <h4 className="mt-2.5 text-base font-bold text-slate-900">{recipe.name}</h4>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecipe(recipe);
                            setRecipeModalOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipe(recipe)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-1 text-xs tabular-nums">
                      {(recipe.items || []).map((entry, idx) => {
                        const pkg = entry.packagingItem;
                        const lineCost =
                          (Number(pkg?.costPerUnit) || 0) * (Number(entry.quantityPerOrder) || 0);
                        return (
                          <li
                            key={pkg?._id || idx}
                            className="flex items-center justify-between py-2.5 gap-2"
                          >
                            <span className="text-slate-700 font-medium truncate">
                              {entry.quantityPerOrder} {pkg?.unit || 'pcs'} × {pkg?.name || 'Item'}
                            </span>
                            <span className="font-semibold text-slate-900 shrink-0">
                              ₹{lineCost.toFixed(2)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                      Total Packing Cost / Order
                    </span>
                    <span className="text-lg font-bold text-emerald-700 tabular-nums">
                      ₹{Number(recipe.totalPackagingCostPerOrder || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: STOCK HISTORY AUDIT LOG */}
      {activeTab === 'history' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">Stock Movement Audit Log</h3>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredMovements.length} entries
            </span>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No stock movements logged yet.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs">
                  <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-4 py-3">Item / Design</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Note</th>
                      <th className="px-4 py-3 text-right">Change</th>
                      <th className="px-5 py-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {filteredMovements.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 text-slate-500 whitespace-nowrap">
                          {fmtDate(m.activityDate || m.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{m.itemName}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {m.changeType}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {m.sizeBreakdown || m.note || '—'}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                            m.delta > 0
                              ? 'text-emerald-600'
                              : m.delta < 0
                                ? 'text-rose-600'
                                : 'text-amber-600'
                          }`}
                        >
                          {m.delta > 0 ? `+${m.delta}` : m.delta}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                          {m.balanceAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stock History Cards */}
              <div className="divide-y divide-slate-100 md:hidden tabular-nums">
                {filteredMovements.map((m) => (
                  <div key={m._id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{m.itemName}</p>
                        <p className="text-[11px] text-slate-500">
                          {fmtDate(m.activityDate || m.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-bold ${
                          m.delta > 0
                            ? 'text-emerald-600'
                            : m.delta < 0
                              ? 'text-rose-600'
                              : 'text-amber-600'
                        }`}
                      >
                        {m.delta > 0 ? `+${m.delta}` : m.delta}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {m.changeType}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700">
                        Balance: {m.balanceAfter}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {m.sizeBreakdown || m.note || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </>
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
