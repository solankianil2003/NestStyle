import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import api, { extractApiError } from '../lib/api';
import brand from '../config/brand';
import PlatformBadge from '../components/ui/PlatformBadge';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import InfoTooltip from '../components/ui/InfoTooltip';
import { evaluateListingEconomics, solveRecommendedPrice } from '../lib/listingEconomics';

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

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, currentLanguage, languages, lang, setLang } = useLanguage();

  const [form, setForm] = useState({
    name: '',
    businessName: brand.defaultBusinessName,
    brandName: brand.defaultBrandName,
    gstNumber: '',
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  const [resetForm, setResetForm] = useState({ password: '', confirmation: '' });
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || '',
      businessName: user.businessName || brand.defaultBusinessName,
      brandName: user.brandName || brand.defaultBrandName,
      gstNumber: user.gstNumber || '',
      packagingCostPerOrder: user.defaultBufferSettings?.packagingCostPerOrder ?? 7.5,
      returnBufferPct: user.defaultBufferSettings?.returnBufferPct ?? 12,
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
    if (!form.name.trim()) next.name = t('settings.errOwnerReq');
    if (!form.businessName.trim()) next.businessName = t('settings.errBizReq');
    if (!form.brandName.trim()) next.brandName = t('settings.errBrandReq');
    const gst = form.gstNumber.trim().toUpperCase();
    if (gst && !GSTIN_REGEX.test(gst)) {
      next.gstNumber = t('settings.errGstinInvalid', { sample: brand.sampleGstin });
    }
    if (Number(form.packagingCostPerOrder) < 0) {
      next.packagingCostPerOrder = t('settings.errPackNeg');
    }
    if (Number(form.returnBufferPct) < 0 || Number(form.returnBufferPct) > 100) {
      next.returnBufferPct = t('settings.errRetRange');
    }
    if (Number(form.targetMarginPct) < 0 || Number(form.targetMarginPct) > 100) {
      next.targetMarginPct = t('settings.errMarginRange');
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
      showSuccess(t('settings.toastProfileSaved'));
    } catch (err) {
      showError(extractApiError(err, t('settings.profileUpdateFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwError('');

    if (user?.isDemo) {
      setPwError(t('settings.errDemoPw'));
      return;
    }
    if (!pwForm.currentPassword) {
      setPwError(t('settings.errCurPwReq'));
      return;
    }
    if (pwForm.newPassword.length < 8) {
      setPwError(t('settings.errNewPwMin8'));
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError(t('settings.errPwMismatch'));
      return;
    }

    setPwSaving(true);
    try {
      await api.put('/api/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showSuccess(t('settings.toastPwUpdated'));
    } catch (err) {
      const msg = extractApiError(err, t('settings.pwUpdateFailed'));
      setPwError(msg);
      showError(msg);
    } finally {
      setPwSaving(false);
    }
  };

  const handleResetWorkspace = async (e) => {
    e.preventDefault();
    setResetError('');

    if (user?.isDemo) {
      setResetError(t('settings.errDemoReset'));
      return;
    }
    if (!resetForm.password) {
      setResetError(t('settings.errResetPwReq'));
      return;
    }
    if (resetForm.confirmation.trim().toUpperCase() !== 'RESET') {
      setResetError(t('settings.errResetConfirm'));
      return;
    }

    setResetting(true);
    try {
      const { data } = await api.post('/api/auth/reset-workspace', {
        password: resetForm.password,
        confirmation: resetForm.confirmation.trim().toUpperCase(),
      });
      setResetForm({ password: '', confirmation: '' });
      showSuccess(
        t('settings.toastResetDone', { count: data?.deleted?.totalDeleted ?? 0 })
      );
    } catch (err) {
      const msg = extractApiError(err, t('settings.resetFailed'));
      setResetError(msg);
      showError(msg);
    } finally {
      setResetting(false);
    }
  };

  const normalizedGst = form.gstNumber.trim().toUpperCase();
  const isValidGst = Boolean(normalizedGst && GSTIN_REGEX.test(normalizedGst));
  const gstStateCode = isValidGst ? normalizedGst.slice(0, 2) : '';
  const gstStateName = gstStateCode ? GST_STATE_CODES[gstStateCode] : '';
  const gstBadgeLabel = gstStateName
    ? t('settings.stateActive', { state: gstStateName, code: gstStateCode })
    : t('settings.validGstinActive');

  const sampleBaseCost = 170;
  const pCost = Math.max(0, Number(form.packagingCostPerOrder) || 0);
  const retBufRate = Math.max(0, Math.min(60, Number(form.returnBufferPct) || 0));
  const marginRate = Math.max(0, Math.min(65, Number(form.targetMarginPct) || 0));
  const gstRate = 5;
  const sampleDtoPct = 8;
  const sampleReverseReturnFee = 155;
  const sampleForwardShipFee = 61;

  const { recommendedPrice } = solveRecommendedPrice({
    wCost: sampleBaseCost,
    tagCost: 0,
    packCost: pCost,
    gstRate,
    commRate: 0,
    closingFee: 0,
    forwardShipFee: sampleForwardShipFee,
    shipDeductedFromSeller: false,
    rtoPct: retBufRate,
    dtoPct: sampleDtoPct,
    reverseReturnFee: sampleReverseReturnFee,
    targetMarginPct: marginRate,
  });

  const simEval = evaluateListingEconomics({
    sellingPrice: recommendedPrice,
    wCost: sampleBaseCost,
    tagCost: 0,
    packCost: pCost,
    gstRate,
    commRate: 0,
    closingFee: 0,
    forwardShipFee: sampleForwardShipFee,
    shipDeductedFromSeller: false,
    rtoPct: retBufRate,
    dtoPct: sampleDtoPct,
    reverseReturnFee: sampleReverseReturnFee,
  });

  const returnBufferReserve = simEval.avgReturnLossPerOrder;
  const gstOutput = simEval.gstDeduction;
  const netProfitPerOrder = simEval.trueProfitPerOrder;

  const displayBusiness = form.businessName.trim() || brand.defaultBusinessName;
  const displayBrand = form.brandName.trim() || brand.defaultBrandName;
  const brandInitial = displayBrand.charAt(0).toUpperCase() || 'N';

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          {t('settings.title')}
        </h2>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
          {t('settings.subtitle')}
        </p>
      </section>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (8 Cols) */}
        <div className="space-y-6 lg:col-span-8">
          <form onSubmit={handleSubmit} className="space-y-6">
          {/* Card 1: Business & Brand Identity */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.identityTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('settings.identitySub')}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {t('settings.verifiedAccount')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700">
                  {t('settings.ownerName')}
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder={brand.sampleOwnerName}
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
                  {t('settings.accountEmail')}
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
                    {t('settings.loginId')}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="set-business"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t('settings.legalName')}
                </label>
                <input
                  id="set-business"
                  type="text"
                  value={form.businessName}
                  onChange={(e) => handleChange('businessName', e.target.value)}
                  placeholder={brand.defaultBusinessName}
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
                  {t('settings.brandName')}
                </label>
                <input
                  id="set-brand"
                  type="text"
                  value={form.brandName}
                  onChange={(e) => handleChange('brandName', e.target.value)}
                  placeholder={brand.defaultBrandName}
                  className={`${inputCls} ${
                    errors.brandName ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.brandName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.brandName}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="set-gst" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <span>
                    {t('settings.gstinOptional')}{' '}
                    <span className="font-normal text-slate-400">({t('common.optional')})</span>
                  </span>
                  <InfoTooltip text={t('tooltips.gst')} />
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="set-gst"
                    type="text"
                    maxLength={15}
                    value={form.gstNumber}
                    onChange={(e) => handleChange('gstNumber', e.target.value.toUpperCase())}
                    placeholder={`e.g. ${brand.sampleGstin}`}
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
                    {t('settings.gstHelper')}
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
                  {t('settings.bufferRulesTitle')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('settings.bufferRulesSub')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="set-pkg" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{t('settings.defaultPackOrder')}</span>
                  <InfoTooltip text={t('tooltips.packCost')} />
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
                <label htmlFor="set-ret" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{t('settings.defaultReturnBuffer')}</span>
                  <InfoTooltip text={t('tooltips.returnBuffer')} />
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
                  {t('settings.targetMargin')}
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
                {t('settings.bufferHelper')}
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
                {saving ? t('common.saving') : t('settings.saveProfileBtn')}
              </button>
            </div>
          </section>
        </form>

          {/* Language & Easy Terms Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.languageTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('settings.languageSub')}</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {t('settings.activeLangBadge', { lang: currentLanguage.nativeLabel })}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-700">
                  {t('settings.hubCoverageLabel', { hub: currentLanguage.hubNote })}
                </p>
                <p className="text-[11px] text-slate-500">{t('settings.langSavedClientNote')}</p>
              </div>
              <LanguageSwitcher variant="header" align="right" />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {(languages || []).map((item) => {
                const selected = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.nativeLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card 3: Account Security / Change Password */}
          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.securityTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('settings.securitySub')}
                  </p>
                </div>
              </div>

              {user?.isDemo ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {t('settings.demoSandboxLocked')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {t('settings.bcryptProtected')}
                </span>
              )}
            </div>

            {user?.isDemo && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                {t('settings.demoPwNotice')}
              </div>
            )}

            {pwError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {pwError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pw-current" className="block text-xs font-semibold text-slate-700">
                  {t('settings.currentPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-current"
                    type={showPw.current ? 'text' : 'password'}
                    disabled={Boolean(user?.isDemo)}
                    value={pwForm.currentPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                    placeholder={t('settings.currentPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(user?.isDemo)}
                    onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.current ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.current ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pw-new" className="block text-xs font-semibold text-slate-700">
                  {t('settings.newPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-new"
                    type={showPw.next ? 'text' : 'password'}
                    disabled={Boolean(user?.isDemo)}
                    value={pwForm.newPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, newPassword: e.target.value }))
                    }
                    placeholder={t('settings.min8Placeholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(user?.isDemo)}
                    onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.next ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.next ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pw-confirm" className="block text-xs font-semibold text-slate-700">
                  {t('settings.confirmPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-confirm"
                    type={showPw.confirm ? 'text' : 'password'}
                    disabled={Boolean(user?.isDemo)}
                    value={pwForm.confirmPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                    }
                    placeholder={t('settings.repeatPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(user?.isDemo)}
                    onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.confirm ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.confirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-5">
              <span className="text-xs text-slate-500">
                {t('settings.securityHelper')}
              </span>
              <button
                type="submit"
                disabled={pwSaving || Boolean(user?.isDemo)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {pwSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                {pwSaving ? t('settings.updating') : t('settings.updatePasswordBtn')}
              </button>
            </div>
          </form>

          {/* Card 4: Reset Workspace Business Data (Account Preserved) */}
          <form
            onSubmit={handleResetWorkspace}
            className="rounded-2xl border border-rose-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rose-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.resetTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('settings.resetSub')}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                {t('settings.resetBadge')}
              </span>
            </div>

            <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 px-4 py-3 text-xs font-medium text-rose-800">
              {t('settings.resetWarning', { id: user?.id || user?._id || '—' })}
            </div>

            {resetError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {resetError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reset-pw" className="block text-xs font-semibold text-slate-700">
                  {t('settings.resetPasswordLabel')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-pw"
                    type={showResetPw ? 'text' : 'password'}
                    disabled={Boolean(user?.isDemo)}
                    value={resetForm.password}
                    onChange={(e) =>
                      setResetForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    placeholder={t('settings.currentPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(user?.isDemo)}
                    onClick={() => setShowResetPw((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showResetPw ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showResetPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm" className="block text-xs font-semibold text-slate-700">
                  {t('settings.resetConfirmLabel')}
                </label>
                <input
                  id="reset-confirm"
                  type="text"
                  disabled={Boolean(user?.isDemo)}
                  value={resetForm.confirmation}
                  onChange={(e) =>
                    setResetForm((prev) => ({ ...prev, confirmation: e.target.value }))
                  }
                  placeholder={t('settings.resetConfirmPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-rose-100 pt-4">
              <button
                type="submit"
                disabled={resetting || Boolean(user?.isDemo)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50 transition-colors"
              >
                {resetting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {resetting ? t('settings.resetting') : t('settings.resetBtn')}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column (4 Cols): Live Preview + Simulation */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <h3 className="text-sm font-bold text-slate-900">
              {t('settings.identityPreviewTitle')}
            </h3>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-lg font-bold text-white shadow-sm">
                {brandInitial}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 truncate">{displayBrand}</p>
                <p className="text-xs text-slate-500 truncate">
                  {t('settings.legalLine', { business: displayBusiness })}
                  {normalizedGst ? ` • ${t('settings.gstLine', { gst: normalizedGst })}` : ''}
                </p>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {t('settings.connectedChannels')}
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
                {t('settings.statusActiveSeller')}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Calculator className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('settings.liveSimTitle', { cost: sampleBaseCost })}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('settings.liveSimSub', { cost: sampleBaseCost })}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t('settings.baseWholesale')}</span>
                <span className="font-semibold text-slate-900">₹{sampleBaseCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t('settings.packBuffer')}</span>
                <span className="font-semibold text-slate-900">₹{pCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  {t('settings.returnBufferPct', { pct: retBufRate })}
                </span>
                <span className="font-semibold text-slate-900">
                  ₹{returnBufferReserve.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  {t('settings.gstOutputPct', { pct: gstRate })}
                </span>
                <span className="font-semibold text-slate-900">₹{gstOutput.toFixed(2)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2 tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {t('settings.recommendedPrice')}
                </span>
                <span className="text-lg font-extrabold text-slate-900">₹{recommendedPrice}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  {t('settings.netProfitOrder')}
                </span>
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
