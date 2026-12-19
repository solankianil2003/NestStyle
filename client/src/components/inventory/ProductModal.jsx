import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Shirt,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import { compressProductImage } from '../../lib/imageUtils';
import ProductThumb from '../ui/ProductThumb';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

const PRESET_COLORS = ['Black', 'Grey', 'Navy', 'Olive', 'Maroon', 'White'];
const QUICK_SIZE_PRESETS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'];
const WAIST_SIZE_PRESET = ['28', '30', '32', '34', '36'];
const DEFAULT_NEW_SIZES = ['M', 'L', 'XL', 'XXL'];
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

const CATEGORY_PRESETS = [
  'Track Pants',
  'Joggers / Lower',
  'T-Shirts',
  'Shirts',
  'Kurtis / Ethnic',
  'Jeans / Trousers',
  'Co-ord Sets',
  'Kids Wear',
];

function sortSizes(sizeList) {
  return [...sizeList].sort((a, b) => {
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
  { match: 'black', hex: '#111827', border: 'border-slate-300' },
  { match: 'charcoal', hex: '#374151', border: 'border-slate-300' },
  { match: 'grey', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'gray', hex: '#6B7280', border: 'border-slate-300' },
  { match: 'navy', hex: '#1E3A8A', border: 'border-blue-200' },
  { match: 'blue', hex: '#2563EB', border: 'border-blue-200' },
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

function getDotStyle(colorName = '') {
  const lower = String(colorName).toLowerCase();
  return (
    COLOR_DOT_MAP.find((c) => lower.includes(c.match)) || {
      hex: '#059669',
      border: 'border-emerald-200',
    }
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

function makeColorRow(color = 'Black', sizesObj = {}, colorCost = '') {
  return {
    color,
    costPrice: colorCost,
    sizes: { ...sizesObj },
  };
}

export default function ProductModal({
  isOpen,
  initialProduct,
  defaultExtraCost = 0,
  onClose,
  onSave,
}) {
  const { t } = useLanguage();
  const isEditing = Boolean(initialProduct?._id);
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [costPrice, setCostPrice] = useState('170');
  const [extraTagPackingCost, setExtraTagPackingCost] = useState(String(defaultExtraCost ?? 12));
  const [category, setCategory] = useState('Track Pants');
  const [gstPct, setGstPct] = useState('5');
  const [hsnCode, setHsnCode] = useState('6103');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [showTaxAlerts, setShowTaxAlerts] = useState(false);

  const [activeSizes, setActiveSizes] = useState(DEFAULT_NEW_SIZES);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [colorRows, setColorRows] = useState([makeColorRow('Black')]);
  const [showPresetPicker, setShowPresetPicker] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const photoInputRef = useRef(null);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const existingVariantKeys = useMemo(() => {
    const keys = new Set();
    for (const v of initialProduct?.variants || []) {
      keys.add(`${String(v.color || '').trim().toLowerCase()}::${String(v.size || '').trim().toUpperCase()}`);
    }
    return keys;
  }, [initialProduct]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setShowPresetPicker(false);
    setCustomSizeInput('');
    setShowTaxAlerts(false);
    setPhotoLoading(false);

    if (initialProduct) {
      setTitle(initialProduct.title || '');
      setSupplierName(initialProduct.supplierName || '');
      setImageUrl(initialProduct.imageUrl || '');
      setPurchaseDate(
        initialProduct.purchaseDate
          ? new Date(initialProduct.purchaseDate).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      const firstVar = initialProduct.variants?.[0];
      const baseCost = Number(firstVar?.costPrice ?? 0);
      setCostPrice(String(baseCost));
      setExtraTagPackingCost(
        String(initialProduct.extraTagPackingCost ?? defaultExtraCost ?? 12)
      );
      setCategory(initialProduct.category || 'Track Pants');
      setGstPct(String(initialProduct.gstPct ?? 5));
      setHsnCode(initialProduct.hsnCode || '6103');
      setLowStockThreshold(String(firstVar?.lowStockThreshold ?? 5));

      const byColor = new Map();
      const foundSizes = new Set();
      for (const v of initialProduct.variants || []) {
        const cName = v.color || 'Default';
        const sz = String(v.size || '').trim();
        if (sz) foundSizes.add(sz);
        if (!byColor.has(cName)) {
          const vCost = Number(v.costPrice ?? 0);
          byColor.set(
            cName,
            makeColorRow(cName, {}, vCost !== baseCost ? String(vCost) : '')
          );
        }
        const entry = byColor.get(cName);
        if (sz) {
          entry.sizes[sz] = Number(v.stock) || 0;
        }
      }
      const nextSizes =
        foundSizes.size > 0 ? sortSizes(Array.from(foundSizes)) : DEFAULT_NEW_SIZES;
      setActiveSizes(nextSizes);
      setColorRows(byColor.size > 0 ? Array.from(byColor.values()) : [makeColorRow('Black')]);
    } else {
      setTitle('');
      setSupplierName('');
      setImageUrl('');
      setPurchaseDate(new Date().toISOString().slice(0, 10));
      setCostPrice('170');
      setExtraTagPackingCost(String(defaultExtraCost ?? 12));
      setCategory('Track Pants');
      setGstPct('5');
      setHsnCode('6103');
      setLowStockThreshold('5');
      setActiveSizes(DEFAULT_NEW_SIZES);
      setColorRows([makeColorRow('Black')]);
    }
  }, [isOpen, initialProduct, defaultExtraCost]);

  const activeSizeKeys = useMemo(() => sortSizes(activeSizes), [activeSizes]);

  const summary = useMemo(() => {
    const wCost = Math.max(0, Number(costPrice) || 0);
    const extraCost = Math.max(0, Number(extraTagPackingCost) || 0);

    let totalPcs = 0;
    let lotValue = 0;
    let activeColors = 0;

    for (const row of colorRows) {
      let rowTotal = 0;
      const seen = new Set();
      for (const sz of activeSizeKeys) {
        seen.add(sz);
        rowTotal += Math.max(0, Number(row.sizes?.[sz]) || 0);
      }
      for (const [sz, qty] of Object.entries(row.sizes || {})) {
        if (!seen.has(sz)) {
          rowTotal += Math.max(0, Number(qty) || 0);
        }
      }
      const rowCost =
        row.costPrice !== '' && row.costPrice !== undefined
          ? Math.max(0, Number(row.costPrice) || 0)
          : wCost;
      if (row.color.trim() && rowTotal > 0) activeColors += 1;
      totalPcs += rowTotal;
      lotValue += rowTotal * rowCost;
    }

    const trueCostPerPc = round2(wCost + extraCost);

    return {
      wCost,
      extraCost,
      trueCostPerPc,
      totalPcs,
      activeColors: activeColors || colorRows.filter((r) => r.color.trim()).length,
      lotValue: round2(lotValue),
    };
  }, [colorRows, activeSizeKeys, costPrice, extraTagPackingCost]);

  if (!isOpen) return null;

  const toggleSizeOption = (sz) => {
    setActiveSizes((prev) => {
      if (prev.includes(sz)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== sz);
      }
      return sortSizes([...prev, sz]);
    });
  };

  const applyWaistPreset = () => {
    const hasAllWaist = WAIST_SIZE_PRESET.every((s) => activeSizes.includes(s));
    if (hasAllWaist) {
      setActiveSizes((prev) => {
        const remaining = prev.filter((s) => !WAIST_SIZE_PRESET.includes(s));
        return remaining.length > 0 ? remaining : DEFAULT_NEW_SIZES;
      });
    } else {
      setActiveSizes((prev) => sortSizes([...new Set([...prev, ...WAIST_SIZE_PRESET])]));
    }
  };

  const handleAddCustomSize = () => {
    const clean = customSizeInput.trim();
    if (!clean) return;
    const normalized = clean.length <= 4 && !/^\d+$/.test(clean) ? clean.toUpperCase() : clean;
    if (!activeSizes.includes(normalized)) {
      setActiveSizes((prev) => sortSizes([...prev, normalized]));
    }
    setCustomSizeInput('');
  };

  const handleAddColor = (presetColor = '') => {
    const usedNames = new Set(colorRows.map((r) => r.color.trim().toLowerCase()));
    const nextColor =
      presetColor ||
      PRESET_COLORS.find((c) => !usedNames.has(c.toLowerCase())) ||
      `Color ${colorRows.length + 1}`;
    setColorRows((prev) => [...prev, makeColorRow(nextColor)]);
    setShowPresetPicker(false);
  };

  const handleColorNameChange = (idx, nextName) => {
    setColorRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, color: nextName } : row))
    );
  };

  const handleSizeQtyChange = (idx, sizeKey, rawVal) => {
    const cleanQty = rawVal === '' ? '' : Math.max(0, Number(rawVal) || 0);
    setColorRows((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              sizes: { ...row.sizes, [sizeKey]: cleanQty },
            }
          : row
      )
    );
  };

  const handleRemoveColor = (idx) => {
    setColorRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPhotoLoading(true);
    try {
      const compressed = await compressProductImage(file);
      setImageUrl(compressed);
    } catch (err) {
      if (err?.message === 'IMAGE_TOO_LARGE') {
        setError(t('modals.product.errPhotoTooLarge'));
      } else {
        setError(t('modals.product.errPhotoInvalid'));
      }
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError(t('modals.product.errTitleReq'));
      return;
    }

    const activeSet = new Set(activeSizeKeys);
    const cleanColorSizes = colorRows
      .map((row) => {
        const cleanColor = String(row.color || '').trim();
        const cleanedSizes = {};
        if (!cleanColor) return { color: '', sizes: {} };

        for (const sz of activeSizeKeys) {
          const q = Math.max(0, Number(row.sizes?.[sz]) || 0);
          const key = `${cleanColor.toLowerCase()}::${sz.toUpperCase()}`;
          if (q > 0 || (isEditing && existingVariantKeys.has(key))) {
            cleanedSizes[sz] = q;
          }
        }
        for (const [sz, val] of Object.entries(row.sizes || {})) {
          if (activeSet.has(sz)) continue;
          const q = Math.max(0, Number(val) || 0);
          const key = `${cleanColor.toLowerCase()}::${sz.toUpperCase()}`;
          if (isEditing && existingVariantKeys.has(key)) {
            cleanedSizes[sz] = q;
          }
        }
        return {
          color: cleanColor,
          ...(row.costPrice !== '' && row.costPrice !== undefined
            ? { costPrice: Math.max(0, Number(row.costPrice) || 0) }
            : {}),
          sizes: cleanedSizes,
        };
      })
      .filter((r) => r.color && Object.keys(r.sizes).length > 0);

    if (cleanColorSizes.length === 0) {
      setError(t('modals.product.errColorQtyReq'));
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          supplierName: supplierName.trim(),
          purchaseDate,
          imageUrl,
          category: category.trim() || 'Track Pants',
          gstPct: Math.min(28, Math.max(0, Number(gstPct) || 0)),
          hsnCode: hsnCode.trim() || '6103',
          lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
          costPrice: Math.max(0, Number(costPrice) || 0),
          extraTagPackingCost: Math.max(0, Number(extraTagPackingCost) || 0),
          colorSizes: cleanColorSizes,
        },
        initialProduct?._id
      );
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.product.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  const hasAllWaist = WAIST_SIZE_PRESET.every((s) => activeSizes.includes(s));

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-white to-sky-50/60 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-600/20">
              <Shirt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isEditing ? t('modals.product.editTitle') : t('modals.product.addTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('modals.product.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/75 via-white to-indigo-50/60 p-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <ProductThumb
                imageUrl={imageUrl}
                title={title || t('modals.product.designNamePlaceholder')}
                size="xl"
                zoomable={Boolean(imageUrl)}
              />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Camera className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                  <span>{t('modals.product.photoLabel')}</span>
                </p>
                <p className="mt-0.5 text-[11.5px] text-slate-600">
                  {t('modals.product.photoHint')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={photoLoading}
                onClick={() => photoInputRef.current?.click()}
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 hover:brightness-105 disabled:opacity-60"
              >
                {photoLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {photoLoading
                  ? t('modals.product.photoCompressing')
                  : imageUrl
                    ? t('modals.product.photoChangeBtn')
                    : t('modals.product.photoUploadBtn')}
              </button>

              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('modals.product.photoRemoveBtn')}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.designNameLabel')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('modals.product.designNamePlaceholder')}
                required
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {t('modals.product.designNameHint')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.supplierLabel')}
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={t('modals.product.supplierPlaceholder')}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.purchaseDateLabel')}
              </label>
              <MuiDatePickerField
                className="mt-1.5"
                value={purchaseDate}
                onChange={setPurchaseDate}
                ariaLabel={t('modals.product.purchaseDateLabel')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.wholesaleCostLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="170"
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.product.extraTagCostLabel')}
              </label>
              <div className="relative mt-1.5">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={extraTagPackingCost}
                  onChange={(e) => setExtraTagPackingCost(e.target.value)}
                  placeholder="12"
                  className="block w-full rounded-xl border border-slate-200 bg-white py-2 pl-3.5 pr-36 text-sm font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {t('modals.product.trueCostBadge', { cost: summary.trueCostPerPc })}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setShowTaxAlerts((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span>
                {t('modals.product.taxAlertToggle', {
                  category,
                  gst: gstPct,
                  alert: lowStockThreshold,
                })}
              </span>
              {showTaxAlerts ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showTaxAlerts && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2 border-t border-slate-200/80">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    {t('modals.product.categoryLabel')}
                  </label>
                  <input
                    type="text"
                    list="sellerdesk-category-presets"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <datalist id="sellerdesk-category-presets">
                    {CATEGORY_PRESETS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    {t('modals.product.gstLabel')}
                  </label>
                  <MuiSelectField
                    compact
                    className="mt-1"
                    value={String(gstPct)}
                    onChange={(e) => setGstPct(e.target.value)}
                    ariaLabel={t('modals.product.gstLabel')}
                  >
                    <MuiMenuItem value="5">5% (Apparel ≤ ₹1000)</MuiMenuItem>
                    <MuiMenuItem value="12">12% (Apparel &gt; ₹1000)</MuiMenuItem>
                    <MuiMenuItem value="18">18%</MuiMenuItem>
                    <MuiMenuItem value="0">0%</MuiMenuItem>
                  </MuiSelectField>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    {t('modals.product.hsnLabel')}
                  </label>
                  <input
                    type="text"
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    placeholder="6103"
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    {t('modals.product.lowAlertLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {t('modals.product.colorsStockTitle')}
              </h4>

              <button
                type="button"
                onClick={() => setShowPresetPicker((prev) => !prev)}
                aria-expanded={showPresetPicker}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" /> {t('modals.product.addColorBtn')}
              </button>
            </div>

            {showPresetPicker && (
              <div className="sd-dropdown-enter rounded-xl border border-emerald-200/80 bg-white p-3 shadow-md space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                    {t('modals.product.quickPresets')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPresetPicker(false)}
                    aria-label={t('common.close')}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_COLORS.map((preset) => {
                    const dot = getDotStyle(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddColor(preset)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400"
                      >
                        <span
                          className={`h-2 w-2 rounded-full border ${dot.border}`}
                          style={{ backgroundColor: dot.hex }}
                        />
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handleAddColor('')}
                  className="w-full rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  {t('modals.product.customColorRow')}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                {t('modals.product.activeSizesLabel')}
              </span>
              {QUICK_SIZE_PRESETS.map((sz) => {
                const isOn = activeSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => toggleSizeOption(sz)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      isOn
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {sz === 'Free Size' ? t('common.freeShort') : sz}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={applyWaistPreset}
                className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  hasAllWaist
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                }`}
              >
                {t('modals.product.waistPresetBtn')}
              </button>

              <div className="inline-flex items-center gap-1 ml-auto">
                <input
                  type="text"
                  value={customSizeInput}
                  onChange={(e) => setCustomSizeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSize();
                    }
                  }}
                  placeholder={t('modals.product.customSizePlaceholder')}
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSize}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  + {t('modals.product.addSizeShort')}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {colorRows.map((row, idx) => {
                const dot = getDotStyle(row.color);
                const rowTotal = activeSizeKeys.reduce(
                  (sum, sz) => sum + Math.max(0, Number(row.sizes?.[sz]) || 0),
                  0
                );

                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 sm:w-36 shrink-0">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full border ${dot.border}`}
                        style={{ backgroundColor: dot.hex }}
                      />
                      <input
                        type="text"
                        list="sellerdesk-color-presets"
                        value={row.color}
                        onChange={(e) => handleColorNameChange(idx, e.target.value)}
                        placeholder={t('modals.product.colorPlaceholder')}
                        className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none border-b border-transparent focus:border-emerald-500 pb-0.5"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSizeKeys.map((sz) => (
                        <div key={sz} className="flex items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {sz === 'Free Size' ? t('common.freeShort') : sz}
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={row.sizes?.[sz] ?? 0}
                            onChange={(e) => handleSizeQtyChange(idx, sz, e.target.value)}
                            aria-label={`${row.color} ${sz}`}
                            className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 tabular-nums">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        {rowTotal} {t('common.pcs')}
                      </span>
                      {colorRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColor(idx)}
                          aria-label={`${t('common.delete')} ${row.color}`}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <datalist id="sellerdesk-color-presets">
                {PRESET_COLORS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 tabular-nums">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.totalStockLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {t('modals.product.colorsSummary', {
                  total: summary.totalPcs,
                  count: summary.activeColors,
                  unit:
                    summary.activeColors === 1
                      ? t('modals.product.colorSingular')
                      : t('modals.product.colorPlural'),
                })}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.lotValueLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                {fmtINR(summary.lotValue)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {t('modals.product.trueUnitCostLabel')}
              </p>
              <p className="mt-1 text-sm sm:text-base font-bold text-emerald-700">
                ₹{summary.trueCostPerPc}/{t('common.pc')}{' '}
                <span className="text-[11px] font-normal text-slate-500">
                  {t('modals.product.inclTagPack')}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {t('modals.product.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
