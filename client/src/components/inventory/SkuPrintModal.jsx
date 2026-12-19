import { useMemo, useState } from 'react';
import { Printer, QrCode, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import ModalPortal from '../ui/ModalPortal';

function BarcodeBars({ code }) {
  const str = String(code || 'SKU').toUpperCase();
  const bars = [];
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    bars.push(((ch * 7 + i * 3) % 3) + 1);
    bars.push(((ch * 11 + i * 5) % 2) + 1);
    bars.push(((ch * 13 + i * 2) % 3) + 1);
  }
  let x = 2;
  const rects = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push({ x, w: w * 1.4 });
    }
    x += w * 1.5;
  });
  const totalW = Math.max(80, x + 2);

  return (
    <svg
      viewBox={`0 0 ${totalW} 26`}
      className="w-full max-w-[170px] h-7"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={0} width={r.w} height={26} fill="#0f172a" />
      ))}
    </svg>
  );
}

export default function SkuPrintModal({ product, onClose }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const variants = useMemo(() => product?.variants || [], [product]);

  const [format, setFormat] = useState('a4');
  const [quantities, setQuantities] = useState(() => {
    const init = {};
    for (const v of variants) {
      init[v._id] = Math.max(1, Math.min(24, Number(v.stock) > 0 ? 2 : 1));
    }
    return init;
  });

  const brandName = user?.brandName || product?.brand || 'SellerDesk';

  const stickers = useMemo(() => {
    const list = [];
    for (const v of variants) {
      const count = Math.max(0, Math.min(100, Number(quantities[v._id]) || 0));
      for (let i = 0; i < count; i += 1) {
        list.push({
          key: `${v._id}-${i}`,
          sku: v.sku,
          color: v.color,
          size: v.size,
          title: product?.title || '',
          hsnCode: product?.hsnCode || '6103',
          gstPct: product?.gstPct ?? 5,
        });
      }
    }
    return list;
  }, [variants, quantities, product]);

  const setQty = (variantId, val) => {
    const n = Math.max(0, Math.min(100, Number(val) || 0));
    setQuantities((prev) => ({ ...prev, [variantId]: n }));
  };

  const handleSetAllByStock = () => {
    const next = {};
    for (const v of variants) {
      next[v._id] = Math.max(0, Math.min(100, Number(v.stock) || 0));
    }
    setQuantities(next);
  };

  return (
    <ModalPortal raw>
      <div
        id="sd-print-backdrop"
        onClick={onClose}
        className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-sm overscroll-contain"
      >
        <div
          id="sd-print-dialog"
          onClick={(e) => e.stopPropagation()}
          className="sd-modal-enter w-full max-w-4xl max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="sd-print-hide flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {t('inventory.printLabelsTitle')}
                </h3>
                <p className="text-xs text-slate-500">
                  {product?.title} · {stickers.length} {t('inventory.labelsReadyCount')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="sd-print-hide border-b border-slate-100 bg-slate-50/70 px-5 py-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setFormat('a4')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    format === 'a4'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('inventory.printFormatA4')}
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('thermal')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    format === 'thermal'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('inventory.printFormatThermal')}
                </button>
              </div>

              <button
                type="button"
                onClick={handleSetAllByStock}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('inventory.printMatchStockBtn')}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
              {variants.map((v) => (
                <div
                  key={v._id}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-800">
                    {v.color} · {v.size}
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-400">
                    ({v.stock} in stock)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={quantities[v._id] ?? 0}
                    onChange={(e) => setQty(v._id, e.target.value)}
                    className="w-12 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-bold text-slate-900 tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          <div
            id="sd-print-root"
            className="flex-1 overflow-y-auto p-5 bg-slate-100/60"
          >
            {stickers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                {t('inventory.printNoStickers')}
              </div>
            ) : (
              <div
                className={
                  format === 'thermal'
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto'
                    : 'grid grid-cols-2 sm:grid-cols-3 gap-3'
                }
              >
                {stickers.map((st) => (
                  <div
                    key={st.key}
                    className="sd-print-break-avoid rounded-xl border border-slate-300 bg-white p-3 text-slate-900 flex flex-col justify-between gap-1.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 truncate">
                          {brandName}
                        </p>
                        <p className="text-xs font-bold text-slate-900 truncate">{st.title}</p>
                      </div>
                      <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-extrabold shrink-0">
                        {st.size}
                      </span>
                    </div>

                    <div className="py-1">
                      <BarcodeBars code={st.sku} />
                      <p className="mt-1 font-mono text-[11px] font-bold tracking-wider text-slate-900 text-center">
                        {st.sku}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-200 pt-1 text-[10px] text-slate-600">
                      <span className="font-semibold">Color: {st.color}</span>
                      <span className="font-mono">
                        HSN {st.hsnCode} · GST {st.gstPct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sd-print-hide flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 bg-white">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.close')}
            </button>
            <button
              type="button"
              disabled={stickers.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('inventory.printNowBtn')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
