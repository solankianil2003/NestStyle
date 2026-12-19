import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Moon, Sun } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import { useTheme } from '../hooks/useTheme';
import { extractApiError } from '../lib/api';
import brand from '../config/brand';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';

export default function RegisterPage() {
  const { register } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    businessName: brand.defaultBusinessName,
    brandName: brand.defaultBrandName,
    gstNumber: '',
    recoveryPin: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = t('auth.errNameReq');
    if (!form.email.trim()) {
      next.email = t('auth.errEmailReq');
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = t('auth.errEmailInvalid');
    }
    if (form.password.length < 6) {
      next.password = t('auth.errPasswordMin6');
    }
    if (!form.businessName.trim()) next.businessName = t('auth.errBusinessReq');
    if (!form.brandName.trim()) next.brandName = t('auth.errBrandReq');
    if (form.recoveryPin.trim() && (form.recoveryPin.trim().length < 4 || form.recoveryPin.trim().length > 8)) {
      next.recoveryPin = t('auth.errPinRange');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        businessName: form.businessName.trim(),
        brandName: form.brandName.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        recoveryPin: form.recoveryPin.trim(),
      });
      showSuccess(
        t('auth.workspaceReadyToast', { business: user.businessName, brand: user.brandName })
      );
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, t('auth.regFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const fieldCls = (err) =>
    `mt-1 block w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      err
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
        : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-600/15'
    }`;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white">
      <div className="relative flex flex-col justify-between bg-[#0B141D] text-white px-7 py-9 sm:px-12 sm:py-12 lg:w-1/2 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white ring-1 ring-emerald-400/30 font-extrabold text-lg">
            {brand.appName.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">{brand.appName}</p>
            <p className="text-xs text-slate-400">{brand.appTagline}</p>
          </div>
        </div>

        <div className="relative my-10 lg:my-0 space-y-6 max-w-lg">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15] text-white">
            {t('auth.heroRegTitle')}
            <span className="text-emerald-400">.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            {t('auth.heroRegSub')}
          </p>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5 backdrop-blur-sm grid grid-cols-1 min-[380px]:grid-cols-3 gap-3 sm:gap-4">
            <div>
              <p className="text-[11px] font-medium text-slate-400">{t('auth.starterPackKit')}</p>
              <p className="mt-1 text-base sm:text-lg font-bold text-emerald-400">{t('auth.oneClickSetup')}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">{t('auth.dailyOrderEntry')}</p>
              <p className="mt-1 text-base sm:text-lg font-bold text-white">{t('auth.under30Sec')}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">{t('auth.tinyKharcha')}</p>
              <p className="mt-1 text-base sm:text-lg font-bold text-amber-400">{t('auth.fullyTracked')}</p>
            </div>
          </div>
        </div>

        <div className="relative text-xs font-medium text-slate-400">
          {t('auth.channelsFooter')}
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center bg-white px-5 pt-16 pb-12 sm:px-12 sm:py-14 lg:w-1/2">
        <div className="absolute top-4 right-4 z-30 flex items-center gap-2 sm:top-6 sm:right-6">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? t('nav.lightMode') : t('nav.darkMode')}
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
          </button>
          <LanguageSwitcher variant="auth" align="right" />
        </div>

        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {t('auth.createSellerAccount')}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t('auth.setupUnder1Min')}
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            <Link
              to="/login"
              className="flex items-center justify-center rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
            >
              {t('auth.signInTab')}
            </Link>
            <span className="flex items-center justify-center rounded-lg bg-white py-2 text-xs font-semibold text-slate-900 shadow-sm">
              {t('auth.createAccountTab')}
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                {t('auth.ownerName')}
              </label>
              <input
                id="reg-name"
                type="text"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder={`e.g. ${brand.sampleOwnerName}`}
                className={fieldCls(errors.name)}
              />
              {errors.name && <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                {t('auth.workEmail')}
              </label>
              <input
                id="reg-email"
                type="email"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder={brand.sampleEmail}
                className={fieldCls(errors.email)}
              />
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700">
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  placeholder={t('auth.min6Chars')}
                  className={`${fieldCls(errors.password)} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.password}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-biz" className="block text-xs font-semibold text-slate-700">
                  {t('auth.businessName')}
                </label>
                <input
                  id="reg-biz"
                  type="text"
                  value={form.businessName}
                  onChange={(e) => handleChange('businessName', e.target.value)}
                  placeholder={brand.defaultBusinessName}
                  className={fieldCls(errors.businessName)}
                />
                {errors.businessName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.businessName}</p>
                )}
              </div>
              <div>
                <label htmlFor="reg-brand" className="block text-xs font-semibold text-slate-700">
                  {t('auth.brandName')}
                </label>
                <input
                  id="reg-brand"
                  type="text"
                  value={form.brandName}
                  onChange={(e) => handleChange('brandName', e.target.value)}
                  placeholder={brand.defaultBrandName}
                  className={fieldCls(errors.brandName)}
                />
                {errors.brandName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.brandName}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-gst" className="block text-xs font-semibold text-slate-700">
                  {t('auth.gstinOptional')}
                </label>
                <input
                  id="reg-gst"
                  type="text"
                  maxLength={15}
                  value={form.gstNumber}
                  onChange={(e) => handleChange('gstNumber', e.target.value.toUpperCase())}
                  placeholder={brand.sampleGstin}
                  className={`${fieldCls(errors.gstNumber)} uppercase font-mono`}
                />
              </div>
              <div>
                <label htmlFor="reg-pin" className="block text-xs font-semibold text-slate-700">
                  {t('auth.recoveryPinOptional')}
                </label>
                <input
                  id="reg-pin"
                  type="text"
                  maxLength={8}
                  value={form.recoveryPin}
                  onChange={(e) => handleChange('recoveryPin', e.target.value)}
                  placeholder={t('auth.recoveryPinPlaceholder')}
                  className={`${fieldCls(errors.recoveryPin)} font-mono`}
                />
                {errors.recoveryPin && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.recoveryPin}</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {t('auth.createWorkspaceBtn')}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3 w-3" />
            {t('auth.securityBadge')}
          </p>
        </div>
      </div>
    </div>
  );
}
