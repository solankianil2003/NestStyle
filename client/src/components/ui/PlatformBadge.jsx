import { useLanguage } from '../../hooks/useLanguage';

const DOT_MAP = {
  Meesho: 'bg-pink-500',
  Flipkart: 'bg-blue-600',
  Amazon: 'bg-amber-500',
  'Offline/Other': 'bg-slate-400',
  All: 'bg-emerald-600',
};

const DARK_DOT_MAP = {
  Meesho: 'bg-pink-400',
  Flipkart: 'bg-blue-400',
  Amazon: 'bg-amber-400',
  'Offline/Other': 'bg-slate-400',
  All: 'bg-emerald-400',
};

export default function PlatformBadge({ platform = 'All', dark = false, className = '' }) {
  const { tEnum } = useLanguage();
  const dotCls = (dark ? DARK_DOT_MAP : DOT_MAP)[platform] || 'bg-slate-400';
  const surfaceCls = dark
    ? 'bg-white/5 text-slate-200 border-white/10'
    : 'bg-slate-50/90 text-slate-700 border-slate-200/90';
  const label = tEnum('platform', platform);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight ${surfaceCls} ${className}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotCls}`} />
      {label}
    </span>
  );
}

