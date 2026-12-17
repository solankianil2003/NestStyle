import { useLanguage } from '../../hooks/useLanguage';

const BADGE_MAP = {
  Meesho: 'bg-pink-50 text-pink-700 border-pink-200',
  Flipkart: 'bg-blue-50 text-blue-700 border-blue-200',
  Amazon: 'bg-amber-50 text-amber-700 border-amber-200',
  'Offline/Other': 'bg-slate-100 text-slate-700 border-slate-200',
  All: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const DARK_BADGE_MAP = {
  Meesho: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
  Flipkart: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  Amazon: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  'Offline/Other': 'bg-slate-500/20 text-slate-300 border-white/15',
  All: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
};

export default function PlatformBadge({ platform = 'All', dark = false, className = '' }) {
  const { tEnum } = useLanguage();
  const map = dark ? DARK_BADGE_MAP : BADGE_MAP;
  const style = map[platform] || map['Offline/Other'];
  const label = tEnum('platform', platform);

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${style} ${className}`}
    >
      {label}
    </span>
  );
}
