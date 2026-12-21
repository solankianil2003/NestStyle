import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Boxes,
  Calculator,
  CheckCircle2,
  Clock,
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
  Wrench,
} from 'lucide-react';
import brand from '../config/brand';
import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';

const STEP_ICONS = [Settings, Package, Shirt, PackageCheck, RotateCcw, Landmark];
const FLOW_ROUTES = [
  '/inventory?tab=packaging',
  '/inventory',
  '/orders',
  '/return-qc',
  '/expenses?tab=settlements',
];
const CHEAT_ROUTES = [
  '/expenses',
  '/inventory',
  '/orders',
  '/return-qc',
  '/expenses?tab=settlements',
];

export default function GuidePage() {
  const { t } = useLanguage();
  const [filterMode, setFilterMode] = useState('all');

  const rawFlow = t('guide.flowSteps');
  const flow = Array.isArray(rawFlow) ? rawFlow : [];

  const rawSteps = t('guide.steps');
  const sections = Array.isArray(rawSteps)
    ? rawSteps.map((step, idx) => ({
        ...step,
        idx,
        category: idx < 3 ? 'setup' : 'daily',
        icon: STEP_ICONS[idx] || BookOpen,
      }))
    : [];

  const visibleSections = sections.filter((sec) =>
    filterMode === 'all' ? true : sec.category === filterMode
  );

  const rawCheat = t('guide.cheatRows');
  const cheatSheet = Array.isArray(rawCheat) ? rawCheat : [];

  const filterOptions = [
    { id: 'all', label: t('guide.filterAll') },
    { id: 'setup', label: t('guide.filterSetup'), icon: Wrench },
    { id: 'daily', label: t('guide.filterDaily'), icon: Clock },
  ];

  return (
    <div className="space-y-6 sd-page-enter">
      <section className="rounded-2xl bg-[#0B131E] text-white p-6 sm:p-7 shadow-lg border border-slate-800">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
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
              <Link
                to={FLOW_ROUTES[idx] || '/dashboard'}
                className="sd-btn-press inline-flex items-center rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-400/50 hover:bg-emerald-500/20 transition-colors"
              >
                {item}
              </Link>
              {idx < flow.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-emerald-400 shrink-0 hidden sm:inline" />
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
          role="tablist"
        >
          {filterOptions.map((opt) => {
            const TabIcon = opt.icon;
            const active = filterMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterMode(opt.id)}
                className={`sd-btn-press inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {TabIcon && <TabIcon className="h-3.5 w-3.5 shrink-0" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <section
        key={filterMode}
        className="grid grid-cols-1 gap-5 lg:grid-cols-2 sd-tab-panel"
      >
        {visibleSections.map((sec, idx) => {
          const Icon = sec.icon;
          const points = Array.isArray(sec.points) ? sec.points : [];
          const isDaily = sec.category === 'daily';
          const staggerClass = `sd-stagger-${(idx % 4) + 1}`;
          return (
            <div
              key={sec.step || idx}
              className={`sd-card-hover ${staggerClass} flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        isDaily
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-600'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-block rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          {sec.step}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                            isDaily
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {isDaily ? (
                            <Clock className="h-2.5 w-2.5" />
                          ) : (
                            <Wrench className="h-2.5 w-2.5" />
                          )}
                          {isDaily ? t('guide.tagDaily') : t('guide.tagSetup')}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900">{sec.title}</h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-500 leading-relaxed">
                  {sec.subtitle}
                </p>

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
                  className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  {sec.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </section>

      <section className="sd-card-hover overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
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
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700">
              <Droplets className="h-3 w-3" /> {t('guide.qcSafe')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              <Calculator className="h-3 w-3" /> {t('guide.autoMath')}
            </span>
          </div>
        </div>

        <div className="hidden md:block overflow-x-auto">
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
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {row.action}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <Link
                      to={CHEAT_ROUTES[idx] || '/dashboard'}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                    >
                      <span>{row.where}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {row.type}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs sm:text-sm text-slate-600">{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="md:hidden divide-y divide-slate-100">
          {cheatSheet.map((row, idx) => (
            <div key={idx} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{row.action}</p>
                <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {row.type}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{row.effect}</p>
              <Link
                to={CHEAT_ROUTES[idx] || '/dashboard'}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <span>{row.where}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="sd-card-hover flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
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
            className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-emerald-600" /> {t('guide.btnDashboard')}
          </Link>
          <Link
            to="/inventory"
            className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Boxes className="h-3.5 w-3.5 text-slate-600" /> {t('guide.btnInventory')}
          </Link>
          <Link
            to="/expenses"
            className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Receipt className="h-3.5 w-3.5 text-amber-600" /> {t('guide.btnQuickSpend')}
          </Link>
          <Link
            to="/orders"
            className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            <IndianRupee className="h-3.5 w-3.5" /> {t('guide.btnStartLogging')}
          </Link>
        </div>
      </section>
    </div>
  );
}
