import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, Moon, Play, Smartphone, Sun, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import { useTheme } from '../hooks/useTheme';
import api, { extractApiError } from '../lib/api';
import brand from '../config/brand';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import ModalPortal from '../components/ui/ModalPortal';

export default function LoginPage() {
  const { login, loginDemo } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotForm, setForgotForm] = useState({ email: '', recoveryPin: '', newPassword: '' });
  const [forgotShowPw, setForgotShowPw] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');

  const validate = () => {
    const next = {};
    if (!email.trim()) {
      next.email = t('auth.errEmailReq');
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = t('auth.errEmailInvalid');
    }
    if (!password) {
      next.password = t('auth.errPasswordReq');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      showSuccess(t('auth.welcomeToast', { name: user.name }));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, t('auth.signInFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const user = await loginDemo();
      showSuccess(t('auth.demoWelcomeToast', { brand: user.brandName }));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, t('auth.demoUnavailable')));
    } finally {
      setDemoLoading(false);
    }
  };

  const openForgotModal = () => {
    setForgotError('');
    setForgotForm({
      email: email.trim(),
      recoveryPin: '',
      newPassword: '',
    });
    setForgotOpen(true);
  };

  const handleForgotReset = async (e) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotForm.email.trim()) {
      setForgotError(t('auth.errEmailReq'));
      return;
    }
    if (forgotForm.recoveryPin.trim().length < 4) {
      setForgotError(t('auth.errPinMin4'));
      return;
    }
    if (forgotForm.newPassword.length < 8) {
      setForgotError(t('settings.errNewPwMin8'));
      return;
    }
    setForgotLoading(true);
    try {
      await api.post('/api/auth/forgot-password/reset', {
        email: forgotForm.email.trim(),
        recoveryPin: forgotForm.recoveryPin.trim(),
        newPassword: forgotForm.newPassword,
      });
      setEmail(forgotForm.email.trim());
      setPassword(forgotForm.newPassword);
      setForgotOpen(false);
      showSuccess(t('auth.resetSuccessToast'));
    } catch (err) {
      setForgotError(extractApiError(err, t('auth.resetFailed')));
    } finally {
      setForgotLoading(false);
    }
  };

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
            {t('auth.heroLoginTitle')}
            <span className="text-emerald-400">.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            {t('auth.heroLoginSub')}
          </p>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5 backdrop-blur-sm space-y-4">
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <div>
                <p className="text-[11px] font-medium text-slate-400">{t('auth.trueNetProfit')}</p>
                <p className="mt-1 text-sm min-[380px]:text-base sm:text-xl font-bold text-emerald-400 tabular-nums">
                  +₹48,920
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">{t('auth.returnQcHold')}</p>
                <p className="mt-1 text-sm min-[380px]:text-base sm:text-xl font-bold text-amber-400 tabular-nums">
                  4 {t('common.pcs')}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">{t('auth.packCostOrder')}</p>
                <p className="mt-1 text-sm min-[380px]:text-base sm:text-xl font-bold text-white tabular-nums">
                  ₹7.40
                </p>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Meesho · Flipkart · Amazon</span>
              <span className="font-mono text-[11px] text-emerald-400">UTR &amp; QC Sync</span>
            </div>
          </div>
        </div>

        <div className="relative text-xs font-medium text-slate-400">
          {t('auth.stackTagline')}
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

        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {t('auth.welcomeBack')}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{t('auth.signInSub')}</p>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            <span className="flex items-center justify-center rounded-lg bg-white py-2 text-xs font-semibold text-slate-900 shadow-sm">
              {t('auth.signInTab')}
            </span>
            <Link
              to="/register"
              className="flex items-center justify-center rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
            >
              {t('auth.createAccountTab')}
            </Link>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                {t('auth.workEmail')}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={brand.sampleEmail}
                className={`mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  errors.email
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                    : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-600/15'
                }`}
              />
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.email}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t('auth.password')}
                </label>
                <button
                  type="button"
                  onClick={openForgotModal}
                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                >
                  {t('auth.forgotPasswordLink')}
                </button>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  className={`block w-full rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    errors.password
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                      : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-600/15'
                  }`}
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

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                {t('auth.rememberMe')}
              </label>
              <Link to="/register" className="font-semibold text-emerald-600 hover:text-emerald-700">
                {t('auth.needAccount')}
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {t('auth.signInBtn')}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-xs font-medium text-slate-400">{t('auth.or')}</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={submitting || demoLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-60 transition-colors"
          >
            {demoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <Play className="h-3.5 w-3.5 text-emerald-600 fill-emerald-600/15" />
            )}
            {demoLoading ? t('auth.openingDemo') : t('auth.tryDemoBtn')}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3 w-3" />
            {t('auth.securityBadge')}
          </p>

          <div className="flex justify-center pt-1">
            <Link
              to="/download-app"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
              <span>{t('downloadApp.heroTitle')}</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>

      {forgotOpen && (
        <ModalPortal onBackdropClick={() => setForgotOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="sd-modal-enter w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{t('auth.forgotTitle')}</h3>
                  <p className="text-[11px] text-slate-500">{t('auth.forgotSub')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleForgotReset} className="p-5 space-y-4">
              {forgotError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {forgotError}
                </div>
              )}

              <div>
                <label htmlFor="fp-email" className="block text-xs font-semibold text-slate-700">
                  {t('auth.workEmail')}
                </label>
                <input
                  id="fp-email"
                  type="email"
                  value={forgotForm.email}
                  onChange={(e) => setForgotForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder={brand.sampleEmail}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="fp-pin" className="block text-xs font-semibold text-slate-700">
                  {t('auth.recoveryPinLabel')}
                </label>
                <input
                  id="fp-pin"
                  type="text"
                  maxLength={8}
                  value={forgotForm.recoveryPin}
                  onChange={(e) => setForgotForm((p) => ({ ...p, recoveryPin: e.target.value }))}
                  placeholder={t('auth.recoveryPinPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm tracking-widest text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label htmlFor="fp-newpw" className="block text-xs font-semibold text-slate-700">
                  {t('settings.newPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="fp-newpw"
                    type={forgotShowPw ? 'text' : 'password'}
                    value={forgotForm.newPassword}
                    onChange={(e) => setForgotForm((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder={t('settings.min8Placeholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 pr-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setForgotShowPw((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {forgotShowPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {forgotLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {t('auth.resetPasswordBtn')}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
