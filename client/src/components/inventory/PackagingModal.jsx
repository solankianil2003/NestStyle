import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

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

export default function PackagingModal({ isOpen, initialItem, onClose, onSave }) {
  const { t, tEnum } = useLanguage();
  const isEditing = Boolean(initialItem?._id);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Platform Polybag');
  const [platform, setPlatform] = useState('All');
  const [unit, setUnit] = useState('pcs');
  const [currentStock, setCurrentStock] = useState(0);
  const [lowStockThreshold, setLowStockThreshold] = useState(50);
  const [lastBundleQty, setLastBundleQty] = useState(100);
  const [lastBundleCost, setLastBundleCost] = useState(0);
  const [manualCostPerUnit, setManualCostPerUnit] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialItem) {
      setName(initialItem.name || '');
      setCategory(initialItem.category || 'Platform Polybag');
      setPlatform(initialItem.platform || 'All');
      setUnit(initialItem.unit || 'pcs');
      setCurrentStock(initialItem.currentStock ?? 0);
      setLowStockThreshold(initialItem.lowStockThreshold ?? 50);
      setLastBundleQty(initialItem.lastBundleQty || 100);
      setLastBundleCost(initialItem.lastBundleCost ?? 0);
      setManualCostPerUnit(
        initialItem.costPerUnit !== undefined ? String(initialItem.costPerUnit) : ''
      );
      setNotes(initialItem.notes || '');
    } else {
      setName('');
      setCategory('Platform Polybag');
      setPlatform('All');
      setUnit('pcs');
      setCurrentStock(0);
      setLowStockThreshold(50);
      setLastBundleQty(100);
      setLastBundleCost(0);
      setManualCostPerUnit('');
      setNotes('');
    }
  }, [isOpen, initialItem]);

  if (!isOpen) return null;

  const autoCpu =
    Number(lastBundleQty) > 0 && Number(lastBundleCost) > 0
      ? (Number(lastBundleCost) / Number(lastBundleQty)).toFixed(2)
      : '0.00';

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
          ...(!isEditing ? { currentStock: Math.max(0, Number(currentStock) || 0) } : {}),
          lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
          lastBundleQty: Math.max(1, Number(lastBundleQty) || 1),
          lastBundleCost: Math.max(0, Number(lastBundleCost) || 0),
          ...(manualCostPerUnit !== '' ? { costPerUnit: Math.max(0, Number(manualCostPerUnit)) } : {}),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {tEnum('packagingCategory', c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.platformLabel')}
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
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
                {t('modals.packaging.unitLabel')}
              </label>
              <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {tEnum('unit', u)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!isEditing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('modals.packaging.openingStockLabel', { unit: unitDisplay })}
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentStock}
                  onChange={(e) => setCurrentStock(e.target.value)}
                  className={`${inputCls} tabular-nums font-semibold`}
                />
              </div>
            )}
            <div className={isEditing ? 'col-span-2' : ''}>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.packaging.bundleQtyLabel')}
              </label>
              <input
                type="number"
                min="1"
                value={lastBundleQty}
                onChange={(e) => {
                  setLastBundleQty(e.target.value);
                  setManualCostPerUnit('');
                }}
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
    </div>
  );
}
