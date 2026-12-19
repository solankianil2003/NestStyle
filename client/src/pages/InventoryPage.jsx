import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  IndianRupee,
  Loader2,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Shirt,
  Trash2,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import PlatformBadge, { MarketplaceLogo } from '../components/ui/PlatformBadge';
import { getPlatformButtonTone } from '../lib/platformStyles';
import ProductThumb from '../components/ui/ProductThumb';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ProductModal from '../components/inventory/ProductModal';
import AddLotModal from '../components/inventory/AddLotModal';
import PackagingModal from '../components/inventory/PackagingModal';
import StockAdjustModal from '../components/inventory/StockAdjustModal';
import RecipeModal from '../components/inventory/RecipeModal';
import SkuPrintModal from '../components/inventory/SkuPrintModal';
import MuiSelectField, { MuiMenuItem } from '../components/ui/MuiSelectField';

const TABS = [
  { id: 'products', labelKey: 'inventory.tabProducts' },
  { id: 'packaging', labelKey: 'inventory.tabPackaging' },
  { id: 'recipes', labelKey: 'inventory.tabRecipes' },
  { id: 'history', labelKey: 'inventory.tabHistory' },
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

const SIZE_ORDER = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '3XL',
  '4XL',
  '5XL',
  '26',
  '28',
  '30',
  '32',
  '34',
  '36',
  '38',
  '40',
  '42',
  '44',
  'Free Size',
];

