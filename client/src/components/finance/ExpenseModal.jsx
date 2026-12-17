import { useEffect, useState } from 'react';
import { Loader2, Receipt, Sparkles, X } from 'lucide-react';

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
    label: 'Stationery Labels',
    title: 'Stationery Shipping Label Printouts',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    label: 'Tape / Stickers',
    title: 'BOPP Tape & Size Stickers',
    category: 'Packaging Purchase',
    platform: 'All',
    paymentMode: 'UPI',
    amount: '',
  },
  {
    label: 'Tempo / Auto',
    title: 'Local Tempo / Lot Pickup Charge',
    category: 'Shipping & Transport',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    label: 'Helper / Tea',
    title: 'Packing Helper / Daily Chai & Misc',
    category: 'Office & Utilities',
    platform: 'All',
    paymentMode: 'Cash',
    amount: '',
  },
  {
    label: 'Polybags Bundle',
    title: 'Courier Polybags Bundle Purchase',
    category: 'Packaging Purchase',
    platform: 'Meesho',
    paymentMode: 'UPI',
    amount: '',
  },
  {
    label: 'Meesho Ads',
    title: 'Meesho Sponsored Catalog Ads',
    category: 'Marketplace Ads',
    platform: 'Meesho',
    paymentMode: 'Marketplace Deduction',
    amount: '',
  },
];

export default function ExpenseModal({ isOpen, initialExpense, initialPreset, onClose, onSave }) {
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
    setTitle(preset.title);
    setCategory(preset.category);
    setPlatform(preset.platform);
    setPaymentMode(preset.paymentMode);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Expense / bill title is required.');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError('Enter a valid non-negative amount.');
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
      setError(err?.response?.data?.error || err?.message || 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isEditing ? 'Edit Expense / Purchase Bill' : 'Add Expense / Daily Kharcha'}
              </h3>
              <p className="text-xs text-slate-500">
                Track both tiny daily spends (tape, printouts, tempo) &amp; large supplier bills.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {!isEditing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                1-Tap Quick Kharcha Presets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_KHARCHA_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                  >
                    + {preset.label}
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
              Expense / Bill Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Stationery Label Printouts / Surat Track Pant Lot"
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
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
              <label className="block text-xs font-semibold text-slate-700">Platform</label>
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
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 150"
                required
                className={`${inputCls} tabular-nums font-bold`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                GST Input Credit (₹)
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
              <label className="block text-xs font-semibold text-slate-700">Date</label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Vendor / Party</label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="Optional"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Invoice / Ref No.</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Optional"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className={inputCls}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Short remark"
              className={inputCls}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
