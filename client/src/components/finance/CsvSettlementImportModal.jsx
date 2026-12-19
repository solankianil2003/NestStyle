import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import api, { extractApiError } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useLanguage } from '../../hooks/useLanguage';
import { downloadCsvTemplate, mapSettlementCsvRows, parseCsvText } from '../../lib/csvParser';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

const PLATFORMS = ['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];

export default function CsvSettlementImportModal({ onClose, onImported }) {
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();
  const fileRef = useRef(null);

  const [defaultPlatform, setDefaultPlatform] = useState('Meesho');
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    try {
      const text = await file.text();
      const { rows } = parseCsvText(text);
      const mapped = mapSettlementCsvRows(rows, defaultPlatform);
      setFileName(file.name);
      setParsedRows(mapped);
    } catch {
      showError(t('orders.csvReadError'));
      setParsedRows([]);
    }
  };

  const handleDownloadSample = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvTemplate(
      'sellerdesk-payouts-template.csv',
      ['UTR', 'Payment Date', 'Platform', 'Order ID', 'Final Settlement Amount', 'TDS'],
      [
        ['UTR8892011', today, 'Meesho', `MEE-${today.replace(/-/g, '')}-101`, 342, 3.5],
        ['UTR8892011', today, 'Meesho', `MEE-${today.replace(/-/g, '')}-102`, 289, 3.0],
      ]
    );
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setSubmitting(true);
    try {
      const { data } = await api.post('/api/settlements/bulk-import', {
        rows: parsedRows.slice(0, 500),
        defaultPlatform,
      });
      setResult(data);
      if (data.createdCount > 0) {
        showSuccess(
          t('expenses.csvPayoutImportSuccess', {
            count: data.createdCount,
            linked: data.linkedOrdersCount || 0,
          })
        );
        if (onImported) onImported();
      }
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal onBackdropClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="sd-modal-enter w-full max-w-2xl max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {t('expenses.csvPayoutImportTitle')}
              </h3>
              <p className="text-xs text-slate-500">{t('expenses.csvPayoutImportSub')}</p>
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

        <div className="overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('orders.csvDefaultPlatform')}
              </label>
              <MuiSelectField
                value={defaultPlatform}
                onChange={(e) => setDefaultPlatform(e.target.value)}
                ariaLabel={t('orders.csvDefaultPlatform')}
              >
                {PLATFORMS.map((p) => (
                  <MuiMenuItem key={p} value={p}>
                    {tEnum('platform', p)}
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-sky-600" />
                {t('orders.csvSampleBtn')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center space-y-2.5">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              {fileName ? fileName : t('orders.csvChooseFileBtn')}
            </button>
            <p className="text-[11px] text-slate-500">{t('expenses.csvPayoutColHint')}</p>
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800">
                {t('orders.csvPreviewReady', { count: parsedRows.length })}
              </p>
              <div className="max-h-44 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2">UTR / Ref</th>
                      <th className="px-2.5 py-2">Order ID</th>
                      <th className="px-2.5 py-2 text-right">Amount</th>
                      <th className="px-2.5 py-2 text-right">TDS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 12).map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-2.5 py-1.5 font-mono text-slate-800">
                          {row.settlementRef || 'Auto'}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-600">
                          {row.orderNumber || '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                          ₹{row.totalAmount}
                        </td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums">₹{row.tdsDeducted}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
              <p className="font-bold text-emerald-900">
                {t('expenses.csvPayoutResultLine', {
                  created: result.createdCount,
                  linked: result.linkedOrdersCount || 0,
                  skipped: result.skippedDuplicates,
                })}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5 bg-slate-50/60">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('common.close')}
          </button>
          <button
            type="button"
            disabled={submitting || parsedRows.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {t('orders.csvImportRunBtn', { count: parsedRows.length })}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
