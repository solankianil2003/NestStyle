import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Eye, EyeOff, Loader2, Lock, Mail, Store, Tag, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { extractApiError } from '../lib/api';

export default function RegisterPage() {
  const { register } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    businessName: 'NextStyle',
    brandName: 'NestStyle',
    gstNumber: '',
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
    if (!form.name.trim()) next.name = 'Owner name is required.';
    if (!form.email.trim()) {
      next.email = 'Email address is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (form.password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    if (!form.businessName.trim()) next.businessName = 'Business name is required.';
    if (!form.brandName.trim()) next.brandName = 'Brand name is required.';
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
      });
      showSuccess(`Account created for ${user.businessName} (${user.brandName})!`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showError(extractApiError(err, 'Registration failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#090B10] px-4 py-10 sm:px-6 lg:px-8">
      <div
        className="pointer-events-none absolute -top-32 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto w-full max-w-lg">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-[0_0_28px_rgba(99,102,241,0.45)]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
            Create Seller Account
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Set up your NextStyle • NestStyle inventory, packaging &amp; profit workspace
          </p>
        </div>

        <div className="mt-7 rounded-2xl border border-white/[0.08] bg-[#111522]/90 p-6 sm:p-8 shadow-[0_16px_45px_rgba(0,0,0,0.5)] backdrop-blur-md">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-300">
                Owner Name
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="reg-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder="e.g. Anil Solanki"
                  className={`block w-full rounded-xl border bg-[#0D101B] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                    errors.name
                      ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-white/[0.08] focus:border-indigo-500/60 focus:ring-indigo-500/20'
                  }`}
                />
              </div>
              {errors.name && <p className="mt-1 text-xs font-medium text-rose-400">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="reg-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  placeholder="owner@nextstyle.in"
                  className={`block w-full rounded-xl border bg-[#0D101B] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                    errors.email
                      ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-white/[0.08] focus:border-indigo-500/60 focus:ring-indigo-500/20'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-400">{errors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-300">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  placeholder="Minimum 6 characters"
                  className={`block w-full rounded-xl border bg-[#0D101B] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                    errors.password
                      ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-white/[0.08] focus:border-indigo-500/60 focus:ring-indigo-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-400">{errors.password}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-business"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Business Name
                </label>
                <div className="relative mt-1.5">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-business"
                    type="text"
                    value={form.businessName}
                    onChange={(e) => handleChange('businessName', e.target.value)}
                    className={`block w-full rounded-xl border bg-[#0D101B] py-2.5 pl-10 pr-3 text-sm text-white focus:outline-none focus:ring-2 ${
                      errors.businessName
                        ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-white/[0.08] focus:border-indigo-500/60 focus:ring-indigo-500/20'
                    }`}
                  />
                </div>
                {errors.businessName && (
                  <p className="mt-1 text-xs font-medium text-rose-400">{errors.businessName}</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-brand" className="block text-xs font-semibold text-slate-300">
                  Brand Name
                </label>
                <div className="relative mt-1.5">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-brand"
                    type="text"
                    value={form.brandName}
                    onChange={(e) => handleChange('brandName', e.target.value)}
                    className={`block w-full rounded-xl border bg-[#0D101B] py-2.5 pl-10 pr-3 text-sm text-white focus:outline-none focus:ring-2 ${
                      errors.brandName
                        ? 'border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-white/[0.08] focus:border-indigo-500/60 focus:ring-indigo-500/20'
                    }`}
                  />
                </div>
                {errors.brandName && (
                  <p className="mt-1 text-xs font-medium text-rose-400">{errors.brandName}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="reg-gst" className="block text-xs font-semibold text-slate-300">
                GSTIN <span className="font-normal text-slate-500">(Optional)</span>
              </label>
              <input
                id="reg-gst"
                type="text"
                value={form.gstNumber}
                onChange={(e) => handleChange('gstNumber', e.target.value.toUpperCase())}
                placeholder="e.g. 24AAACC1206D1ZM"
                maxLength={15}
                className="mt-1.5 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3.5 py-2.5 text-sm uppercase text-white placeholder:normal-case placeholder:text-slate-500 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(99,102,241,0.35)] hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-indigo-400 hover:text-indigo-300">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
