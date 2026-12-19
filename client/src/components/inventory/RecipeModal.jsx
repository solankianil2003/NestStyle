import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';
import { MarketplaceLogo } from '../ui/PlatformBadge';

const RECIPE_PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

export default function RecipeModal({
  isOpen,
  initialRecipe,
  packagingItems,
  onClose,
  onSave,
}) {
  const { t, tEnum } = useLanguage();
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
      setError(t('modals.recipe.errNameReq'));
      return;
    }
    if (rows.length === 0 || rows.some((r) => !r.packagingItem || Number(r.quantityPerOrder) <= 0)) {
      setError(t('modals.recipe.errItemsReq'));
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
      setError(err?.response?.data?.error || err?.message || t('modals.recipe.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-gradient-to-r from-indigo-50/70 via-white to-sky-50/70 px-5 sm:px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isEditing ? t('modals.recipe.editTitle') : t('modals.recipe.addTitle')}
            </h3>
            <p className="text-xs text-slate-500">
              {t('modals.recipe.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {packagingItems.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              {t('modals.recipe.needPackagingFirst')}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('modals.recipe.platformLabel')}
                  </label>
                  <div className="mt-1">
                    <MuiSelectField
                      value={platform}
                      onChange={(e) => {
                        const nextPlat = e.target.value;
                        setPlatform(nextPlat);
                        if (!isEditing) {
                          setName(
                            t('modals.recipe.defaultRecipeName', {
                              platform: tEnum('platform', nextPlat),
                            })
                          );
                        }
                      }}
                      ariaLabel={t('modals.recipe.platformLabel')}
                    >
                      {RECIPE_PLATFORMS.map((p) => (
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
                    {t('modals.recipe.recipeNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('modals.recipe.recipeNamePlaceholder')}
                    className={inputCls}
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefaultForPlatform}
                  onChange={(e) => setIsDefaultForPlatform(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                {t('modals.recipe.defaultCheckLabel', {
                  platform: tEnum('platform', platform),
                })}
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">
                    {t('modals.recipe.itemsPerOrderTitle')}
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 text-emerald-600" /> {t('modals.recipe.addItemBtn')}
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
                        className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                      >
                        <div className="col-span-6 sm:col-span-7">
                          <MuiSelectField
                            compact
                            value={row.packagingItem}
                            onChange={(e) => handleRowChange(idx, 'packagingItem', e.target.value)}
                          >
                            {packagingItems.length === 0 && (
                              <MuiMenuItem value="" disabled>
                                —
                              </MuiMenuItem>
                            )}
                            {packagingItems.map((it) => (
                              <MuiMenuItem key={it._id} value={it._id}>
                                {it.name} (₹{Number(it.costPerUnit || 0).toFixed(2)}/
                                {tEnum('unit', it.unit)})
                              </MuiMenuItem>
                            ))}
                          </MuiSelectField>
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
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 tabular-nums"
                          />
                        </div>
                        <div className="col-span-2 text-right text-xs font-semibold text-slate-700 tabular-nums">
                          ₹{lineCost.toFixed(2)}
                        </div>
                        <div className="col-span-1 text-right">
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label={t('common.delete')}
                              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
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

              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <span className="text-sm font-semibold text-emerald-900">
                  {t('modals.recipe.totalCostLabel')}
                </span>
                <span className="text-lg font-bold text-emerald-700 tabular-nums">
                  ₹{liveTotalCost.toFixed(2)}
                </span>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            {packagingItems.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEditing ? t('modals.recipe.updateBtn') : t('modals.recipe.saveBtn')}
              </button>
            )}
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
