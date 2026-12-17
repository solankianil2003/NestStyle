import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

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
  onClose,
  onSaveDispatch,
  onSaveReturn,
}) {
  const { t, tEnum } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = useState(initialMode);
  const [platform, setPlatform] = useState('Meesho');
  const [entryDate, setEntryDate] = useState(today);

  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [dispatchRows, setDispatchRows] = useState([]);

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

  const pickDefaultRecipeId = (targetPlat) => {
    const platList = recipes.filter((r) => r.platform === targetPlat);
    const chosen = platList.find((r) => r.isDefaultForPlatform) || platList[0];
    return chosen ? chosen._id : 'none';
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setMode(initialMode === 'return' ? 'return' : 'dispatch');
    setPlatform('Meesho');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setSelectedRecipeId(pickDefaultRecipeId('Meesho'));
    setReturnType('RTO');
    setPenaltyFeePerUnit('0');
    setShowReturnPenalty(false);

    const firstProd = products[0];
    const firstVar = firstProd?.variants?.[0];
    if (firstProd && firstVar) {
      setDispatchRows([
        {
          productId: firstProd._id,
          variantId: firstVar._id,
          quantity: 1,
        },
      ]);
      setReturnRows([
        {
          productId: firstProd._id,
          variantId: firstVar._id,
          qty: 1,
          initialCondition: 'Pending QC',
        },
      ]);
    } else {
      setDispatchRows([]);
      setReturnRows([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode]);

  const activeRecipe =
    selectedRecipeId && selectedRecipeId !== 'none'
      ? recipes.find((r) => r._id === selectedRecipeId) || null
      : null;
  const packCostPerOrder = Number(activeRecipe?.totalPackagingCostPerOrder) || 0;

  const defaultPlatRecipe =
    platformRecipes.find((r) => r.isDefaultForPlatform) || platformRecipes[0] || null;
  const defaultPackCostPerUnit = Number(defaultPlatRecipe?.totalPackagingCostPerOrder) || 0;

  const dispatchSummary = useMemo(() => {
    let totalUnits = 0;
    let garmentCost = 0;
    const parts = [];

    for (const row of dispatchRows) {
      const prod = productMap.get(row.productId);
      const v = prod?.variants?.find((x) => x._id === row.variantId);
      const qty = Math.max(0, Number(row.quantity) || 0);

      totalUnits += qty;
      garmentCost = round2(garmentCost + qty * (Number(v?.costPrice) || 0));

      if (v && qty > 0) {
        parts.push(`${qty} ${v.color} ${v.size}`);
      }
    }

    const totalPackCost = round2(totalUnits * packCostPerOrder);

    return {
      totalUnits,
      garmentCost,
      totalPackCost,
      breakdownText: parts.join(' + ') || 'Select products above',
    };
  }, [dispatchRows, productMap, packCostPerOrder]);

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
      totalReturned += retQty;

      if (row.initialCondition === 'Damaged') {
        damagedQty += retQty;
        garmentLoss = round2(garmentLoss + retQty * (Number(v?.costPrice) || 0));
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

  const addDispatchRow = () => {
    const firstProd = products[0];
    const firstVar = firstProd?.variants?.[0];
    if (!firstProd || !firstVar) return;
    setDispatchRows((prev) => [
      ...prev,
      {
        productId: firstProd._id,
        variantId: firstVar._id,
        quantity: 1,
      },
    ]);
  };

  const updateDispatchRow = (idx, patch) => {
    setDispatchRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const updated = { ...row, ...patch };
        if (patch.productId) {
          const prod = productMap.get(patch.productId);
          const firstVar = prod?.variants?.[0];
          updated.variantId = firstVar ? firstVar._id : '';
        }
        return updated;
      })
    );
  };

  const removeDispatchRow = (idx) => {
    setDispatchRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const addReturnRow = () => {
    const firstProd = products[0];
    const firstVar = firstProd?.variants?.[0];
    if (!firstProd || !firstVar) return;
    setReturnRows((prev) => [
      ...prev,
      {
        productId: firstProd._id,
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
          const firstVar = prod?.variants?.[0];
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
      if (dispatchRows.length === 0) {
        setError(t('modals.order.errAddDispatchRow'));
        return;
      }
      for (const row of dispatchRows) {
        if (!row.productId || !row.variantId) {
          setError(t('modals.order.errSelectVariant'));
          return;
        }
        if ((Number(row.quantity) || 0) < 1) {
          setError(t('modals.order.errDispatchQty'));
          return;
        }
      }

      setSaving(true);
      try {
        await onSaveDispatch({
          platform,
          orderDate: entryDate,
          packingRecipeId: selectedRecipeId || 'none',
          items: dispatchRows.map((r) => ({
            productId: r.productId,
            variantId: r.variantId,
            quantity: Number(r.quantity),
          })),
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
        items: returnRows.map((r) => {
          const prod = productMap.get(r.productId);
          const v = prod?.variants?.find((x) => x._id === r.variantId);
          return {
            productId: r.productId,
            variantId: r.variantId,
            color: v?.color || '',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Top Mode Switcher */}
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
                  <select
                    value={platform}
                    onChange={(e) => handlePlatformChange(e.target.value)}
                    className={inputCls}
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {tEnum('platform', p)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.dispatchDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.packingKitLabel')}
                  </label>
                  <select
                    value={selectedRecipeId}
                    onChange={(e) => setSelectedRecipeId(e.target.value)}
                    className={inputCls}
                  >
                    {platformRecipes.map((r) => (
                      <option key={r._id} value={r._id}>
                        {t('modals.order.kitOption', {
                          name: r.name,
                          cost: Number(r.totalPackagingCostPerOrder || 0).toFixed(2),
                        })}
                      </option>
                    ))}
                    <option value="none">{t('modals.order.noKitOption')}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    {t('modals.order.productOrderCountTitle')}
                  </h4>
                  <button
                    type="button"
                    onClick={addDispatchRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t('modals.order.addDesignSizeBtn')}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {dispatchRows.map((row, idx) => {
                    const prod = productMap.get(row.productId);
                    const variants = prod?.variants || [];
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end"
                      >
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-medium text-slate-500">
                            {t('modals.order.designProductLabel')}
                          </label>
                          <select
                            value={row.productId}
                            onChange={(e) =>
                              updateDispatchRow(idx, { productId: e.target.value })
                            }
                            className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                          >
                            {products.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-medium text-slate-500">
                            {t('modals.order.colorSizeLabel')}
                          </label>
                          <select
                            value={row.variantId}
                            onChange={(e) =>
                              updateDispatchRow(idx, { variantId: e.target.value })
                            }
                            className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                          >
                            {variants.map((v) => (
                              <option key={v._id} value={v._id}>
                                {v.color} • {v.size} ({t('modals.order.stockTag', { stock: v.stock })})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-500">
                            {t('modals.order.qtyLabel')}
                          </label>
                          <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-white">
                            <button
                              type="button"
                              onClick={() =>
                                updateDispatchRow(idx, {
                                  quantity: Math.max(1, (Number(row.quantity) || 1) - 1),
                                })
                              }
                              className="px-2 py-2 text-slate-500 hover:text-slate-900"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={row.quantity}
                              onChange={(e) =>
                                updateDispatchRow(idx, {
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full bg-transparent text-center text-xs font-bold text-slate-900 tabular-nums focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateDispatchRow(idx, {
                                  quantity: (Number(row.quantity) || 0) + 1,
                                })
                              }
                              className="px-2 py-2 text-slate-500 hover:text-slate-900"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex justify-end sm:col-span-1">
                          {dispatchRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDispatchRow(idx)}
                              aria-label={t('modals.order.removeRowAria')}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Green Stock Summary Strip */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs tabular-nums">
                <div className="text-slate-700 font-medium">
                  {t('modals.order.autoDeductedPrefix')}{' '}
                  <strong className="text-slate-900">
                    {t('modals.order.garmentsCount', { count: dispatchSummary.totalUnits })}
                  </strong>{' '}
                  •{' '}
                  <strong className="text-slate-900">
                    {activeRecipe
                      ? t('modals.order.kitsCount', { count: dispatchSummary.totalUnits })
                      : t('modals.order.noKitsCount')}
                  </strong>{' '}
                  ({fmtINR(dispatchSummary.totalPackCost)})
                </div>

                {dispatchSummary.garmentCost > 0 && (
                  <div className="font-semibold text-emerald-800">
                    {t('modals.order.wholesaleStockOut', {
                      amount: fmtINR(dispatchSummary.garmentCost),
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* MODE 2: RETURNS & RTO */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.platformLabel')}
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => handlePlatformChange(e.target.value)}
                    className={inputCls}
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {tEnum('platform', p)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.order.returnDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                    className={inputCls}
                  />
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
                    const variants = prod?.variants || [];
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
                            <select
                              value={row.productId}
                              onChange={(e) =>
                                updateReturnRow(idx, { productId: e.target.value })
                              }
                              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                            >
                              {products.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p.title}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.colorSizeLabel')}
                            </label>
                            <select
                              value={row.variantId}
                              onChange={(e) =>
                                updateReturnRow(idx, { variantId: e.target.value })
                              }
                              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                            >
                              {variants.map((v) => (
                                <option key={v._id} value={v._id}>
                                  {v.color} • {v.size}
                                </option>
                              ))}
                            </select>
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

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500">
                              {t('modals.order.initialQcLabel')}
                            </label>
                            <select
                              value={row.initialCondition}
                              onChange={(e) =>
                                updateReturnRow(idx, { initialCondition: e.target.value })
                              }
                              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                            >
                              <option value="Pending QC">{t('modals.order.qcPendingHold')}</option>
                              <option value="Needs Wash">{t('modals.order.qcWashHold')}</option>
                              <option value="Damaged">{t('modals.order.qcDamagedLoss')}</option>
                            </select>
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

          {/* Footer */}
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
                disabled={saving}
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
    </div>
  );
}
