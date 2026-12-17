import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Loader2,
  Save,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { extractApiError } from '../lib/api';
import PlatformBadge from '../components/ui/PlatformBadge';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const GST_STATE_CODES = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  10: 'Bihar',
  11: 'Sikkim',
  12: 'Arunachal Pradesh',
  13: 'Nagaland',
  14: 'Manipur',
  15: 'Mizoram',
  16: 'Tripura',
  17: 'Meghalaya',
  18: 'Assam',
  19: 'West Bengal',
  20: 'Jharkhand',
  21: 'Odisha',
  22: 'Chhattisgarh',
  23: 'Madhya Pradesh',
  24: 'Gujarat',
  26: 'Dadra & Nagar Haveli',
  27: 'Maharashtra',
  29: 'Karnataka',
  30: 'Goa',
  31: 'Lakshadweep',
  32: 'Kerala',
  33: 'Tamil Nadu',
  34: 'Puducherry',
  35: 'Andaman & Nicobar',
  36: 'Telangana',
  37: 'Andhra Pradesh',
  38: 'Ladakh',
};

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { showSuccess, showError } = useToast();

  const [form, setForm] = useState({
    name: '',
    businessName: 'NextStyle',
    brandName: 'NestStyle',
    gstNumber: '',
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || '',
      businessName: user.businessName || 'NextStyle',
      brandName: user.brandName || 'NestStyle',
      gstNumber: user.gstNumber || '',
      packagingCostPerOrder: user.defaultBufferSettings?.packagingCostPerOrder ?? 12,
      returnBufferPct: user.defaultBufferSettings?.returnBufferPct ?? 15,
      targetMarginPct: user.defaultBufferSettings?.targetMarginPct ?? 20,
    });
  }, [user]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Owner name is required.';
    if (!form.businessName.trim()) next.businessName = 'Business name is required.';
    if (!form.brandName.trim()) next.brandName = 'Brand name is required.';
    const gst = form.gstNumber.trim().toUpperCase();
    if (gst && !GSTIN_REGEX.test(gst)) {
      next.gstNumber = 'Invalid GSTIN format (15 characters expected, e.g. 24AAACC1206D1ZM).';
    }
    if (Number(form.packagingCostPerOrder) < 0) {
      next.packagingCostPerOrder = 'Packaging buffer cannot be negative.';
    }
    if (Number(form.returnBufferPct) < 0 || Number(form.returnBufferPct) > 100) {
      next.returnBufferPct = 'Return buffer must be between 0% and 100%.';
    }
    if (Number(form.targetMarginPct) < 0 || Number(form.targetMarginPct) > 100) {
      next.targetMarginPct = 'Target margin must be between 0% and 100%.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      await updateProfile({
        name: form.name.trim(),
        businessName: form.businessName.trim(),
        brandName: form.brandName.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        defaultBufferSettings: {
          packagingCostPerOrder: Number(form.packagingCostPerOrder) || 0,
          returnBufferPct: Number(form.returnBufferPct) || 0,
          targetMarginPct: Number(form.targetMarginPct) || 0,
        },
      });
      showSuccess('Business profile & buffer settings saved.');
    } catch (err) {
      showError(extractApiError(err, 'Failed to update profile settings.'));
    } finally {
      setSaving(false);
    }
  };

  const normalizedGst = form.gstNumber.trim().toUpperCase();
  const isValidGst = Boolean(normalizedGst && GSTIN_REGEX.test(normalizedGst));
  const gstStateCode = isValidGst ? normalizedGst.slice(0, 2) : '';
  const gstStateName = gstStateCode ? GST_STATE_CODES[gstStateCode] : '';
  const gstBadgeLabel = gstStateName
    ? `${gstStateName} (${gstStateCode}) • Active`
    : 'Valid GSTIN • Active';

  const sampleBaseCost = 170;
  const pCost = Math.max(0, Number(form.packagingCostPerOrder) || 0);
  const retBufRate = Math.max(0, Math.min(100, Number(form.returnBufferPct) || 0));
  const marginRate = Math.max(0, Math.min(80, Number(form.targetMarginPct) || 0));
  const gstRate = 5;

  const baseUnitCost = round2(sampleBaseCost + pCost);
  const returnBufferReserve = round2(baseUnitCost * (retBufRate / 100));
  const requiredNetRevenue = round2(baseUnitCost + returnBufferReserve);
  const gstShareOfListing = gstRate / (100 + gstRate);
  const safeDenom = Math.max(0.08, 1 - gstShareOfListing - marginRate / 100);
  const recommendedPrice = Math.ceil(requiredNetRevenue / safeDenom);
  const gstOutput = round2(recommendedPrice * gstShareOfListing);
  const netProfitPerOrder = round2(recommendedPrice - gstOutput - baseUnitCost);

  const displayBusiness = form.businessName.trim() || 'NextStyle';
  const displayBrand = form.brandName.trim() || 'NestStyle';
  const brandInitial = displayBrand.charAt(0).toUpperCase() || 'N';

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Business Profile &amp; Defaults
        </h2>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          Configure brand identity, GST details, and global packaging/return buffer assumptions
        </p>
      </section>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (8 Cols) */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-8">
          {/* Card 1: Business & Brand Identity */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Business &amp; Brand Identity</h3>
                  <p className="text-xs text-slate-500">
                    Official owner and legal tax credentials
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Account
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700">
                  Owner Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder="Anil Solanki"
                  className={`${inputCls} ${
                    errors.name ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.name && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="set-email" className="block text-xs font-semibold text-slate-700">
                  Account Email
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="set-email"
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-20 text-sm text-slate-500 cursor-not-allowed"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">
                    Login ID
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="set-business"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Legal / GST Name
                </label>
                <input
                  id="set-business"
                  type="text"
                  value={form.businessName}
                  onChange={(e) => handleChange('businessName', e.target.value)}
                  placeholder="NextStyle"
                  className={`${inputCls} ${
                    errors.businessName ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.businessName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.businessName}</p>
                )}
              </div>

              <div>
                <label htmlFor="set-brand" className="block text-xs font-semibold text-slate-700">
                  Store / Brand Name
                </label>
                <input
                  id="set-brand"
                  type="text"
                  value={form.brandName}
                  onChange={(e) => handleChange('brandName', e.target.value)}
                  placeholder="NestStyle"
                  className={`${inputCls} ${
                    errors.brandName ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.brandName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.brandName}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="set-gst" className="block text-xs font-semibold text-slate-700">
                  GSTIN <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="set-gst"
                    type="text"
                    maxLength={15}
                    value={form.gstNumber}
                    onChange={(e) => handleChange('gstNumber', e.target.value.toUpperCase())}
                    placeholder="e.g. 24AAACC1206D1ZM"
                    className={`block w-full rounded-xl border bg-white py-2.5 pl-3.5 text-sm font-mono uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      isValidGst ? 'pr-44' : 'pr-3.5'
                    } ${
                      errors.gstNumber
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                        : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-500/15'
                    }`}
                  />
                  {isValidGst && (
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {gstBadgeLabel}
                    </span>
                  )}
                </div>
                {errors.gstNumber ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.gstNumber}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Used on GST invoices, ITC summaries, and marketplace reconciliation exports.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Card 2: Default Pricing & Buffer Rules */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Sliders className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Default Pricing &amp; Buffer Rules
                </h3>
                <p className="text-xs text-slate-500">
                  Global defaults used for calculators and profit formulas
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="set-pkg" className="block text-xs font-semibold text-slate-700">
                  Default Packaging / Order
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-pkg"
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.packagingCostPerOrder}
                    onChange={(e) => handleChange('packagingCostPerOrder', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    ₹
                  </span>
                </div>
                {errors.packagingCostPerOrder && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.packagingCostPerOrder}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="set-ret" className="block text-xs font-semibold text-slate-700">
                  Default Return Buffer
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-ret"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={form.returnBufferPct}
                    onChange={(e) => handleChange('returnBufferPct', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    %
                  </span>
                </div>
                {errors.returnBufferPct && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.returnBufferPct}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="set-margin" className="block text-xs font-semibold text-slate-700">
                  Target Net Margin
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-margin"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={form.targetMarginPct}
                    onChange={(e) => handleChange('targetMarginPct', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    %
                  </span>
                </div>
                {errors.targetMarginPct && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.targetMarginPct}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-5">
              <span className="text-xs text-slate-500">
                Changes apply instantly to calculators and profit reports.
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 transition-colors"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? 'Saving...' : 'Save Business Profile'}
              </button>
            </div>
          </section>
        </form>

        {/* Right Column (4 Cols): Live Preview + Simulation */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <h3 className="text-sm font-bold text-slate-900">Seller Identity Preview</h3>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-lg font-bold text-white shadow-sm">
                {brandInitial}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 truncate">{displayBrand}</p>
                <p className="text-xs text-slate-500 truncate">
                  Legal: {displayBusiness}
                  {normalizedGst ? ` • GST ${normalizedGst}` : ''}
                </p>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Connected Marketplaces
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PlatformBadge platform="Meesho" />
                <PlatformBadge platform="Flipkart" />
                <PlatformBadge platform="Amazon" />
              </div>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Status: Active Seller
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-600">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Live Buffer Simulation (₹{sampleBaseCost} Cost)
                </h3>
                <p className="text-xs text-slate-500">
                  How defaults apply to a ₹{sampleBaseCost} track pant cost
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Base Wholesale</span>
                <span className="font-semibold text-slate-900">₹{sampleBaseCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Packaging Buffer</span>
                <span className="font-semibold text-slate-900">₹{pCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Return Buffer ({retBufRate}%)</span>
                <span className="font-semibold text-slate-900">
                  ₹{returnBufferReserve.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">GST Output ({gstRate}%)</span>
                <span className="font-semibold text-slate-900">₹{gstOutput.toFixed(2)}</span>
              </div>
            </div>

            <div className="border-t border-emerald-200 pt-4 space-y-2 tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Recommended Price</span>
                <span className="text-lg font-extrabold text-slate-900">₹{recommendedPrice}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800">Net Profit / Order</span>
                <span className="text-sm font-bold text-emerald-700">
                  +₹{netProfitPerOrder.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
