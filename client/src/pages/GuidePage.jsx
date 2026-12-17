import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Boxes,
  Calculator,
  CheckCircle2,
  Droplets,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  Package,
  PackageCheck,
  Receipt,
  RotateCcw,
  Settings,
  Shirt,
  Sparkles,
} from 'lucide-react';
import brand from '../config/brand';
import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';

const STEP_ICONS = [Settings, Package, Shirt, PackageCheck, RotateCcw, Landmark];

export default function GuidePage() {
  const { t } = useLanguage();

  const rawFlow = t('guide.flowSteps');
  const flow = Array.isArray(rawFlow) ? rawFlow : [];

  const rawSteps = t('guide.steps');
  const sections = Array.isArray(rawSteps)
    ? rawSteps.map((step, idx) => ({
        ...step,
        icon: STEP_ICONS[idx] || BookOpen,
      }))
    : [];

  const rawCheat = t('guide.cheatRows');
  const cheatSheet = Array.isArray(rawCheat) ? rawCheat : [];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-[#0B131E] text-white p-6 sm:p-7 shadow-lg border border-slate-800">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <BookOpen className="h-3.5 w-3.5" />
              {brand.appName} • {t('guide.badge')}
            </span>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {t('guide.heroTitle')}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{t('guide.heroSub')}</p>
          </div>

          <div className="self-start shrink-0">
            <LanguageSwitcher variant="auth" align="right" />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {flow.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white">
                {item}
              </span>
              {idx < flow.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-emerald-400 shrink-0 hidden sm:inline" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Step Cards */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {sections.map((sec, idx) => {
          const Icon = sec.icon;
          const points = Array.isArray(sec.points) ? sec.points : [];
          return (
            <div
              key={sec.step || idx}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {sec.step}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-slate-900">{sec.title}</h3>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-500">{sec.subtitle}</p>

                <ul className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                  {points.map((pt, pIdx) => (
                    <li key={pIdx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-3.5">
                <Link
                  to={sec.to || '/dashboard'}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  {sec.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </section>

      {/* Quick Cheat-Sheet */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {t('guide.cheatTitle')}
              </h3>
              <p className="text-xs text-slate-500">{t('guide.cheatSub')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
              <Droplets className="h-3 w-3" /> {t('guide.qcSafe')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-700">
              <Calculator className="h-3 w-3" /> {t('guide.autoMath')}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-xs sm:text-sm">
            <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3">{t('guide.colAction')}</th>
                <th className="px-4 py-3">{t('guide.colWhere')}</th>
                <th className="px-4 py-3">{t('guide.colType')}</th>
                <th className="px-5 py-3">{t('guide.colEffect')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cheatSheet.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {row.action}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    {row.where}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {row.type}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs sm:text-sm text-slate-600">{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Daily Routine Footer */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-600">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">{t('guide.routineTitle')}</p>
            <p className="text-xs text-slate-600">{t('guide.routineSub')}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-emerald-600" /> {t('guide.btnDashboard')}
          </Link>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Boxes className="h-3.5 w-3.5 text-slate-600" /> {t('guide.btnInventory')}
          </Link>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Receipt className="h-3.5 w-3.5 text-amber-600" /> {t('guide.btnQuickSpend')}
          </Link>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <IndianRupee className="h-3.5 w-3.5" /> {t('guide.btnStartLogging')}
          </Link>
        </div>
      </section>
    </div>
  );
}
