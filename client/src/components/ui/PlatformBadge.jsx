const BADGE_MAP = {
  Meesho: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
  Flipkart: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Amazon: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Offline/Other': 'bg-slate-500/15 text-slate-300 border-white/10',
  All: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
};

export default function PlatformBadge({ platform = 'All', className = '' }) {
  const style = BADGE_MAP[platform] || BADGE_MAP['Offline/Other'];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight ${style} ${className}`}
    >
      {platform}
    </span>
  );
}
