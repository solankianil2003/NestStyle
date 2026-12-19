import { Printer, Receipt, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import ModalPortal from '../ui/ModalPortal';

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
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function OrderSlipPrintModal({ order, onClose }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!order) return null;

  const businessName = user?.businessName || 'SellerDesk';
  const brandName = user?.brandName || businessName;
  const gstNumber = user?.gstNumber || '';
  const items = order.items || [];
  const fin = order.financials || {};
  const totalQty = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);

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
          className="sd-modal-enter w-full max-w-2xl max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="sd-print-hide flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                <Receipt className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {t('orders.slipTitle')} #{order.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">{t('orders.slipSub')}</p>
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

          <div id="sd-print-root" className="flex-1 overflow-y-auto p-6 bg-slate-50/70">
            <div className="mx-auto max-w-xl rounded-xl border border-slate-300 bg-white p-6 text-slate-900 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-700">
                    {brandName}
                  </p>
                  <h4 className="text-lg font-extrabold text-slate-900">{businessName}</h4>
                  {gstNumber && (
                    <p className="mt-0.5 font-mono text-xs text-slate-600">
                      GSTIN: {gstNumber}
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <span className="inline-block rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-800">
                    {t('orders.packingSlipBadge')}
                  </span>
                  <p className="mt-1.5 font-mono text-xs font-bold text-slate-900">
                    #{order.orderNumber}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {order.platform} · {fmtDate(order.orderDate)}
                  </p>
                </div>
              </div>

              {(order.customerName || order.customerCity || order.customerState) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {t('orders.shipToLabel')}
                  </p>
                  {order.customerName && (
                    <p className="font-bold text-slate-900">{order.customerName}</p>
                  )}
                  {(order.customerCity || order.customerState) && (
                    <p className="text-slate-600">
                      {[order.customerCity, order.customerState].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
              )}

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-2 px-2">#</th>
                    <th className="py-2 px-2">{t('orders.slipItemCol')}</th>
                    <th className="py-2 px-2">SKU</th>
                    <th className="py-2 px-2">Color / Size</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-2 text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-2 font-semibold text-slate-900">
                        {it.productTitle}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-slate-700">{it.sku}</td>
                      <td className="py-2.5 px-2 text-slate-700">
                        {it.color} · <strong>{it.size}</strong>
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-slate-900">
                        {it.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs">
                <div className="text-slate-600">
                  {t('orders.slipTotalQty')}: <strong className="text-slate-900">{totalQty} pcs</strong>
                </div>
                {Number(fin.sellingPrice) > 0 && (
                  <div className="text-slate-600 tabular-nums">
                    {t('orders.slipOrderValue')}:{' '}
                    <strong className="text-slate-900">{fmtINR(fin.sellingPrice)}</strong>
                    {Number(fin.gstAmount) > 0 && (
                      <span className="ml-1.5 text-[11px] text-slate-500">
                        (Incl. GST {fmtINR(fin.gstAmount)})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {order.notes && (
                <p className="border-t border-dashed border-slate-200 pt-2.5 text-[11px] text-slate-500">
                  Note: {order.notes}
                </p>
              )}
            </div>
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
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('orders.printSlipBtn')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