function sortSizeKeys(keys) {
  return [...keys].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

const COLOR_DOT_MAP = [
  { match: 'black', hex: '#0F172A', border: 'border-slate-400' },
  { match: 'charcoal', hex: '#334155', border: 'border-slate-400' },
  { match: 'grey', hex: '#64748B', border: 'border-slate-300' },
  { match: 'gray', hex: '#64748B', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-300' },
  { match: 'blue', hex: '#2563EB', border: 'border-blue-300' },
  { match: 'olive', hex: '#3F6212', border: 'border-lime-200' },
  { match: 'green', hex: '#15803D', border: 'border-emerald-200' },
  { match: 'maroon', hex: '#7F1D1D', border: 'border-rose-200' },
  { match: 'red', hex: '#DC2626', border: 'border-red-200' },
  { match: 'white', hex: '#F8FAFC', border: 'border-slate-300' },
  { match: 'beige', hex: '#D6C7B2', border: 'border-amber-200' },
  { match: 'brown', hex: '#78350F', border: 'border-amber-300' },
  { match: 'pink', hex: '#EC4899', border: 'border-pink-200' },
  { match: 'purple', hex: '#7C3AED', border: 'border-violet-200' },
];

function getColorDot(colorName = '') {
  const lower = String(colorName).toLowerCase();
  return (
    COLOR_DOT_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#059669',
      border: 'border-emerald-200',
    }
  );
}

function getLedgerActivityLabel(row, t, tEnum, overrideQty = null) {
  const qty = overrideQty !== null ? overrideQty : Number(row.qty ?? Math.abs(row.stockDelta || 0));
  switch (row.activityType) {
    case 'LOT_INWARD':
      return t('inventory.ledgerActivityLotInward');
    case 'DAILY_ORDERS':
      return t('inventory.ledgerActivityDailyOrders', {
        platform: tEnum('platform', row.platform || 'Offline/Other'),
        count: qty,
      });
    case 'RTO_RETURN':
      return t('inventory.ledgerActivityRto', { count: qty });
    case 'CUSTOMER_RETURN':
      return t('inventory.ledgerActivityCustomerReturn', { count: qty });
    case 'RESTOCK':
      return t('inventory.ledgerActivityRestock');
    case 'MANUAL_ADJUST':
      return t('inventory.ledgerActivityManualAdjust');
    case 'WASTAGE_DAMAGE':
      return t('inventory.ledgerActivityWastage');
    default:
      if (row.type === 'LOT_INWARD') return t('inventory.ledgerActivityLotInward');
      return row.activity;
  }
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
  const { t, tEnum } = useLanguage();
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
  const pillLabel = isLow
    ? t('inventory.healthLow')
    : isNear
      ? t('inventory.healthAlert')
      : t('inventory.healthHealthy');

  return (
    <div className="inline-flex items-center justify-end gap-2.5 tabular-nums">
      <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-bold text-slate-900">
        {qty} {tEnum('unit', unit)}
      </span>
      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${pillCls}`}>
        {pillLabel}
      </span>
    </div>
  );
}

export default function InventoryPage() {
  const { canEditWorkspace } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();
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
  const [selectedColorsByProduct, setSelectedColorsByProduct] = useState({});
  const [expandedLedgers, setExpandedLedgers] = useState({});
  const [printingProduct, setPrintingProduct] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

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
      showError(extractApiError(err, t('inventory.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [showError, t]);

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
      showSuccess(t('inventory.toastDesignUpdated'));
    } else {
      await api.post('/api/products', payload);
      showSuccess(t('inventory.toastDesignAdded'));
    }
    await loadAllInventory();
  };

  const handleSaveLot = async (productId, payload) => {
    const { expenseEntry, ...lotPayload } = payload;
    await api.post(`/api/products/${productId}/lots`, lotPayload);
    if (expenseEntry && Number(expenseEntry.amount) > 0) {
      await api.post('/api/expenses', expenseEntry);
      showSuccess(t('inventory.toastLotAndBillAdded'));
    } else {
      showSuccess(t('inventory.toastLotAdded'));
    }
    await loadAllInventory();
  };

  const handleDeleteProduct = (product) => {
    setConfirmState({
      type: 'product',
      item: product,
      message: t('inventory.confirmDeleteProduct', { title: product.title }),
    });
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
        ADD_TO_STOCK: t('inventory.toastQcRestocked'),
        WASHED_ADD_TO_STOCK: t('inventory.toastQcWashed'),
        MOVE_TO_WASH: t('inventory.toastQcMoveWash'),
        MARK_DAMAGED: t('inventory.toastQcDamaged'),
      };
      showSuccess(labelMap[action] || t('inventory.toastQcRestocked'));
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, t('inventory.resolveQcFailed')));
    } finally {
      setResolvingKey('');
    }
  };

  const handleSavePackaging = async (payload, itemId) => {
    if (itemId) {
      await api.put(`/api/packaging/${itemId}`, payload);
      showSuccess(t('inventory.toastPkgUpdated'));
    } else {
      await api.post('/api/packaging', payload);
      showSuccess(t('inventory.toastPkgAdded'));
    }
    await loadAllInventory();
  };

  const handleStarterKit = async () => {
    setStarterLoading(true);
    try {
      const { data } = await api.post('/api/packaging/starter-kit');
      if (data.addedCount > 0) {
        showSuccess(t('inventory.toastStarterAdded', { count: data.addedCount }));
      } else {
        showSuccess(t('inventory.toastStarterExists'));
      }
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, t('inventory.starterFailed')));
    } finally {
      setStarterLoading(false);
    }
  };

  const handleAutoSetupKits = async () => {
    setStarterLoading(true);
    try {
      const { data } = await api.post('/api/packaging/auto-kits');
      if ((data.addedKitsCount || 0) > 0 || (data.addedItemsCount || 0) > 0) {
        showSuccess(
          t('inventory.toastAutoKitsCreated', {
            items: data.addedItemsCount || 0,
            kits: data.addedKitsCount || 0,
          })
        );
      } else {
        showSuccess(t('inventory.toastAutoKitsExist'));
      }
      await loadAllInventory();
    } catch (err) {
      showError(extractApiError(err, t('inventory.starterFailed')));
    } finally {
      setStarterLoading(false);
    }
  };

  const handleDeletePackaging = (item) => {
    setConfirmState({
      type: 'packaging',
      item,
      message: t('inventory.confirmDeletePkg', { name: item.name }),
    });
  };

  const handleConfirmStockAdjust = async ({
    context,
    qty,
    costValue,
    reason,
    alsoLogExpense,
    paymentMode,
  }) => {
    if (context.mode === 'pkg-bundle') {
      await api.patch(`/api/packaging/${context.item._id}/stock`, {
        bundleQty: qty,
        bundleCost: costValue || 0,
        note: reason,
      });
      if (alsoLogExpense && Number(costValue) > 0) {
        await api.post('/api/expenses', {
          title: `${context.item.name} (${qty} ${context.item.unit})`,
          category: 'Packaging Purchase',
          platform: context.item.platform || 'All',
          amount: Number(costValue),
          paymentMode: paymentMode || 'UPI',
          notes: reason || '',
        });
        showSuccess(
          t('inventory.toastBundleAndBillAdded', {
            qty,
            unit: tEnum('unit', context.item.unit),
            name: context.item.name,
          })
        );
      } else {
        showSuccess(
          t('inventory.toastBundleAdded', {
            qty,
            unit: tEnum('unit', context.item.unit),
            name: context.item.name,
          })
        );
      }
    } else if (context.mode === 'pkg-wastage') {
      await api.patch(`/api/packaging/${context.item._id}/stock`, {
        delta: -qty,
        changeType: 'Wastage/Damage',
        reason: reason || 'Packaging wastage / damage',
      });
      showSuccess(
        t('inventory.toastWastageLogged', {
          qty,
          unit: tEnum('unit', context.item.unit),
          name: context.item.name,
        })
      );
    } else if (context.mode === 'variant-restock' && context.product && context.variant) {
      await api.patch(`/api/products/${context.product._id}/variants/${context.variant._id}/stock`, {
        delta: qty,
        unitCost: costValue,
        changeType: 'Restock',
        reason: reason || 'Quick variant restock',
      });
      showSuccess(
        t('inventory.toastVariantRestocked', {
          qty,
          color: context.variant.color,
          size: context.variant.size,
        })
      );
    } else if (context.mode === 'variant-adjust' && context.product && context.variant) {
      await api.patch(`/api/products/${context.product._id}/variants/${context.variant._id}/stock`, {
        delta: -qty,
        changeType: 'Manual Adjustment',
        reason: reason || 'Quick stock deduction / adjustment',
      });
      showSuccess(
        t('inventory.toastVariantAdjusted', {
          qty,
          color: context.variant.color,
          size: context.variant.size,
        })
      );
    }
    await loadAllInventory();
  };

  const handleSaveRecipe = async (payload, recipeId) => {
    if (recipeId) {
      await api.put(`/api/packing-recipes/${recipeId}`, payload);
      showSuccess(t('inventory.toastRecipeUpdated'));
    } else {
      await api.post('/api/packing-recipes', payload);
      showSuccess(t('inventory.toastRecipeAdded'));
    }
    await loadAllInventory();
  };

  const handleDeleteRecipe = (recipe) => {
    setConfirmState({
      type: 'recipe',
      item: recipe,
      message: t('inventory.confirmDeleteRecipe', { name: recipe.name }),
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      if (confirmState.type === 'product') {
        await api.delete(`/api/products/${confirmState.item._id}`);
        showSuccess(t('inventory.toastDeleted', { title: confirmState.item.title }));
      } else if (confirmState.type === 'packaging') {
        await api.delete(`/api/packaging/${confirmState.item._id}`);
        showSuccess(t('inventory.toastPkgDeleted'));
      } else if (confirmState.type === 'recipe') {
        await api.delete(`/api/packing-recipes/${confirmState.item._id}`);
        showSuccess(t('inventory.toastRecipeDeleted'));
      }
      setConfirmState(null);
      await loadAllInventory();
    } catch (err) {
      const fallbackMap = {
        product: t('inventory.deleteProductFailed'),
        packaging: t('inventory.deletePkgFailed'),
        recipe: t('inventory.deleteRecipeFailed'),
      };
      showError(extractApiError(err, fallbackMap[confirmState.type] || t('common.delete')));
    } finally {
      setConfirmLoading(false);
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
          {t('inventory.loading')}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === 'packaging' ? t('inventory.titlePackaging') : t('inventory.titleLedger')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {activeTab === 'packaging' ? t('inventory.subPackaging') : t('inventory.subLedger')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditWorkspace && activeTab === 'packaging' && (
            <>
              <button
                type="button"
                onClick={handleStarterKit}
                disabled={starterLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                {starterLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <PackagePlus className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                )}
                {t('inventory.addReadyPackingList')}
              </button>
              <button
                type="button"
                onClick={handleAutoSetupKits}
                disabled={starterLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                <Package className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                {t('inventory.autoSetupKitsBtn')}
              </button>
            </>
          )}
          {canEditWorkspace && activeTab === 'recipes' && (
            <button
              type="button"
              onClick={handleAutoSetupKits}
              disabled={starterLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {starterLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <PackagePlus className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              )}
              {t('inventory.autoSetupKitsBtn')}
            </button>
          )}

          {canEditWorkspace && activeTab === 'products' && products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Plus className="h-3.5 w-3.5 text-slate-500 shrink-0" /> {t('inventory.newDesign')}
            </button>
          )}

          {(canEditWorkspace || activeTab === 'history') && (
            <button
              type="button"
              onClick={handlePrimaryToolbarAction}
              className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-sm shadow-sky-600/20 hover:brightness-105 transition-all"
            >
              <Plus className="h-4 w-4 shrink-0" />
              {activeTab === 'products'
                ? t('inventory.addNewStock')
                : activeTab === 'packaging'
                  ? t('inventory.addPackItem')
                  : activeTab === 'recipes'
                    ? t('inventory.newRecipe')
                    : t('inventory.refreshLog')}
            </button>
          )}
        </div>
      </section>

      {activeTab === 'packaging' ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.totalPackItems')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {totalPackUnits.toLocaleString('en-IN')} {t('common.pcs')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t('inventory.itemsTracked', { count: packagingSummary.totalItems })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">{t('inventory.packValue')}</p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
                <IndianRupee className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(packagingSummary.totalStockValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('inventory.weightedAvgCost')}</p>
          </div>

          <div className="sd-card-hover sd-stagger-3 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.avgPackCostOrder')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
              ₹{avgPackCostPerOrder.toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t('inventory.acrossRecipes', { count: recipes.length })}
            </p>
          </div>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-rose-200/70 bg-gradient-to-br from-rose-50/55 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.lowStockAlerts')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-100/80 text-rose-700">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <p
                className={`text-2xl font-bold tabular-nums ${
                  packagingSummary.lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {t('inventory.itemsCount', { count: packagingSummary.lowStockCount })}
              </p>
              {packagingSummary.lowStockCount > 0 && (
                <span className="text-[11px] font-semibold text-rose-700">
                  · {t('inventory.reorderSoon')}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {packagingSummary.lowStockCount > 0
                ? t('inventory.actionRequired')
                : t('inventory.allSuppliesStocked')}
            </p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sd-card-hover sd-stagger-1 rounded-2xl border border-sky-200/75 bg-gradient-to-br from-sky-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.sellableStock')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-100/80 text-sky-700">
                <Shirt className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {productSummary.totalGarmentUnits.toLocaleString('en-IN')} {t('common.pcs')}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('inventory.readyToShip')}</p>
          </div>

          <div className="sd-card-hover sd-stagger-2 rounded-2xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.purchaseStockValue')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200/80 bg-indigo-100/80 text-indigo-700">
                <IndianRupee className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(productSummary.totalGarmentValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t('inventory.wholesaleCostOnly')}</p>
          </div>

          <Link
            to="/return-qc"
            className="sd-card-hover sd-stagger-3 rounded-2xl border border-amber-200/75 bg-gradient-to-br from-amber-50/65 via-white to-white p-5 hover:border-amber-300 block"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.returnsToCheckWash')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-100/80 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <p
                className={`text-2xl font-bold tabular-nums ${
                  returnHoldSummary.activeHoldQty > 0 ? 'text-amber-600' : 'text-slate-900'
                }`}
              >
                {returnHoldSummary.activeHoldQty} {t('common.pcs')}
              </p>
              {returnHoldSummary.activeHoldQty > 0 && (
                <span className="text-[11px] font-semibold text-amber-700">
                  · {t('inventory.awaitingCheck')}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('inventory.qcBreakdown', {
                pending: returnHoldSummary.pendingQcQty,
                wash: returnHoldSummary.washHoldQty,
              })}
            </p>
          </Link>

          <div className="sd-card-hover sd-stagger-4 rounded-2xl border border-emerald-200/75 bg-gradient-to-br from-emerald-50/65 via-white to-white p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-600">
                {t('inventory.packingStockValue')}
              </p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtINR(packagingSummary.totalStockValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t('inventory.packItemsCount', {
                count: totalPackUnits.toLocaleString('en-IN'),
              })}
            </p>
          </div>
        </section>
      )}

      <p className="rounded-xl border border-sky-200/75 bg-sky-50/70 px-3.5 py-2 text-xs font-medium text-sky-900">
        {t('inventory.beginnerTipBanner')}
      </p>

      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-2.5">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`sd-btn-press rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'packaging' && (
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {PACKAGING_PLATFORMS.map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPkgPlatformFilter(plat)}
                  className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${getPlatformButtonTone(plat, pkgPlatformFilter === plat)}`}
                >
                  <MarketplaceLogo platform={plat} size="xs" />
                  <span>{tEnum('platform', plat)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="relative flex-1 sm:w-64 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'packaging'
                  ? t('inventory.searchPackPlaceholder')
                  : t('inventory.searchDesignPlaceholder')
              }
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {activeTab === 'products' && (
        <section className="space-y-5">
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600">
                <Shirt className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {t('inventory.noDesignsTitle')}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                {t('inventory.noDesignsSub')}
              </p>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setProductModalOpen(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" /> {t('inventory.addFirstDesign')}
                </button>
              )}
            </div>
          ) : (
            filteredProducts.map((product) => {
              const firstVar = product.variants?.[0];
              const wholesaleCost = Number(firstVar?.costPrice) || 0;
              const sizeStock = product.sizeStock || {};
              const displayedSizes = sortSizeKeys(Object.keys(sizeStock));

              const colorStocks =
                Array.isArray(product.colorStocks) && product.colorStocks.length > 0
                  ? product.colorStocks
                  : [];
              const selectedColor = selectedColorsByProduct[product._id] || 'ALL';
              const activeColorFilter = colorStocks.some((c) => c.color === selectedColor)
                ? selectedColor
                : 'ALL';

              const rawLedger = product.ledger || [];
              const ledger =
                activeColorFilter === 'ALL'
                  ? rawLedger
                  : rawLedger.filter((row) =>
                      (row.colorBreakdown || []).some((cb) => cb.color === activeColorFilter)
                    );
              const visibleColorRows =
                activeColorFilter === 'ALL'
                  ? colorStocks
                  : colorStocks.filter((c) => c.color === activeColorFilter);
              const isLedgerOpen =
                Boolean(expandedLedgers[product._id]) || Boolean(searchQuery.trim());

              return (
                <div
                  key={product._id}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500" />
                  <div className="flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/70 via-white to-sky-50/35 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ProductThumb
                        imageUrl={product.imageUrl}
                        title={product.title}
                        subtitle={`${product.brand || ''}${product.category ? ` · ${product.category}` : ''}`}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 truncate tracking-tight">
                            {product.title}
                          </h3>
                          <span className="rounded-md border border-indigo-100 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                            {product.brand}
                            {product.category ? ` · ${product.category}` : ''}
                            {` · ${Number(product.gstPct ?? 5)}% GST`}
                          </span>
                          {product.activeHoldCount > 0 && (
                            <Link
                              to="/return-qc"
                              className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums hover:bg-amber-100/70 transition-colors"
                            >
                              {t('inventory.inQcHold', { count: product.activeHoldCount })}
                            </Link>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          {product.supplierName || t('inventory.directLot')} ·{' '}
                          {t('inventory.wholesaleCostLabel')}{' '}
                          <strong className="text-slate-800">
                            {fmtINR(wholesaleCost)}/{t('common.pc')}
                          </strong>
                          {Number(product.extraTagPackingCost) > 0 && (
                            <span className="text-slate-600 font-medium">
                              {' '}
                              · {t('inventory.tagPackLabel', { cost: product.extraTagPackingCost })} (
                              {t('inventory.readyCostShort', {
                                cost: fmtINR(
                                  wholesaleCost + (Number(product.extraTagPackingCost) || 0)
                                ),
                              })}
                              )
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPrintingProduct(product)}
                        className="sd-btn-press inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/75 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition-colors"
                      >
                        <Printer className="h-3.5 w-3.5 text-indigo-600" /> {t('inventory.printSkuLabelsBtn')}
                      </button>

                      {canEditWorkspace && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setLotInitialProductId(product._id);
                              setAddLotModalOpen(true);
                            }}
                            className="sd-btn-press inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5 text-emerald-600" /> {t('inventory.addLotBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(product);
                              setProductModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-sky-600" /> {t('common.edit')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(product)}
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 space-y-2.5 tabular-nums">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                        {t('inventory.colorWiseStockLabel')}
                      </span>

                      {colorStocks.length > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedColorsByProduct((prev) => ({
                                ...prev,
                                [product._id]: 'ALL',
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              activeColorFilter === 'ALL'
                                ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {t('inventory.allColorsOption')} ({product.totalStock} {t('common.pcs')})
                          </button>

                          {colorStocks.map((cs) => {
                            const dot = getColorDot(cs.color);
                            const isSelected = activeColorFilter === cs.color;
                            return (
                              <button
                                key={cs.color}
                                type="button"
                                onClick={() =>
                                  setSelectedColorsByProduct((prev) => ({
                                    ...prev,
                                    [product._id]: isSelected ? 'ALL' : cs.color,
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                  isSelected
                                    ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'
                                }`}
                              >
                                <span
                                  className={`h-2.5 w-2.5 rounded-full border ${dot.border}`}
                                  style={{ backgroundColor: dot.hex }}
                                />
                                {cs.color} ({cs.totalStock} {t('common.pcs')})
                              </button>
                            );
                          })}
                        </>
                      ) : (
                        displayedSizes.map((sz) => {
                          const qty = Number(sizeStock[sz]) || 0;
                          const szLabel = sz === 'Free Size' ? t('common.freeSize') : sz;
                          return (
                            <span
                              key={sz}
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs"
                            >
                              {szLabel}: {qty} {t('common.pcs')}
                            </span>
                          );
                        })
                      )}
                    </div>

                    {visibleColorRows.length > 0 && (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {visibleColorRows.map((cs) => {
                          const dot = getColorDot(cs.color);
                          const colSizesToShow = sortSizeKeys(Object.keys(cs.sizes || {}));
                          return (
                            <div
                              key={cs.color}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs"
                            >
                              <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                                <span
                                  className={`h-2.5 w-2.5 rounded-full border ${dot.border}`}
                                  style={{ backgroundColor: dot.hex }}
                                />
                                {cs.color}
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                  {cs.totalStock} {t('common.pcs')}
                                </span>
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600">
                                {colSizesToShow.map((sz) => {
                                  const qty = Number(cs.sizes?.[sz]) || 0;
                                  const szLabel = sz === 'Free Size' ? t('common.freeShort') : sz;
                                  const matchedVar =
                                    product.variants?.find(
                                      (v) =>
                                        String(v.color || '').trim().toLowerCase() ===
                                          String(cs.color || '').trim().toLowerCase() &&
                                        String(v.size || '').trim().toUpperCase() ===
                                          String(sz).trim().toUpperCase()
                                    ) || null;
                                  const threshold = Number(matchedVar?.lowStockThreshold ?? 5);
                                  const isOut = qty <= 0;
                                  const isLow = qty > 0 && qty <= threshold;
                                  const chipCls = isOut
                                    ? 'border border-rose-200 bg-rose-50 text-rose-700 font-bold hover:bg-rose-100'
                                    : isLow
                                      ? 'border border-amber-200 bg-amber-50 text-amber-800 font-bold hover:bg-amber-100'
                                      : 'border border-transparent bg-slate-100 text-slate-800 font-semibold hover:border-emerald-300 hover:bg-emerald-50';

                                  if (!matchedVar || !canEditWorkspace) {
                                    return (
                                      <span key={sz} className={`rounded-md px-1.5 py-0.5 ${chipCls}`}>
                                        {szLabel}: {isOut ? `0 (${t('inventory.outBadge')})` : qty}
                                      </span>
                                    );
                                  }

                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      onClick={() =>
                                        setAdjustContext({
                                          mode: isOut ? 'variant-restock' : 'variant-adjust',
                                          product,
                                          variant: matchedVar,
                                        })
                                      }
                                      title={t('inventory.clickToAdjustHint')}
                                      className={`rounded-md px-1.5 py-0.5 transition-colors cursor-pointer ${chipCls}`}
                                    >
                                      {szLabel}: {isOut ? `0 (${t('inventory.outBadge')})` : qty}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedLedgers((prev) => ({
                          ...prev,
                          [product._id]: !isLedgerOpen,
                        }))
                      }
                      className="flex w-full items-center justify-between gap-2 py-1 text-left group"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-slate-950">
                          {t('inventory.dateLedgerTitle')}
                        </h4>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600 tabular-nums">
                          {ledger.length}
                        </span>
                        <span className="hidden sm:inline text-xs text-slate-400 truncate">
                          {t('inventory.dateLedgerSub')}
                        </span>
                      </div>
                      {isLedgerOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isLedgerOpen && (
                      <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                        {ledger.length === 0 ? (
                          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                            {t('inventory.noLedgerActivity')}
                          </p>
                        ) : (
                          <>
                        <div className="hidden md:block overflow-x-auto">
                          <table className="min-w-full divide-y divide-slate-100 text-xs">
                            <thead>
                              <tr className="border-b border-slate-200/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                <th className="py-2.5 pr-4">{t('inventory.colDate')}</th>
                                <th className="px-4 py-2.5">{t('inventory.colActivity')}</th>
                                <th className="px-4 py-2.5">{t('inventory.colSizeBreakdown')}</th>
                                <th className="px-4 py-2.5">{t('inventory.colStockChange')}</th>
                                <th className="px-4 py-2.5">{t('inventory.colBalanceLeft')}</th>
                                <th className="pl-4 py-2.5 text-right">{t('inventory.colQcAction')}</th>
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

                                const matchedCb =
                                  activeColorFilter !== 'ALL'
                                    ? (row.colorBreakdown || []).find(
                                        (cb) => cb.color === activeColorFilter
                                      )
                                    : null;
                                const displayDelta = matchedCb ? matchedCb.delta : row.stockDelta;
                                const displayQty = matchedCb
                                  ? matchedCb.qty || Math.abs(matchedCb.delta || 0)
                                  : null;
                                const displayColorRows = matchedCb
                                  ? [matchedCb]
                                  : row.colorBreakdown || [];
                                const displayBalance = matchedCb
                                  ? matchedCb.balanceAfter ??
                                    row.balanceAfterByColor?.[activeColorFilter] ??
                                    row.balanceLeft
                                  : row.balanceLeft;
                                const activityText = getLedgerActivityLabel(
                                  row,
                                  t,
                                  tEnum,
                                  displayQty
                                );

                                return (
                                  <tr key={row.id} className="hover:bg-slate-50/70">
                                    <td className="py-3 pr-4 font-medium text-slate-700 whitespace-nowrap">
                                      {fmtDate(row.date)}
                                    </td>

                                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-800">
                                      {activityText}
                                    </td>

                                    <td className="px-4 py-3 text-slate-600 font-medium">
                                      {displayColorRows.length > 0 ? (
                                        <div className="space-y-1">
                                          {displayColorRows.map((cb) => {
                                            const dot = getColorDot(cb.color);
                                            return (
                                              <div
                                                key={cb.color}
                                                className="flex items-center gap-1.5"
                                              >
                                                {cb.color !== 'Default' && (
                                                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800 shrink-0">
                                                    <span
                                                      className={`h-2 w-2 rounded-full border ${dot.border}`}
                                                      style={{ backgroundColor: dot.hex }}
                                                    />
                                                    {cb.color}
                                                  </span>
                                                )}
                                                <span>{cb.sizeBreakdown || '—'}</span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        row.sizeBreakdown || '—'
                                      )}
                                    </td>

                                    <td className="px-4 py-3 font-bold whitespace-nowrap">
                                      {isHoldActive ? (
                                        <span className="text-amber-600">
                                          {row.qcStatus === 'Needs Wash'
                                            ? t('inventory.washHoldZeroAdded')
                                            : t('inventory.qcHoldZeroAdded')}
                                        </span>
                                      ) : isReturn && row.qcStatus === 'Damaged' ? (
                                        <span className="text-rose-600">
                                          {t('inventory.damagedZeroAdded')}
                                        </span>
                                      ) : displayDelta > 0 ? (
                                        <span className="text-emerald-600">
                                          +{displayDelta} {t('common.pcs')}
                                        </span>
                                      ) : displayDelta < 0 ? (
                                        <span className="text-rose-600">
                                          {displayDelta} {t('common.pcs')}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">0 {t('common.pcs')}</span>
                                      )}
                                    </td>

                                    <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                                      <span>
                                        {displayBalance} {t('common.pcs')}
                                      </span>
                                      {matchedCb && (
                                        <span className="block text-[10.5px] font-medium text-slate-400">
                                          {t('inventory.totalBalanceSub', { qty: row.balanceLeft })}
                                        </span>
                                      )}
                                    </td>

                                    <td className="pl-4 py-3 text-right whitespace-nowrap">
                                      {isInward && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          <CheckCircle2 className="h-3 w-3" />{' '}
                                          {t('inventory.verifiedBill')}
                                        </span>
                                      )}

                                      {isDispatch && (
                                        <span className="text-slate-500 font-medium">
                                          {t('inventory.autoDeducted')}
                                        </span>
                                      )}

                                      {isHoldActive && (
                                        canEditWorkspace ? (
                                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                                                ? t('inventory.washedAndAdd')
                                                : t('inventory.addToStock')}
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
                                                {t('inventory.washHold')}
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
                                              {t('inventory.damagedBtn')}
                                            </button>
                                          </div>
                                        ) : (
                                          <span className="text-amber-700 font-medium">
                                            {t('workspace.readOnlyShort')}
                                          </span>
                                        )
                                      )}

                                      {row.type === 'STOCK_ADJUST' && (
                                        <span className="text-slate-500 font-medium">
                                          {tEnum('changeType', row.qcStatus)}
                                        </span>
                                      )}

                                      {isReturn && row.qcStatus === 'Restocked' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          <Check className="h-3 w-3" />{' '}
                                          {t('inventory.restockedBadge')}
                                        </span>
                                      )}

                                      {isReturn && row.qcStatus === 'Damaged' && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                          <X className="h-3 w-3" />{' '}
                                          {t('inventory.damagedLossBadge')}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="space-y-2.5 md:hidden">
                          {ledger.map((row) => {
                            const isReturn = row.type === 'RETURN_HOLD';
                            const isHoldActive =
                              isReturn &&
                              (row.qcStatus === 'Pending QC' || row.qcStatus === 'Needs Wash');
                            const matchedCb =
                              activeColorFilter !== 'ALL'
                                ? (row.colorBreakdown || []).find(
                                    (cb) => cb.color === activeColorFilter
                                  )
                                : null;
                            const displayQty = matchedCb
                              ? matchedCb.qty || Math.abs(matchedCb.delta || 0)
                              : null;
                            const displayColorRows = matchedCb
                              ? [matchedCb]
                              : row.colorBreakdown || [];
                            const displayBalance = matchedCb
                              ? matchedCb.balanceAfter ??
                                row.balanceAfterByColor?.[activeColorFilter] ??
                                row.balanceLeft
                              : row.balanceLeft;
                            const activityText = getLedgerActivityLabel(row, t, tEnum, displayQty);

                            return (
                              <div
                                key={row.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2 tabular-nums"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {fmtDate(row.date)}
                                  </span>
                                  <span className="text-slate-700 font-semibold text-right">
                                    {activityText}
                                  </span>
                                </div>
                                <div className="flex items-start justify-between gap-2 text-slate-500">
                                  <div className="space-y-1">
                                    {displayColorRows.length > 0 ? (
                                      displayColorRows.map((cb) => {
                                        const dot = getColorDot(cb.color);
                                        return (
                                          <div
                                            key={cb.color}
                                            className="flex flex-wrap items-center gap-1.5"
                                          >
                                            {cb.color !== 'Default' && (
                                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-800">
                                                <span
                                                  className={`h-2 w-2 rounded-full border ${dot.border}`}
                                                  style={{ backgroundColor: dot.hex }}
                                                />
                                                {cb.color}
                                              </span>
                                            )}
                                            <span>{cb.sizeBreakdown || '—'}</span>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <span>{row.sizeBreakdown || '—'}</span>
                                    )}
                                  </div>
                                  <strong className="shrink-0 text-slate-900">
                                    {t('inventory.balShort', { qty: displayBalance })}
                                  </strong>
                                </div>
                                {canEditWorkspace && isHoldActive && (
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
                                      {row.qcStatus === 'Needs Wash'
                                        ? t('inventory.washedAndAdd')
                                        : t('inventory.addToStock')}
                                    </button>
                                    {row.qcStatus === 'Pending QC' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleResolveHoldIds(row.holdIds, 'MOVE_TO_WASH')
                                        }
                                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700"
                                      >
                                        {t('inventory.washHold')}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleResolveHoldIds(row.holdIds, 'MARK_DAMAGED')
                                      }
                                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                                    >
                                      {t('inventory.damagedBtn')}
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
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {activeTab === 'packaging' && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    {t('inventory.microPackTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('inventory.microPackSub')}
                  </p>
                </div>

                <div className="w-full sm:w-48">
                  <MuiSelectField
                    compact
                    surface="subtle"
                    value={pkgCategoryFilter}
                    onChange={(e) => setPkgCategoryFilter(e.target.value)}
                    ariaLabel={t('inventory.allCategories')}
                  >
                    {PACKAGING_CATEGORIES.map((cat) => (
                      <MuiMenuItem key={cat} value={cat}>
                        {cat === 'All'
                          ? t('inventory.allCategories')
                          : tEnum('packagingCategory', cat)}
                      </MuiMenuItem>
                    ))}
                  </MuiSelectField>
                </div>
              </div>

              {filteredPackaging.length === 0 ? (
                <div className="py-10 text-center">
                  <Package className="mx-auto h-10 w-10 text-slate-300" />
                  <h4 className="mt-3 text-sm font-bold text-slate-900">
                    {t('inventory.noPackagingTitle')}
                  </h4>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    {t('inventory.noPackagingSub')}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-3 hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 pr-3">{t('inventory.colItemCategory')}</th>
                          <th className="px-3 py-2.5">{t('inventory.colPlatform')}</th>
                          <th className="px-3 py-2.5 text-right">{t('inventory.colCostUnit')}</th>
                          <th className="px-3 py-2.5 text-right">{t('inventory.colStockLevel')}</th>
                          <th className="pl-3 py-2.5 text-right">{t('inventory.colActions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {filteredPackaging.map((item) => (
                          <tr key={item._id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-slate-900">{item.name}</p>
                              <p className="text-[11px] text-slate-500">
                                {tEnum('packagingCategory', item.category)}
                              </p>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <PlatformBadge platform={item.platform} />
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                ₹{Number(item.costPerUnit || 0).toFixed(2)} /{' '}
                                {tEnum('unit', item.unit)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {fmtINR((Number(item.currentStock) || 0) * (Number(item.costPerUnit) || 0))}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <StockHealthIndicator
                                stock={item.currentStock}
                                threshold={item.lowStockThreshold}
                                unit={item.unit}
                              />
                            </td>
                            <td className="pl-3 py-3 text-right whitespace-nowrap">
                              {canEditWorkspace ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setAdjustContext({ mode: 'pkg-bundle', item })}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                                  >
                                    <PackagePlus className="h-3 w-3 text-emerald-600" />{' '}
                                    {t('inventory.addBundleBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAdjustContext({ mode: 'pkg-wastage', item })}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700"
                                  >
                                    <Minus className="h-3 w-3" /> {t('inventory.wastageBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPackaging(item);
                                      setPackagingModalOpen(true);
                                    }}
                                    title={t('common.edit')}
                                    aria-label={t('common.edit')}
                                    className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePackaging(item)}
                                    title={t('common.delete')}
                                    aria-label={t('common.delete')}
                                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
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

                  <div className="mt-3 space-y-2.5 md:hidden tabular-nums">
                    {filteredPackaging.map((item) => (
                      <div
                        key={item._id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">{item.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {tEnum('packagingCategory', item.category)}
                            </p>
                          </div>
                          <PlatformBadge platform={item.platform} />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div>
                            <span className="font-semibold text-slate-900">
                              ₹{Number(item.costPerUnit || 0).toFixed(2)} / {tEnum('unit', item.unit)}
                            </span>
                            <span className="ml-2 text-[11px] text-slate-500">
                              ({fmtINR((Number(item.currentStock) || 0) * (Number(item.costPerUnit) || 0))})
                            </span>
                          </div>
                          <StockHealthIndicator
                            stock={item.currentStock}
                            threshold={item.lowStockThreshold}
                            unit={item.unit}
                          />
                        </div>

                        {canEditWorkspace && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setAdjustContext({ mode: 'pkg-bundle', item })}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                            >
                              <PackagePlus className="h-3.5 w-3.5 text-emerald-600" />{' '}
                              {t('inventory.addBundleBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAdjustContext({ mode: 'pkg-wastage', item })}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:text-amber-700"
                            >
                              <Minus className="h-3.5 w-3.5" /> {t('inventory.wastageBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPackaging(item);
                                setPackagingModalOpen(true);
                              }}
                              title={t('common.edit')}
                              aria-label={`${t('common.edit')} ${item.name}`}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePackaging(item)}
                              title={t('common.delete')}
                              aria-label={`${t('common.delete')} ${item.name}`}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    {t('inventory.recipesPanelTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('inventory.recipesPanelSub')}
                  </p>
                </div>
                {canEditWorkspace && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecipe(null);
                      setRecipeModalOpen(true);
                    }}
                    className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    {t('inventory.addRecipeShort')}
                  </button>
                )}
              </div>

              {recipes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-500">
                    {t('inventory.noRecipesPanelSub')}
                  </p>
                  {canEditWorkspace && (
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={handleAutoSetupKits}
                        disabled={starterLoading}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <PackagePlus className="h-3.5 w-3.5" /> {t('inventory.autoSetupKitsBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRecipe(null);
                          setRecipeModalOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Plus className="h-3.5 w-3.5" /> {t('inventory.createRecipeBtn')}
                      </button>
                    </div>
                  )}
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
                        {canEditWorkspace && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecipe(recipe);
                              setRecipeModalOpen(true);
                            }}
                            className="text-slate-400 hover:text-slate-700"
                            aria-label={t('common.edit')}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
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

                      <div className="border-t border-slate-100 bg-slate-50/90 px-3.5 py-2 flex items-center justify-between text-xs font-bold tabular-nums">
                        <span className="text-slate-600">{t('inventory.totalCostPerOrder')}</span>
                        <span className="text-emerald-700">₹{Number(recipe.totalPackagingCostPerOrder || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'recipes' && (
        <section className="space-y-4">
          {filteredRecipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                {t('inventory.noRecipesTitle')}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {t('inventory.noRecipesSub')}
              </p>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecipe(null);
                    setRecipeModalOpen(true);
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" /> {t('inventory.createPackingRecipeBtn')}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredRecipes.map((recipe) => (
                <div
                  key={recipe._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <PlatformBadge platform={recipe.platform} />
                          {recipe.isDefaultForPlatform && (
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {t('inventory.defaultBadge')}
                            </span>
                          )}
                        </div>
                        <h4 className="mt-2.5 text-base font-bold text-slate-900">{recipe.name}</h4>
                      </div>

                      {canEditWorkspace && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecipe(recipe);
                              setRecipeModalOpen(true);
                            }}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
                            aria-label={t('common.edit')}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecipe(recipe)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            aria-label={t('common.delete')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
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
                              {entry.quantityPerOrder} {tEnum('unit', pkg?.unit || 'pcs')} ×{' '}
                              {pkg?.name || 'Item'}
                            </span>
                            <span className="font-semibold text-slate-900 shrink-0">
                              ₹{lineCost.toFixed(2)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/90 px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {t('inventory.totalCostPerOrder')}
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

      {activeTab === 'history' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">{t('inventory.tabHistory')}</h3>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {filteredMovements.length}
            </span>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {t('inventory.noHistory')}
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs">
                  <thead className="border-b border-slate-200/80 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">{t('inventory.colDate')}</th>
                      <th className="px-4 py-3">{t('inventory.colItemDesign')}</th>
                      <th className="px-4 py-3">{t('inventory.colType')}</th>
                      <th className="px-4 py-3">{t('inventory.colNote')}</th>
                      <th className="px-4 py-3 text-right">{t('inventory.colChange')}</th>
                      <th className="px-5 py-3 text-right">{t('inventory.colBalance')}</th>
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
                            {tEnum('changeType', m.changeType)}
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
                        {tEnum('changeType', m.changeType)}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700">
                        {t('inventory.colBalance')}: {m.balanceAfter}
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

      <ProductModal
        isOpen={productModalOpen}
        initialProduct={editingProduct}
        defaultExtraCost={0}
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

      {printingProduct && (
        <SkuPrintModal
          product={printingProduct}
          onClose={() => setPrintingProduct(null)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        message={confirmState?.message}
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
