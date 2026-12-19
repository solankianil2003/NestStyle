import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import { MarketplaceLogo } from '../ui/PlatformBadge';
import ProductThumb from '../ui/ProductThumb';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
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

function sortVariantsBySize(variants = []) {
  return [...variants].sort((a, b) => {
    const sa = String(a.size || '').trim();
    const sb = String(b.size || '').trim();
    const ia = SIZE_ORDER.indexOf(sa);
    const ib = SIZE_ORDER.indexOf(sb);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = Number(sa);
    const nb = Number(sb);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return sa.localeCompare(sb);
  });
}

function getUniqueColors(prod) {
  if (!prod?.variants?.length) return [];
  const seen = [];
  const set = new Set();
  for (const v of prod.variants) {
    const c = String(v.color || 'Default').trim() || 'Default';
    if (!set.has(c)) {
      set.add(c);
      seen.push(c);
    }
  }
  return seen;
}

function getVariantsForColor(prod, color) {
  if (!prod?.variants?.length) return [];
  const target = String(color || '').trim().toLowerCase();
  return sortVariantsBySize(
    prod.variants.filter(
      (v) => (String(v.color || 'Default').trim() || 'Default').toLowerCase() === target
    )
  );
}

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function OrderModal({
  isOpen,
  initialMode = 'dispatch',
  products = [],
  recipes = [],
  packagingItems = [],
  onClose,
  onSaveDispatch,
  onSaveReturn,
}) {
  const { t, tEnum } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = useState(initialMode);
  const [platform, setPlatform] = useState('Meesho');
  const [entryDate, setEntryDate] = useState(today);
  const [notes, setNotes] = useState('');

  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [dispatchBlocks, setDispatchBlocks] = useState([]);

  const [returnType, setReturnType] = useState('RTO');
  const [penaltyFeePerUnit, setPenaltyFeePerUnit] = useState('0');
  const [showReturnPenalty, setShowReturnPenalty] = useState(false);
  const [returnRows, setReturnRows] = useState([]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p._id, p])),
    [products]
  );

  const platformRecipes = useMemo(
    () => recipes.filter((r) => r.platform === platform),
    [recipes, platform]
  );

  const platformPolybags = useMemo(() => {
    const polybags = (packagingItems || []).filter(
      (it) => it.category === 'Platform Polybag'
    );
    return [...polybags].sort((a, b) => {
      const aExact = a.platform === platform ? 0 : a.platform === 'All' ? 1 : 2;
      const bExact = b.platform === platform ? 0 : b.platform === 'All' ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return (Number(b.currentStock) || 0) - (Number(a.currentStock) || 0);
    });
  }, [packagingItems, platform]);

  const initListsRef = useRef({ products, recipes, packagingItems });
  initListsRef.current = { products, recipes, packagingItems };

  const pickDefaultRecipeId = (targetPlat) => {
    const platList = recipes.filter((r) => r.platform === targetPlat);
    const chosen = platList.find((r) => r.isDefaultForPlatform) || platList[0];
    if (chosen) return chosen._id;

    const polybags = (packagingItems || []).filter(
      (it) => it.category === 'Platform Polybag' && (Number(it.currentStock) || 0) > 0
    );
    const preferredBag =
      polybags.find((it) => it.platform === targetPlat) ||
      polybags.find((it) => it.platform === 'All') ||
      polybags[0];
    return preferredBag ? `pkg:${preferredBag._id}` : 'none';
  };

  useEffect(() => {
    if (!isOpen) return;
    const {
      products: latestProducts,
      recipes: latestRecipes,
      packagingItems: latestPackagingItems,
    } = initListsRef.current;

    const platList = latestRecipes.filter((r) => r.platform === 'Meesho');
    const chosenRecipe = platList.find((r) => r.isDefaultForPlatform) || platList[0];
    let defaultRecipe = chosenRecipe ? chosenRecipe._id : '';
    if (!defaultRecipe) {
      const polybags = (latestPackagingItems || []).filter(
        (it) => it.category === 'Platform Polybag' && (Number(it.currentStock) || 0) > 0
      );
      const preferredBag =
        polybags.find((it) => it.platform === 'Meesho') ||
        polybags.find((it) => it.platform === 'All') ||
        polybags[0];
      defaultRecipe = preferredBag ? `pkg:${preferredBag._id}` : 'none';
    }

    setError('');
    setNotes('');
    setMode(initialMode === 'return' ? 'return' : 'dispatch');
    setPlatform('Meesho');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setSelectedRecipeId(defaultRecipe);
    setReturnType('RTO');
    setPenaltyFeePerUnit('0');
    setShowReturnPenalty(false);

    const firstProd = latestProducts[0];
    const firstColors = getUniqueColors(firstProd);
    const firstColor = firstColors[0] || '';
    const firstVar = getVariantsForColor(firstProd, firstColor)[0] || firstProd?.variants?.[0];

    if (firstProd && firstVar) {
      setDispatchBlocks([
        {
          productId: firstProd._id,
          color: firstColor,
          payoutPerUnit: '',
          sizeQtys: {},
        },
      ]);
      setReturnRows([
        {
          productId: firstProd._id,
          color: firstColor,
          variantId: firstVar._id,
          qty: 1,
          initialCondition: 'Pending QC',
        },
      ]);
    } else {
      setDispatchBlocks([]);
      setReturnRows([]);
    }
  }, [isOpen, initialMode]);

  const activePolybag =
    typeof selectedRecipeId === 'string' && selectedRecipeId.startsWith('pkg:')
      ? packagingItems.find((it) => it._id === selectedRecipeId.slice(4)) || null
      : null;

  const activeRecipe =
    selectedRecipeId && selectedRecipeId !== 'none' && !activePolybag
      ? recipes.find((r) => r._id === selectedRecipeId) || null
      : null;

  const packCostPerOrder = activePolybag
    ? Number(activePolybag.costPerUnit) || 0
    : Number(activeRecipe?.totalPackagingCostPerOrder) || 0;

  const defaultPlatRecipe =
    platformRecipes.find((r) => r.isDefaultForPlatform) || platformRecipes[0] || null;
  const fallbackPlatBag =
    platformPolybags.find((it) => (Number(it.currentStock) || 0) > 0) || null;
  const defaultPackCostPerUnit = defaultPlatRecipe
    ? Number(defaultPlatRecipe.totalPackagingCostPerOrder) || 0
    : Number(fallbackPlatBag?.costPerUnit) || 0;

  const dispatchSummary = useMemo(() => {
    let totalUnits = 0;
    let garmentCost = 0;
    let expectedSettlement = 0;
    let gstAmount = 0;
    let hasStockShortage = false;

    for (const block of dispatchBlocks) {
      const prod = productMap.get(block.productId);
      const variants = getVariantsForColor(prod, block.color);
      const payoutUnit = Math.max(0, Number(block.payoutPerUnit) || 0);
      const gstPct = Number(prod?.gstPct ?? 5);

      const tagCost = Number(prod?.extraTagPackingCost) || 0;

      for (const v of variants) {
        const qty = Math.max(0, Number(block.sizeQtys?.[v._id]) || 0);
        if (qty <= 0) continue;
        if (qty > (Number(v.stock) || 0)) {
          hasStockShortage = true;
        }
        totalUnits += qty;
        garmentCost = round2(garmentCost + qty * ((Number(v.costPrice) || 0) + tagCost));
        if (payoutUnit > 0) {
          const lineSettle = round2(qty * payoutUnit);
          expectedSettlement = round2(expectedSettlement + lineSettle);
          if (gstPct > 0) {
            gstAmount = round2(gstAmount + (lineSettle * gstPct) / (100 + gstPct));
          }
        }
      }
    }

    const totalPackCost = round2(totalUnits * packCostPerOrder);
    const estProfit =
      expectedSettlement > 0
        ? round2(expectedSettlement - gstAmount - garmentCost - totalPackCost)
        : 0;

    return {
      totalUnits,
      garmentCost,
      totalPackCost,
      expectedSettlement,
      estProfit,
      hasStockShortage,
    };
  }, [dispatchBlocks, productMap, packCostPerOrder]);

  const returnSummary = useMemo(() => {
    let totalReturned = 0;
    let pendingQcQty = 0;
    let washQty = 0;
    let damagedQty = 0;
    let garmentLoss = 0;

    for (const row of returnRows) {
      const prod = productMap.get(row.productId);
      const v = prod?.variants?.find((x) => x._id === row.variantId);
      const retQty = Math.max(0, Number(row.qty) || 0);
      const unitLossCost = (Number(v?.costPrice) || 0) + (Number(prod?.extraTagPackingCost) || 0);
      totalReturned += retQty;

      if (row.initialCondition === 'Damaged') {
        damagedQty += retQty;
        garmentLoss = round2(garmentLoss + retQty * unitLossCost);
      } else if (row.initialCondition === 'Needs Wash') {
        washQty += retQty;
      } else {
        pendingQcQty += retQty;
      }
    }

    const packLoss = round2(totalReturned * defaultPackCostPerUnit);
    const penaltyTotal = round2(totalReturned * Math.max(0, Number(penaltyFeePerUnit) || 0));
    const totalLoss = round2(garmentLoss + packLoss + penaltyTotal);

    return {
      totalReturned,
      pendingQcQty,
      washQty,
      damagedQty,
      garmentLoss,
      packLoss,
      penaltyTotal,
      totalLoss,
    };
  }, [returnRows, productMap, defaultPackCostPerUnit, penaltyFeePerUnit]);

  if (!isOpen) return null;

  const handlePlatformChange = (nextPlat) => {
    setPlatform(nextPlat);
    setSelectedRecipeId(pickDefaultRecipeId(nextPlat));
  };

  const handleReturnTypeChange = (nextType) => {
    setReturnType(nextType);
    setPenaltyFeePerUnit('0');
  };

  const addDispatchBlock = () => {
    const firstProd = products[0];
    if (!firstProd) return;
    const colors = getUniqueColors(firstProd);
    let chosenProd = firstProd;
    let chosenColor = colors[0] || '';
    const usedPairs = new Set(dispatchBlocks.map((b) => `${b.productId}::${b.color}`));
    for (const p of products) {
      for (const c of getUniqueColors(p)) {
        if (!usedPairs.has(`${p._id}::${c}`)) {
          chosenProd = p;
          chosenColor = c;
          break;
        }
      }
      if (!usedPairs.has(`${chosenProd._id}::${chosenColor}`)) break;
    }

    setDispatchBlocks((prev) => [
      ...prev,
      {
        productId: chosenProd._id,
        color: chosenColor,
        payoutPerUnit: '',
        sizeQtys: {},
      },
    ]);
  };

  const updateDispatchBlock = (idx, patch) => {
    setDispatchBlocks((prev) =>
      prev.map((block, i) => {
        if (i !== idx) return block;
        const updated = { ...block, ...patch };
        if (patch.productId) {
          const prod = productMap.get(patch.productId);
          const colors = getUniqueColors(prod);
          updated.color = colors[0] || '';
          updated.sizeQtys = {};
        } else if (patch.color !== undefined) {
          updated.sizeQtys = {};
        }
        return updated;
      })
    );
  };

  const updateBlockSizeQty = (idx, variantId, rawVal) => {
    const cleanQty = rawVal === '' ? '' : Math.max(0, Number(rawVal) || 0);
    setDispatchBlocks((prev) =>
      prev.map((block, i) =>
        i === idx
          ? {
              ...block,
              sizeQtys: { ...block.sizeQtys, [variantId]: cleanQty },
            }
          : block
      )
    );
  };

  const removeDispatchBlock = (idx) => {
    setDispatchBlocks((prev) => prev.filter((_, i) => i !== idx));
  };

  const addReturnRow = () => {
    const firstProd = products[0];
    const firstColors = getUniqueColors(firstProd);
    const firstColor = firstColors[0] || '';
    const firstVar = getVariantsForColor(firstProd, firstColor)[0] || firstProd?.variants?.[0];
    if (!firstProd || !firstVar) return;
    setReturnRows((prev) => [
      ...prev,
      {
        productId: firstProd._id,
        color: firstColor,
        variantId: firstVar._id,
        qty: 1,
        initialCondition: 'Pending QC',
      },
    ]);
  };

  const updateReturnRow = (idx, patch) => {
    setReturnRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const updated = { ...row, ...patch };
        if (patch.productId) {
          const prod = productMap.get(patch.productId);
          const colors = getUniqueColors(prod);
          const nextColor = colors[0] || '';
          const firstVar = getVariantsForColor(prod, nextColor)[0] || prod?.variants?.[0];
          updated.color = nextColor;
          updated.variantId = firstVar ? firstVar._id : '';
        } else if (patch.color !== undefined) {
          const prod = productMap.get(updated.productId);
          const firstVar = getVariantsForColor(prod, patch.color)[0];
          updated.variantId = firstVar ? firstVar._id : '';
        }
        return updated;
      })
    );
  };

  const removeReturnRow = (idx) => {
    setReturnRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'dispatch') {
      const items = [];
      const qtyByVariant = new Map();

      for (const block of dispatchBlocks) {
        const prod = productMap.get(block.productId);
        if (!prod) continue;
        const variants = getVariantsForColor(prod, block.color);
        const payoutVal = Math.max(0, Number(block.payoutPerUnit) || 0);

        for (const v of variants) {
          const q = Math.max(0, Number(block.sizeQtys?.[v._id]) || 0);
          if (q <= 0) continue;
          const totalForVar = (qtyByVariant.get(v._id) || 0) + q;
          if (totalForVar > (Number(v.stock) || 0)) {
            setError(
              t('modals.order.errInsufficientStock', {
                item: `${prod.title} (${v.color} ${v.size})`,
                avail: v.stock,
                need: totalForVar,
              })
            );
            return;
          }
          qtyByVariant.set(v._id, totalForVar);
          items.push({
            productId: prod._id,
            variantId: v._id,
            quantity: q,
            ...(payoutVal > 0 ? { expectedPayoutPerUnit: payoutVal } : {}),
          });
        }
      }

      if (items.length === 0) {
        setError(t('modals.order.errDispatchQty'));
        return;
      }

      setSaving(true);
      try {
        await onSaveDispatch({
          platform,
          orderDate: entryDate,
          packingRecipeId: selectedRecipeId || 'none',
          notes: notes.trim(),
          items,
        });
        onClose();
      } catch (err) {
        setError(err?.response?.data?.error || err?.message || t('modals.order.saveDispatchFailed'));
      } finally {
        setSaving(false);
      }
      return;
    }

    if (returnRows.length === 0) {
      setError(t('modals.order.errAddReturnRow'));
      return;
    }
    for (const row of returnRows) {
      if (!row.productId || !row.variantId) {
        setError(t('modals.order.errSelectVariant'));
        return;
      }
      if ((Number(row.qty) || 0) < 1) {
        setError(t('modals.order.errReturnQty'));
        return;
      }
    }

    setSaving(true);
    try {
      await onSaveReturn({
        platform,
        returnDate: entryDate,
        returnType,
        penaltyFeePerUnit: Math.max(0, Number(penaltyFeePerUnit) || 0),
        notes: notes.trim(),
        items: returnRows.map((r) => {
          const prod = productMap.get(r.productId);
          const v = prod?.variants?.find((x) => x._id === r.variantId);
          return {
            productId: r.productId,
            variantId: r.variantId,
            color: v?.color || r.color || '',
            size: v?.size || '',
            qty: Number(r.qty),
            initialCondition: r.initialCondition || 'Pending QC',
          };
        }),
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.order.saveReturnFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Box className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {t('modals.order.title')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('modals.order.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setMode('dispatch');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-all ${
                mode === 'dispatch'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {t('modals.order.modeDispatch')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('return');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-all ${
                mode === 'return'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              {t('modals.order.modeReturn')}
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {products.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              {t('modals.order.needProductFirst')}
            </div>
          ) : mode === 'dispatch' ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.platformLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiSelectField
                      value={platform}
                      onChange={(e) => handlePlatformChange(e.target.value)}
                      ariaLabel={t('modals.order.platformLabel')}
                    >
                      {PLATFORMS.map((p) => (
                        <MuiMenuItem key={p} value={p}>
                          <span className="inline-flex items-center gap-2">
                            <MarketplaceLogo platform={p} size="xs" />
                            <span>{tEnum('platform', p)}</span>
                          </span>
                        </MuiMenuItem>
                      ))}
                    </MuiSelectField>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.dispatchDateLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiDatePickerField
                      value={entryDate}
                      onChange={setEntryDate}
                      required
                      ariaLabel={t('modals.order.dispatchDateLabel')}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.packingKitLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiSelectField
                      value={selectedRecipeId}
                      onChange={(e) => setSelectedRecipeId(e.target.value)}
                      ariaLabel={t('modals.order.packingKitLabel')}
                    >
                      {!selectedRecipeId && (
                        <MuiMenuItem value="" disabled>
                          —
                        </MuiMenuItem>
                      )}
                      {platformRecipes.map((r) => (
                        <MuiMenuItem key={r._id} value={r._id}>
                          {t('modals.order.kitOption', {
                            name: r.name,
                            cost: Number(r.totalPackagingCostPerOrder || 0).toFixed(2),
                          })}
                        </MuiMenuItem>
                      ))}
                      {platformPolybags.map((bag) => (
                        <MuiMenuItem key={`pkg:${bag._id}`} value={`pkg:${bag._id}`}>
                          {bag.name} (₹{Number(bag.costPerUnit || 0).toFixed(2)}/pc • {bag.currentStock} {tEnum('unit', bag.unit)})
                        </MuiMenuItem>
                      ))}
                      <MuiMenuItem value="none">{t('modals.order.noKitOption')}</MuiMenuItem>
                    </MuiSelectField>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      {t('modals.order.productOrderCountTitle')}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {t('modals.order.matrixDispatchHint')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addDispatchBlock}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t('modals.order.addDesignColorBtn')}
                  </button>
                </div>

                <div className="space-y-3">
                  {dispatchBlocks.map((block, idx) => {
                    const prod = productMap.get(block.productId);
                    const colorList = getUniqueColors(prod);
                    const activeColor = colorList.includes(block.color)
                      ? block.color
                      : colorList[0] || '';
                    const colorVariants = getVariantsForColor(prod, activeColor);
                    const blockUnits = colorVariants.reduce(
                      (s, v) => s + Math.max(0, Number(block.sizeQtys?.[v._id]) || 0),
                      0
                    );
                    const sampleCost = Number(colorVariants[0]?.costPrice) || 0;
                    const tagCost = Number(prod?.extraTagPackingCost) || 0;
                    const breakEvenPerPc = round2(sampleCost + tagCost + packCostPerOrder);
                    const enteredPayout = Number(block.payoutPerUnit) || 0;
                    const isBelowBreakEven =
                      block.payoutPerUnit !== '' && enteredPayout > 0 && enteredPayout < breakEvenPerPc;

                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
                      >
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.designProductLabel')}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <ProductThumb
                                imageUrl={prod?.imageUrl}
                                title={prod?.title}
                                subtitle={activeColor}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <MuiSelectField
                                  compact
                                  value={block.productId}
                                  onChange={(e) =>
                                    updateDispatchBlock(idx, { productId: e.target.value })
                                  }
                                  ariaLabel={t('modals.order.designProductLabel')}
                                >
                                  {products.length === 0 && (
                                    <MuiMenuItem value="" disabled>
                                      —
                                    </MuiMenuItem>
                                  )}
                                  {products.map((p) => (
                                    <MuiMenuItem key={p._id} value={p._id}>
                                      <span className="inline-flex items-center gap-2 min-w-0">
                                        <ProductThumb imageUrl={p.imageUrl} title={p.title} size="xs" zoomable={false} />
                                        <span className="truncate">
                                          {p.title} ({p.totalStock} {t('common.pcs')})
                                        </span>
                                      </span>
                                    </MuiMenuItem>
                                  ))}
                                </MuiSelectField>
                              </div>
                            </div>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.colorLabel')}
                            </label>
                            <div className="mt-1">
                              <MuiSelectField
                                compact
                                value={activeColor}
                                onChange={(e) =>
                                  updateDispatchBlock(idx, { color: e.target.value })
                                }
                                ariaLabel={t('modals.order.colorLabel')}
                              >
                                {colorList.length === 0 && (
                                  <MuiMenuItem value="" disabled>
                                    —
                                  </MuiMenuItem>
                                )}
                                {colorList.map((c) => (
                                  <MuiMenuItem key={c} value={c}>
                                    {c}
                                  </MuiMenuItem>
                                ))}
                              </MuiSelectField>
                            </div>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.payoutPerPcLabel')}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={block.payoutPerUnit}
                              onChange={(e) =>
                                updateDispatchBlock(idx, { payoutPerUnit: e.target.value })
                              }
                              placeholder={t('common.optional')}
                              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-1.5 sm:col-span-1">
                            {dispatchBlocks.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeDispatchBlock(idx)}
                                aria-label={t('modals.order.removeRowAria')}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {prod && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums px-0.5">
                            <span className="text-slate-500">
                              {t('modals.order.breakEvenInline', {
                                total: fmtINR(breakEvenPerPc),
                                garment: fmtINR(sampleCost),
                                tag: fmtINR(tagCost),
                                pack: fmtINR(packCostPerOrder),
                              })}
                            </span>
                            {isBelowBreakEven && (
                              <span className="font-semibold text-rose-600">
                                {t('modals.order.belowBreakEvenWarn')}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-200/70">
                          {colorVariants.map((v) => {
                            const val = block.sizeQtys?.[v._id] ?? '';
                            const numQty = Number(val) || 0;
                            const avail = Number(v.stock) || 0;
                            const isOver = numQty > avail;
                            const isOut = avail <= 0;

                            return (
                              <div
                                key={v._id}
                                className={`flex flex-col items-center rounded-lg border px-2 py-1.5 min-w-[66px] tabular-nums ${
                                  isOver
                                    ? 'border-rose-300 bg-rose-50'
                                    : numQty > 0
                                      ? 'border-emerald-300 bg-emerald-50/70'
                                      : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between w-full gap-1 text-[10.5px]">
                                  <span className="font-bold text-slate-800">{v.size}</span>
                                  <span
                                    className={`font-medium ${
                                      isOver || isOut ? 'text-rose-600' : 'text-slate-400'
                                    }`}
                                  >
                                    {avail}
                                  </span>
                                </div>
                                <input
                                  type="number"
                                  min="0"
                                  max={avail > 0 ? avail : 0}
                                  disabled={isOut}
                                  value={val}
                                  onChange={(e) =>
                                    updateBlockSizeQty(idx, v._id, e.target.value)
                                  }
                                  placeholder="0"
                                  aria-label={`${prod?.title} ${v.color} ${v.size}`}
                                  className="mt-1 w-14 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-center text-xs font-bold text-slate-900 placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                                />
                              </div>
                            );
                          })}

                          <span className="ml-auto rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                            {blockUnits} {t('common.pcs')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('modals.order.batchNotesLabel')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('modals.order.batchNotesPlaceholder')}
                  className={inputCls}
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs tabular-nums">
                <div className="text-slate-700 font-medium space-y-0.5">
                  <div>
                    {t('modals.order.autoDeductedPrefix')}{' '}
                    <strong className="text-slate-900">
                      {t('modals.order.garmentsCount', { count: dispatchSummary.totalUnits })}
                    </strong>{' '}
                    •{' '}
                    <strong className="text-slate-900">
                      {activePolybag
                        ? `${dispatchSummary.totalUnits} ${activePolybag.name}`
                        : activeRecipe
                          ? t('modals.order.kitsCount', { count: dispatchSummary.totalUnits })
                          : t('modals.order.noKitsCount')}
                    </strong>{' '}
                    ({fmtINR(dispatchSummary.totalPackCost)})
                  </div>
                  {dispatchSummary.expectedSettlement > 0 && (
                    <div className="text-emerald-800 font-semibold">
                      {t('modals.order.expectedSettlementLine', {
                        payout: fmtINR(dispatchSummary.expectedSettlement),
                        profit: fmtINR(dispatchSummary.estProfit),
                      })}
                    </div>
                  )}
                </div>

                {dispatchSummary.garmentCost > 0 && (
                  <div className="font-semibold text-emerald-800 shrink-0">
                    {t('modals.order.wholesaleStockOut', {
                      amount: fmtINR(dispatchSummary.garmentCost),
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.platformLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiSelectField
                      value={platform}
                      onChange={(e) => handlePlatformChange(e.target.value)}
                      ariaLabel={t('modals.order.platformLabel')}
                    >
                      {PLATFORMS.map((p) => (
                        <MuiMenuItem key={p} value={p}>
                          <span className="inline-flex items-center gap-2">
                            <MarketplaceLogo platform={p} size="xs" />
                            <span>{tEnum('platform', p)}</span>
                          </span>
                        </MuiMenuItem>
                      ))}
                    </MuiSelectField>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.returnDateLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiDatePickerField
                      value={entryDate}
                      onChange={setEntryDate}
                      required
                      ariaLabel={t('modals.order.returnDateLabel')}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.returnTypeLabel')}
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => handleReturnTypeChange('RTO')}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                        returnType === 'RTO'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t('modals.order.rtoShort')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReturnTypeChange('Customer Return')}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                        returnType === 'Customer Return'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t('modals.order.customerReturnShort')}
                    </button>
                  </div>
                </div>
              </div>

              {(platform === 'Meesho' || platform === 'Flipkart') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11.5px] font-medium text-slate-600">
                  {platform === 'Meesho'
                    ? returnType === 'RTO'
                      ? t('modals.order.meeshoRtoTip')
                      : t('modals.order.meeshoCustReturnTip')
                    : t('modals.order.flipkartReturnTip')}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      {t('modals.order.returnedProductsTitle')}
                    </h4>
                    <p className="text-[11px] text-amber-700">
                      {t('modals.order.returnedZeroHint')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addReturnRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t('modals.order.addReturnedBtn')}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {returnRows.map((row, idx) => {
                    const prod = productMap.get(row.productId);
                    const colorList = getUniqueColors(prod);
                    const activeColor = colorList.includes(row.color)
                      ? row.color
                      : colorList[0] || '';
                    const colorVariants = getVariantsForColor(prod, activeColor);

                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end">
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.designProductLabel')}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <ProductThumb
                                imageUrl={prod?.imageUrl}
                                title={prod?.title}
                                subtitle={activeColor}
                                size="xs"
                              />
                              <div className="min-w-0 flex-1">
                                <MuiSelectField
                                  compact
                                  value={row.productId}
                                  onChange={(e) =>
                                    updateReturnRow(idx, { productId: e.target.value })
                                  }
                                  ariaLabel={t('modals.order.designProductLabel')}
                                >
                                  {products.length === 0 && (
                                    <MuiMenuItem value="" disabled>
                                      —
                                    </MuiMenuItem>
                                  )}
                                  {products.map((p) => (
                                    <MuiMenuItem key={p._id} value={p._id}>
                                      <span className="inline-flex items-center gap-2 min-w-0">
                                        <ProductThumb imageUrl={p.imageUrl} title={p.title} size="xs" zoomable={false} />
                                        <span className="truncate">{p.title}</span>
                                      </span>
                                    </MuiMenuItem>
                                  ))}
                                </MuiSelectField>
                              </div>
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.colorLabel')}
                            </label>
                            <div className="mt-1">
                              <MuiSelectField
                                compact
                                value={activeColor}
                                onChange={(e) =>
                                  updateReturnRow(idx, { color: e.target.value })
                                }
                                ariaLabel={t('modals.order.colorLabel')}
                              >
                                {colorList.length === 0 && (
                                  <MuiMenuItem value="" disabled>
                                    —
                                  </MuiMenuItem>
                                )}
                                {colorList.map((c) => (
                                  <MuiMenuItem key={c} value={c}>
                                    {c}
                                  </MuiMenuItem>
                                ))}
                              </MuiSelectField>
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.sizeLabel')}
                            </label>
                            <div className="mt-1">
                              <MuiSelectField
                                compact
                                value={row.variantId}
                                onChange={(e) =>
                                  updateReturnRow(idx, { variantId: e.target.value })
                                }
                                ariaLabel={t('modals.order.sizeLabel')}
                              >
                                {colorVariants.length === 0 && (
                                  <MuiMenuItem value="" disabled>
                                    —
                                  </MuiMenuItem>
                                )}
                                {colorVariants.map((v) => (
                                  <MuiMenuItem key={v._id} value={v._id}>
                                    {v.size}
                                  </MuiMenuItem>
                                ))}
                              </MuiSelectField>
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.returnQtyLabel')}
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={row.qty}
                              onChange={(e) =>
                                updateReturnRow(idx, {
                                  qty: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.initialQcLabel')}
                            </label>
                            <div className="mt-1">
                              <MuiSelectField
                                compact
                                value={row.initialCondition}
                                onChange={(e) =>
                                  updateReturnRow(idx, { initialCondition: e.target.value })
                                }
                                ariaLabel={t('modals.order.initialQcLabel')}
                              >
                                <MuiMenuItem value="Pending QC">{t('modals.order.qcPendingHold')}</MuiMenuItem>
                                <MuiMenuItem value="Needs Wash">{t('modals.order.qcWashHold')}</MuiMenuItem>
                                <MuiMenuItem value="Damaged">{t('modals.order.qcDamagedLoss')}</MuiMenuItem>
                              </MuiSelectField>
                            </div>
                          </div>

                          <div className="flex justify-end sm:col-span-1">
                            {returnRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeReturnRow(idx)}
                                aria-label={t('modals.order.removeRowAria')}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.batchNotesLabel')}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('modals.order.returnNotesPlaceholder')}
                    className={inputCls}
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowReturnPenalty((prev) => !prev)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900"
                  >
                    <span>{t('modals.order.optionalPenaltyToggle')}</span>
                    <span className="text-[11px] font-medium text-emerald-700">
                      {showReturnPenalty ? t('common.close') : t('common.optional')}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500">{t('modals.order.penaltyWeeklyHint')}</p>
                  {showReturnPenalty && (
                    <div className="max-w-xs pt-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        {returnType === 'RTO'
                          ? t('modals.order.returnFeeRto')
                          : t('modals.order.returnFeeCust')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={penaltyFeePerUnit}
                        onChange={(e) => setPenaltyFeePerUnit(e.target.value)}
                        className={`${inputCls} tabular-nums font-semibold`}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-rose-200 bg-rose-50/70 p-4 tabular-nums">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                    {t('modals.order.qcHoldImpact')}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-slate-900">
                    {t('modals.order.qcHoldSummaryLine', {
                      hold: returnSummary.pendingQcQty + returnSummary.washQty,
                      damaged: returnSummary.damagedQty,
                    })}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {t('modals.order.lossBreakdownLine', {
                      pack: fmtINR(returnSummary.packLoss),
                      garment: fmtINR(returnSummary.garmentLoss),
                      penalty: fmtINR(returnSummary.penaltyTotal),
                    })}
                  </p>
                </div>

                <div className="sm:text-right shrink-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {t('modals.order.immediateLossLogged')}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-rose-600">
                    −{fmtINR(returnSummary.totalLoss)}
                  </p>
                </div>
              </div>
            </>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            {products.length > 0 && (
              <button
                type="submit"
                disabled={saving || (mode === 'dispatch' && dispatchSummary.hasStockShortage)}
                className={`w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 transition-colors ${
                  mode === 'dispatch'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {mode === 'dispatch'
                  ? t('modals.order.saveDispatchBtn')
                  : t('modals.order.saveReturnBtn')}
              </button>
            )}
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
