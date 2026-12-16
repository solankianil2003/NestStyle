import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';

const RECIPE_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

export default function RecipeModal({
  isOpen,
  initialRecipe,
  packagingItems,
  onClose,
  onSave,
}) {
  const isEditing = Boolean(initialRecipe?._id);

  const [platform, setPlatform] = useState('Meesho');
  const [name, setName] = useState('');
  const [isDefaultForPlatform, setIsDefaultForPlatform] = useState(true);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialRecipe) {
      setPlatform(initialRecipe.platform || 'Meesho');
      setName(initialRecipe.name || '');
      setIsDefaultForPlatform(initialRecipe.isDefaultForPlatform !== false);
      setRows(
        (initialRecipe.items || []).map((it) => ({
          packagingItem: it.packagingItem?._id || it.packagingItem || '',
          quantityPerOrder: it.quantityPerOrder || 1,
        }))
      );
    } else {
      setPlatform('Meesho');
      setName('Meesho Standard Single Garment Pack');
      setIsDefaultForPlatform(true);
      const firstId = packagingItems[0]?._id || '';
      setRows(firstId ? [{ packagingItem: firstId, quantityPerOrder: 1 }] : []);
    }
  }, [isOpen, initialRecipe, packagingItems]);

  if (!isOpen) return null;

  const pkgMap = new Map(packagingItems.map((it) => [it._id, it]));
  const liveTotalCost = rows.reduce((sum, r) => {
    const item = pkgMap.get(r.packagingItem);
    return sum + (Number(item?.costPerUnit) || 0) * (Number(r.quantityPerOrder) || 0);
  }, 0);

  const handleRowChange = (idx, field, value) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleAddRow = () => {
    const used = new Set(rows.map((r) => r.packagingItem));
    const unused = packagingItems.find((it) => !used.has(it._id)) || packagingItems[0];
    if (!unused) return;
    setRows((prev) => [...prev, { packagingItem: unused._id, quantityPerOrder: 1 }]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Recipe name is required.');
      return;
    }
    if (rows.length === 0 || rows.some((r) => !r.packagingItem || Number(r.quantityPerOrder) <= 0)) {
      setError('Select at least one valid packaging item with quantity > 0.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          platform,
          name: name.trim(),
          isDefaultForPlatform,
          items: rows.map((r) => ({
            packagingItem: r.packagingItem,
            quantityPerOrder: Number(r.quantityPerOrder),
          })),
        },
        initialRecipe?._id
      );
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Failed to save packing recipe.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-sm text-white focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-white">
              {isEditing ? 'Edit Platform Packing Recipe' : 'Create Platform Packing Recipe'}
            </h3>
            <p className="text-xs text-slate-400">
              Define consumables consumed per dispatched order for this marketplace.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          {packagingItems.length === 0 ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Please add packaging consumables in Tab 2 first (or click &ldquo;One-Click Starter
              Kit&rdquo;) before building a recipe.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => {
                      const nextPlat = e.target.value;
                      setPlatform(nextPlat);
                      if (!isEditing) {
                        setName(`${nextPlat} Standard Garment Pack`);
                      }
                    }}
                    className={inputCls}
                  >
                    {RECIPE_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Recipe Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Meesho Standard Track Pant Pack"
                    className={inputCls}
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefaultForPlatform}
                  onChange={(e) => setIsDefaultForPlatform(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#0D101B] text-indigo-600 focus:ring-indigo-500"
                />
                Set as default packing recipe for {platform} orders
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white">Consumables Per Order</h4>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#161B2E] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Item
                  </button>
                </div>

                <div className="space-y-2.5">
                  {rows.map((row, idx) => {
                    const selected = pkgMap.get(row.packagingItem);
                    const lineCost =
                      (Number(selected?.costPerUnit) || 0) * (Number(row.quantityPerOrder) || 0);
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2 rounded-xl border border-white/[0.07] bg-[#0D101B] p-2.5"
                      >
                        <div className="col-span-6 sm:col-span-7">
                          <select
                            value={row.packagingItem}
                            onChange={(e) => handleRowChange(idx, 'packagingItem', e.target.value)}
                            className="w-full rounded-lg border border-white/[0.08] bg-[#161B2E] px-2.5 py-1.5 text-xs text-white"
                          >
                            {packagingItems.map((it) => (
                              <option key={it._id} value={it._id}>
                                {it.name} (₹{Number(it.costPerUnit || 0).toFixed(2)}/{it.unit})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-3 sm:col-span-2">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={row.quantityPerOrder}
                            onChange={(e) =>
                              handleRowChange(idx, 'quantityPerOrder', e.target.value)
                            }
                            className="w-full rounded-lg border border-white/[0.08] bg-[#161B2E] px-2 py-1.5 text-xs text-white tabular-nums"
                          />
                        </div>
                        <div className="col-span-2 text-right text-xs font-semibold text-slate-300 tabular-nums">
                          ₹{lineCost.toFixed(2)}
                        </div>
                        <div className="col-span-1 text-right">
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-indigo-500/25 bg-[#151B33] px-4 py-3">
                <span className="text-sm font-semibold text-indigo-200">
                  Total Packing Cost / Order
                </span>
                <span className="text-lg font-bold text-white tabular-nums">
                  ₹{liveTotalCost.toFixed(2)}
                </span>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 border-t border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/[0.08] bg-[#161B2E] px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            {packagingItems.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEditing ? 'Update Recipe' : 'Save Recipe'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
