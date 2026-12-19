import { FileSpreadsheet, Printer, X } from 'lucide-react';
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

export default function GstPrintModal({ report, onClose }) {
  const { t, tEnum } = useLanguage();
  if (!report) return null;

  const s = report.summary || {};
  const hsnRows = report.hsnBreakdown || [];
  const platRows = report.platformSummary || [];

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
          className="sd-modal-enter w-full max-w-3xl max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="sd-print-hide flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {t('expenses.gstPrintTitle', { month: report.month })}
                </h3>
                <p className="text-xs text-slate-500">{t('expenses.gstPrintSub')}</p>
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
            <div className="mx-auto max-w-2xl rounded-xl border border-slate-300 bg-white p-6 text-slate-900 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-indigo-700">
                    {report.brandName}
                  </p>
                  <h4 className="text-lg font-extrabold text-slate-900">{report.businessName}</h4>
                  <p className="mt-0.5 font-mono text-xs text-slate-600">
                    GSTIN: {report.gstNumber || t('expenses.gstNotSet')}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-800">
                    {t('expenses.gstCaBadge')}
                  </span>
                  <p className="mt-1.5 font-mono text-sm font-bold text-slate-900">
                    {report.month}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t('expenses.gstTaxableSales')}</p>
                  <p className="mt-1 font-bold text-slate-900">{fmtINR(s.taxableSales)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t('expenses.gstOutputTax')}</p>
                  <p className="mt-1 font-bold text-indigo-700">{fmtINR(s.outputGst)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t('expenses.gstInputItc')}</p>
                  <p className="mt-1 font-bold text-emerald-700">{fmtINR(s.inputGstItc)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t('expenses.gstNetPayable')}</p>
                  <p className="mt-1 font-bold text-slate-900">{fmtINR(s.netGstPayable)}</p>
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {t('expenses.gstHsnTableTitle')}
                </h5>
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                      <th className="py-2 px-2">HSN</th>
                      <th className="py-2 px-2 text-right">GST %</th>
                      <th className="py-2 px-2 text-right">Units</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">CGST</th>
                      <th className="py-2 px-2 text-right">SGST</th>
                      <th className="py-2 px-2 text-right">Total GST</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {hsnRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-slate-500">
                          {t('expenses.gstNoHsnRows')}
                        </td>
                      </tr>
                    ) : (
                      hsnRows.map((row) => (
                        <tr key={`${row.hsnCode}-${row.gstPct}`}>
                          <td className="py-2 px-2 font-mono font-semibold">{row.hsnCode}</td>
                          <td className="py-2 px-2 text-right">{row.gstPct}%</td>
                          <td className="py-2 px-2 text-right">{row.units}</td>
                          <td className="py-2 px-2 text-right">{fmtINR(row.taxableValue)}</td>
                          <td className="py-2 px-2 text-right">{fmtINR(row.cgst)}</td>
                          <td className="py-2 px-2 text-right">{fmtINR(row.sgst)}</td>
                          <td className="py-2 px-2 text-right font-bold">{fmtINR(row.outputGst)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {platRows.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    {t('expenses.gstPlatformTableTitle')}
                  </h5>
                  <table className="w-full text-left text-xs border-collapse tabular-nums">
                    <thead>
                      <tr className="border-y border-slate-300 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                        <th className="py-2 px-2">{t('expenses.colPlatform')}</th>
                        <th className="py-2 px-2 text-right">{t('common.orders')}</th>
                        <th className="py-2 px-2 text-right">{t('expenses.gstGrossSales')}</th>
                        <th className="py-2 px-2 text-right">{t('expenses.gstBankSettled')}</th>
                        <th className="py-2 px-2 text-right">TDS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {platRows.map((row) => (
                        <tr key={row.platform}>
                          <td className="py-2 px-2 font-semibold">{tEnum('platform', row.platform)}</td>
                          <td className="py-2 px-2 text-right">{row.ordersCount}</td>
                          <td className="py-2 px-2 text-right">{fmtINR(row.grossSales)}</td>
                          <td className="py-2 px-2 text-right font-semibold">{fmtINR(row.bankSettled)}</td>
                          <td className="py-2 px-2 text-right">{fmtINR(row.tdsDeducted)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2 tabular-nums">
                <span>
                  {t('expenses.gstTdsFooter', {
                    tds: fmtINR(s.tdsCredit),
                    bills: fmtINR(s.purchaseBillsTotal),
                  })}
                </span>
                <span>
                  {t('expenses.gstOrdersFooter', {
                    active: s.activeOrdersCount || 0,
                    ret: s.returnedOrdersCount || 0,
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="sd-print-hide flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 bg-slate-50/60">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('orders.printNowBtn')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
