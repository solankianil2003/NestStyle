import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';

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
      setError('Packaging item name is required.');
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
      setError(err?.response?.data?.error || err?.message || 'Failed to save packaging item.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <h3 className="text-lg font-bold text-white">
            {isEditing ? 'Edit Packaging Consumable' : 'Add Packaging Consumable'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300">Item Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Meesho Courier Polybag (10x12)"
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className={inputCls}
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Unit</label>
              <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!isEditing && (
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Opening Stock ({unit})
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentStock}
                  onChange={(e) => setCurrentStock(e.target.value)}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            )}
            <div className={isEditing ? 'col-span-2' : ''}>
              <label className="block text-xs font-semibold text-slate-300">
                Low Stock Alert ({unit})
              </label>
              <input
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300">Bundle Qty</label>
              <input
                type="number"
                min="1"
                value={lastBundleQty}
                onChange={(e) => {
                  setLastBundleQty(e.target.value);
                  setManualCostPerUnit('');
                }}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Bundle Cost (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={lastBundleCost}
                onChange={(e) => {
                  setLastBundleCost(e.target.value);
                  setManualCostPerUnit('');
                }}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Cost / {unit} (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={manualCostPerUnit}
                onChange={(e) => setManualCostPerUnit(e.target.value)}
                placeholder={`Auto: ₹${autoCpu}`}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Supplier or size spec"
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/[0.08] bg-[#161B2E] px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Item' : 'Add Packaging Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
