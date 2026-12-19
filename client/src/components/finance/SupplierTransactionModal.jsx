import { useEffect, useState } from 'react';
import { Loader2, Wallet, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';

const ENTRY_TYPES = ['payment', 'bill', 'opening_due'];
const PAYMENT_MODES = ['UPI', 'Bank Transfer', 'Cash', 'Card'];

export default function SupplierTransactionModal({
  isOpen,
  initialSupplier = '',
  initialType = 'payment',
  existingSuppliers = [],
  onClose,
  onSave,
}) {
  const { t, tEnum } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);

  const [supplierName, setSupplierName] = useState('');
  const [entryType, setEntryType] = useState('payment');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSupplierName(initialSupplier || '');
    setEntryType(ENTRY_TYPES.includes(initialType) ? initialType : 'payment');
    setAmount('');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentMode('UPI');
    setReference('');
    setNotes('');
  }, [isOpen, initialSupplier, initialType]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanName = supplierName.trim();
    const numAmt = Number(amount);

    if (!cleanName) {
      setError(t('expenses.khataErrSupplierReq'));
      return;
    }
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError(t('expenses.khataErrAmountReq'));
      return;
    }

    setSaving(true);
    try {
      await onSave({
        supplierName: cleanName,
        entryType,
        amount: numAmt,
        paymentDate,
        paymentMode,
        reference: reference.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || t('common.genericError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal onBackdropClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="sd-modal-enter w-full max-w-lg max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {t('expenses.khataModalTitle')}
              </h3>
              <p className="text-xs text-slate-500">{t('expenses.khataModalSub')}</p>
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

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t('expenses.khataSupplierLabel')} *
            </label>
            <input
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder={t('expenses.khataSupplierPlaceholder')}
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            {existingSuppliers.length > 0 && !initialSupplier && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {existingSuppliers.slice(0, 6).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSupplierName(name)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      supplierName === name
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.khataTypeLabel')}
              </label>
              <MuiSelectField
                value={entryType}
                onChange={(e) => setEntryType(e.target.value)}
                ariaLabel={t('expenses.khataTypeLabel')}
              >
                <MuiMenuItem value="payment">{t('expenses.khataTypePayment')}</MuiMenuItem>
                <MuiMenuItem value="bill">{t('expenses.khataTypeBill')}</MuiMenuItem>
                <MuiMenuItem value="opening_due">{t('expenses.khataTypeOpeningDue')}</MuiMenuItem>
              </MuiSelectField>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.khataAmountLabel')} *
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.khataDateLabel')}
              </label>
              <MuiDatePickerField
                value={paymentDate}
                onChange={setPaymentDate}
                ariaLabel={t('expenses.khataDateLabel')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.colMode')}
              </label>
              <MuiSelectField
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                ariaLabel={t('expenses.colMode')}
              >
                {PAYMENT_MODES.map((m) => (
                  <MuiMenuItem key={m} value={m}>
                    {tEnum('paymentMode', m)}
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.khataRefLabel')}
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={t('expenses.khataRefPlaceholder')}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('expenses.khataNotesLabel')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('common.optional')}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? t('common.saving') : t('expenses.khataSaveBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
