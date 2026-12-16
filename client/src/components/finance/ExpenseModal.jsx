import { useEffect, useState } from 'react';
import { Loader2, Receipt, X } from 'lucide-react';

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

export default function ExpenseModal({ isOpen, initialExpense, onClose, onSave }) {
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
  }, [isOpen, initialExpense]);

  if (!isOpen) return null;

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
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <Receipt className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white">
              {isEditing ? 'Edit Expense / Purchase Bill' : 'Add Expense / Purchase Bill'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Expense / Bill Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Surat Saroli 4-Way Lycra Lot (30 pcs)"
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Bill Amount (₹) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="5100"
                required
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">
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
              <label className="block text-xs font-semibold text-slate-300">Bill Date</label>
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
              <label className="block text-xs font-semibold text-slate-300">Vendor / Party</label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Saroli Mills"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Invoice No.</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="INV-104"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300">Payment Mode</label>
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
            <label className="block text-xs font-semibold text-slate-300">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Transport remarks / GST bill details"
              className={inputCls}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 border-t border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto justify-center inline-flex items-center rounded-xl border border-white/[0.08] bg-[#161B2E] px-4 py-2.5 sm:py-2 text-sm font-semibold text-slate-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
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
