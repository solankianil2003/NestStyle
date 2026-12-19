import { useLanguage } from '../../hooks/useLanguage';

const SURFACE_MAP = {
  Meesho: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200/90',
  Flipkart: 'bg-blue-50 text-blue-800 border-blue-200/90',
  Amazon: 'bg-amber-50 text-amber-800 border-amber-200/90',
  'Offline/Other': 'bg-teal-50 text-teal-800 border-teal-200/90',
  All: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
};

const DARK_SURFACE_MAP = {
  Meesho: 'bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/25',
  Flipkart: 'bg-blue-500/15 text-blue-200 border-blue-400/25',
  Amazon: 'bg-amber-500/15 text-amber-200 border-amber-400/25',
  'Offline/Other': 'bg-teal-500/15 text-teal-200 border-teal-400/25',
  All: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/25',
};

export default function PlatformBadge({ platform = 'All', dark = false, className = '' }) {
  const { tEnum } = useLanguage();
  const surfaceCls = dark
    ? DARK_SURFACE_MAP[platform] || 'bg-white/10 text-slate-200 border-white/15'
    : SURFACE_MAP[platform] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = tEnum('platform', platform);

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold tracking-tight whitespace-nowrap ${surfaceCls} ${className}`}
    >
      {label}
    </span>
  );
}

