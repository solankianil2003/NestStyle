import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { extractApiError } from '../lib/api';
import brand from '../config/brand';

export default function LoginPage() {
  const { login, loginDemo } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const validate = () => {
    const next = {};
    if (!email.trim()) {
      next.email = 'Work email is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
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
      showSuccess(`Welcome back, ${user.name}!`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, 'Unable to sign in. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const user = await loginDemo();
      showSuccess(`Signed in to Demo Workspace (${user.brandName})`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, 'Demo login unavailable right now.'));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white">
      {/* Left Brand / Value Showcase Panel */}
      <div className="relative flex flex-col justify-between bg-[#0B141D] text-white px-7 py-9 sm:px-12 sm:py-12 lg:w-1/2 overflow-hidden">
        {/* Subtle technical grid & emerald radial glow */}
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

        {/* Top Logo */}
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-600/30 font-extrabold text-lg">
            {brand.appName.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">{brand.appName}</p>
            <p className="text-xs text-slate-400">{brand.appTagline}</p>
          </div>
        </div>

        {/* Hero Copy + Live Preview Widget */}
        <div className="relative my-10 lg:my-0 space-y-6 max-w-lg">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15] text-white">
            Every Rupee, Every Polybag, Every Return — Accounted For
            <span className="text-emerald-400">.</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Complete inventory, micro-packaging, daily order dispatch, return QC queue, and GST
            bank reconciliation built for Indian marketplace sellers.
          </p>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-[11px] font-medium text-slate-400">True Net Profit</p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-emerald-400 tabular-nums">
                  +₹48,920
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">Return QC Hold</p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-amber-400 tabular-nums">
                  4 pcs
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">Pack Cost / Order</p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-white tabular-nums">
                  ₹7.40
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <span className="rounded-full border border-pink-500/30 bg-pink-500/15 px-3 py-0.5 text-[11px] font-semibold text-pink-300">
                Meesho
              </span>
              <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-3 py-0.5 text-[11px] font-semibold text-blue-300">
                Flipkart
              </span>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-0.5 text-[11px] font-semibold text-amber-300">
                Amazon
              </span>
            </div>
          </div>
        </div>

        {/* Footer Stack Badge */}
        <div className="relative text-xs font-medium text-slate-400">
          MongoDB • React • Node.js • Fast Daily Kharcha &amp; Stock Control
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="flex flex-1 items-center justify-center bg-white px-6 py-10 sm:px-12 lg:w-1/2">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-1 text-sm text-slate-500">Sign in to your seller workspace</p>
          </div>

          {/* Segmented Auth Mode Switcher */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            <span className="flex items-center justify-center rounded-lg bg-white py-2 text-xs font-semibold text-slate-900 shadow-sm">
              Sign In
            </span>
            <Link
              to="/register"
              className="flex items-center justify-center rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
            >
              Create Account
            </Link>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                Work Email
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
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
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
                Remember me
              </label>
              <Link to="/register" className="font-semibold text-emerald-600 hover:text-emerald-700">
                Need an account?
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
                  Sign in to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-xs font-medium text-slate-400">or</span>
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
              <Sparkles className="h-4 w-4 text-emerald-600" />
            )}
            {demoLoading ? 'Opening Demo Workspace...' : 'Try Demo Seller Account'}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3 w-3" />
            Secured with JWT &amp; bcrypt encryption
          </p>
        </div>
      </div>
    </div>
  );
}
