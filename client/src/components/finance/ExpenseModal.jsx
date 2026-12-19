import { useEffect, useState } from 'react';
import { Loader2, Receipt, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import InfoTooltip from '../ui/InfoTooltip';
import MuiDatePickerField from '../ui/MuiDatePickerField';
import MuiSelectField, { MuiMenuItem } from '../ui/MuiSelectField';
import ModalPortal from '../ui/ModalPortal';
import { MarketplaceLogo } from '../ui/PlatformBadge';

const CATEGORIES = [
  'Garment Purchase',
  'Packaging Purchase',
  'Marketplace Ads',
  'Shipping & Transport',
  'Office & Utilities',
  'Software & Tools',
  'GST / Tax Payment',
  'Other',
];

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'];
const PAYMENT_MODES = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Marketplace Deduction'];

const QUICK_KHARCHA_PRESETS = [
  {
    labelKey: 'modals.expense.presetLabels',
    titleKey: 'modals.expense.presetLabelsTitle',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    labelKey: 'modals.expense.presetTape',
    titleKey: 'modals.expense.presetTapeTitle',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'UPI',
    amount: '',
  },
  {
    labelKey: 'modals.expense.presetTempo',
    titleKey: 'modals.expense.presetTempoTitle',
    category: 'Shipping & Transport',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    labelKey: 'modals.expense.presetHelper',
    titleKey: 'modals.expense.presetHelperTitle',
    category: 'Office & Utilities',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    labelKey: 'modals.expense.presetPolybags',
    titleKey: 'modals.expense.presetPolybagsTitle',
    category: 'Packaging Purchase',
    platform: 'Meesho',
    paymentMode: 'UPI',
    amount: '',
  },
  {
    labelKey: 'modals.expense.presetAds',
    titleKey: 'modals.expense.presetAdsTitle',
    category: 'Marketplace Ads',
    platform: 'Meesho',
    paymentMode: 'Marketplace Deduction',
    amount: '',
  },
];

export default function ExpenseModal({ isOpen, initialExpense, initialPreset, onClose, onSave }) {
  const { t, tEnum } = useLanguage();
  const isEditing = Boolean(initialExpense?._id);
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Garment Purchase');
  const [platform, setPlatform] = useState('All');
  const [amount, setAmount] = useState('');
  const [gstInputCredit, setGstInputCredit] = useState('0');
  const [vendorName, setVendorName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [expenseDate, setExpenseDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialExpense) {
      setTitle(initialExpense.title || '');
      setCategory(initialExpense.category || 'Garment Purchase');
      setPlatform(initialExpense.platform || 'All');
      setAmount(initialExpense.amount !== undefined ? String(initialExpense.amount) : '');
      setGstInputCredit(String(initialExpense.gstInputCredit ?? 0));
      setVendorName(initialExpense.vendorName || '');
      setInvoiceNumber(initialExpense.invoiceNumber || '');
      setPaymentMode(initialExpense.paymentMode || 'UPI');
      setExpenseDate(
        initialExpense.expenseDate
          ? new Date(initialExpense.expenseDate).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setNotes(initialExpense.notes || '');
    } else if (initialPreset) {
      setTitle(initialPreset.title || '');
      setCategory(initialPreset.category || 'Other');
      setPlatform(initialPreset.platform || 'All');
      setAmount(initialPreset.amount || '');
      setGstInputCredit('0');
      setVendorName('');
      setInvoiceNumber('');
      setPaymentMode(initialPreset.paymentMode || 'Cash');
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setNotes('');
    } else {
      setTitle('');
      setCategory('Garment Purchase');
      setPlatform('All');
      setAmount('');
      setGstInputCredit('0');
      setVendorName('');
      setInvoiceNumber('');
      setPaymentMode('UPI');
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setNotes('');
    }
  }, [isOpen, initialExpense, initialPreset]);

  if (!isOpen) return null;

  const applyPreset = (preset) => {
    setTitle(t(preset.titleKey));
    setCategory(preset.category);
    setPlatform(preset.platform);
    setPaymentMode(preset.paymentMode);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError(t('modals.expense.errTitleReq'));
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError(t('modals.expense.errAmountValid'));
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          category,
          platform,
          amount: amt,
          gstInputCredit: Math.max(0, Number(gstInputCredit) || 0),
          vendorName: vendorName.trim(),
          invoiceNumber: invoiceNumber.trim(),
          paymentMode,
          expenseDate,
          notes: notes.trim(),
        },
        initialExpense?._id
      );
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || t('modals.expense.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <ModalPortal>
      <div className="flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isEditing ? t('modals.expense.editTitle') : t('modals.expense.addTitle')}
              </h3>
              <p className="text-xs text-slate-500">{t('modals.expense.subtitle')}</p>
            </div>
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

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
          {!isEditing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                {t('modals.expense.presetsTitle')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_KHARCHA_PRESETS.map((preset) => (
                  <button
                    key={preset.labelKey}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                  >
                    + {t(preset.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.expense.titleLabel')}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('modals.expense.titlePlaceholder')}
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.categoryLabel')}
              </label>
              <MuiSelectField
                className="mt-1.5"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                ariaLabel={t('modals.expense.categoryLabel')}
              >
                {CATEGORIES.map((c) => (
                  <MuiMenuItem key={c} value={c}>
                    {tEnum('expenseCategory', c)}
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.platformLabel')}
              </label>
              <MuiSelectField
                className="mt-1.5"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                ariaLabel={t('modals.expense.platformLabel')}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.amountLabel')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={t('modals.expense.amountPlaceholder')}
                required
                className={`${inputCls} tabular-nums font-bold`}
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                <span>{t('modals.expense.gstItcLabel')}</span>
                <InfoTooltip text={t('tooltips.itc')} />
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={gstInputCredit}
                onChange={(e) => setGstInputCredit(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.dateLabel')}
              </label>
              <MuiDatePickerField
                className="mt-1.5"
                value={expenseDate}
                onChange={setExpenseDate}
                ariaLabel={t('modals.expense.dateLabel')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.vendorLabel')}
              </label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder={t('common.optional')}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.invoiceLabel')}
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder={t('common.optional')}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('modals.expense.paymentModeLabel')}
              </label>
              <MuiSelectField
                className="mt-1.5"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                ariaLabel={t('modals.expense.paymentModeLabel')}
              >
                {PAYMENT_MODES.map((m) => (
                  <MuiMenuItem key={m} value={m}>
                    {tEnum('paymentMode', m)}
                  </MuiMenuItem>
                ))}
              </MuiSelectField>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('modals.expense.notesLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('modals.expense.notesPlaceholder')}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? t('modals.expense.updateBtn') : t('modals.expense.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
