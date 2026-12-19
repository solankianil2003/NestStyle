import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';
import { MarketplaceLogo } from '../ui/PlatformBadge';

const CATEGORIES = [
  'Platform Polybag',
  'Garment Cover',
  'Tags & Labels',
  'Tape & Stickers',
  'Inserts & Cards',
  'Other',
];

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon'];
const UNITS = ['pcs', 'rolls', 'meters', 'sheets'];

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function PackagingModal({ isOpen, initialItem, onClose, onSave }) {
  const { t, tEnum } = useLanguage();
  const isEditing = Boolean(initialItem?._id);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Platform Polybag');
  const [platform, setPlatform] = useState('All');
  const [unit, setUnit] = useState('pcs');
  const [currentStock, setCurrentStock] = useState(100);
  const [stockTouched, setStockTouched] = useState(false);
  const [lowStockThreshold, setLowStockThreshold] = useState(50);
  const [lastBundleQty, setLastBundleQty] = useState(100);
  const [lastBundleCost, setLastBundleCost] = useState('');
  const [manualCostPerUnit, setManualCostPerUnit] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialItem) {
      const initUnit = initialItem.unit || 'pcs';
      const defaultBundle =
        Number(initialItem.lastBundleQty) > 1
          ? Number(initialItem.lastBundleQty)
          : initUnit === 'pcs' || initUnit === 'sheets'
            ? 100
            : 1;
      setName(initialItem.name || '');
      setCategory(initialItem.category || 'Platform Polybag');
      setPlatform(initialItem.platform || 'All');
      setUnit(initUnit);
      setCurrentStock(initialItem.currentStock ?? 0);
      setStockTouched(true);
      setLowStockThreshold(initialItem.lowStockThreshold ?? 50);
      setLastBundleQty(defaultBundle);
      setLastBundleCost(initialItem.lastBundleCost > 0 ? String(initialItem.lastBundleCost) : '');
      setManualCostPerUnit(
        Number(initialItem.costPerUnit) > 0 ? String(initialItem.costPerUnit) : ''
      );
      setNotes(initialItem.notes || '');
    } else {
      setName('');
      setCategory('Platform Polybag');
      setPlatform('All');
      setUnit('pcs');
      setCurrentStock(100);
      setStockTouched(false);
      setLowStockThreshold(50);
      setLastBundleQty(100);
      setLastBundleCost('');
      setManualCostPerUnit('');
      setNotes('');
    }
  }, [isOpen, initialItem]);

  if (!isOpen) return null;

  const numBundleQty = Math.max(1, Number(lastBundleQty) || 1);
  const numBundleCost = Math.max(0, Number(lastBundleCost) || 0);
  const autoCpuNum = numBundleCost > 0 ? numBundleCost / numBundleQty : 0;
  const autoCpu = autoCpuNum.toFixed(2);
  const effectiveCpu =
    manualCostPerUnit !== '' ? Math.max(0, Number(manualCostPerUnit) || 0) : autoCpuNum;
  const stockNum = Math.max(0, Number(currentStock) || 0);
  const previewStockValue = stockNum * effectiveCpu;

  const isSuspiciousPerPiece =
    (unit === 'pcs' || unit === 'sheets') &&
    stockNum >= 10 &&
    effectiveCpu >= 20 &&
    (numBundleQty <= 1 || manualCostPerUnit !== '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError(t('modals.packaging.errNameReq'));
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          category,
          platform,
          unit,
          currentStock: stockNum,
          lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
          lastBundleQty: numBundleQty,
          lastBundleCost: numBundleCost,
          costPerUnit:
            manualCostPerUnit !== ''
              ? Math.max(0, Number(manualCostPerUnit) || 0)
              : Number(autoCpuNum.toFixed(4)),
          notes: notes.trim(),
        },
        initialItem?._id
      );
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.packaging.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  const unitDisplay = tEnum('unit', unit);

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-white to-emerald-50/70 px-5 sm:px-6 py-4">
          <h3 className="text-lg font-bold text-slate-900">
            {isEditing ? t('modals.packaging.editTitle') : t('modals.packaging.addTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.packaging.itemNameLabel')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('modals.packaging.itemNamePlaceholder')}
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.categoryLabel')}
              </label>
              <div className="mt-1">
                <MuiSelectField
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  ariaLabel={t('modals.packaging.categoryLabel')}
                >
                  {CATEGORIES.map((c) => (
                    <MuiMenuItem key={c} value={c}>
                      {tEnum('packagingCategory', c)}
                    </MuiMenuItem>
                  ))}
                </MuiSelectField>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.platformLabel')}
              </label>
              <div className="mt-1">
                <MuiSelectField
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  ariaLabel={t('modals.packaging.platformLabel')}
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
                {t('modals.packaging.unitLabel')}
              </label>
              <div className="mt-1">
                <MuiSelectField
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  ariaLabel={t('modals.packaging.unitLabel')}
                >
                  {UNITS.map((u) => (
                    <MuiMenuItem key={u} value={u}>
                      {tEnum('unit', u)}
                    </MuiMenuItem>
                  ))}
                </MuiSelectField>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.bundleQtyLabel')} ({unitDisplay})
              </label>
              <input
                type="number"
                min="1"
                value={lastBundleQty}
                onChange={(e) => {
                  const val = e.target.value;
                  setLastBundleQty(val);
                  setManualCostPerUnit('');
                  if (!isEditing && !stockTouched) {
                    setCurrentStock(val);
                  }
                }}
                placeholder="100"
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.bundleCostLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={lastBundleCost}
                onChange={(e) => {
                  setLastBundleCost(e.target.value);
                  setManualCostPerUnit('');
                }}
                placeholder="200"
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.costPerUnitLabel', { unit: unitDisplay })}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={manualCostPerUnit}
                onChange={(e) => setManualCostPerUnit(e.target.value)}
                placeholder={t('modals.packaging.autoCpuPlaceholder', { cpu: autoCpu })}
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.openingStockLabel', { unit: unitDisplay })}
              </label>
              <input
                type="number"
                min="0"
                value={currentStock}
                onChange={(e) => {
                  setStockTouched(true);
                  setCurrentStock(e.target.value);
                }}
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.lowStockAlertLabel', { unit: unitDisplay })}
              </label>
              <input
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className={`${inputCls} tabular-nums font-semibold`}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs tabular-nums space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600">
                {stockNum.toLocaleString('en-IN')} {unitDisplay} ×{' '}
                <strong className="text-slate-900">₹{effectiveCpu.toFixed(2)}</strong> / {unitDisplay}
              </span>
              <span className="font-bold text-emerald-700">
                = {fmtINR(previewStockValue)}
              </span>
            </div>
            {isSuspiciousPerPiece && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  1 {unitDisplay} rate ₹{effectiveCpu.toFixed(2)} aa raha hai (total {fmtINR(previewStockValue)}). Agar 1 packet ({stockNum} {unitDisplay}) ka total rate ₹{effectiveCpu} tha, to <strong>Bundle Qty = {stockNum}</strong> aur <strong>Bundle Cost = {effectiveCpu}</strong> daalein aur Cost/{unitDisplay} khali chhodein (Auto: ₹{(effectiveCpu / stockNum).toFixed(2)}).
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.packaging.notesLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('modals.packaging.notesPlaceholder')}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? t('modals.packaging.saveItemBtn') : t('modals.packaging.addItemBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
