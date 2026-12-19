import { useId } from 'react';
import { useLanguage } from '../../hooks/useLanguage';

const LOGO_SIZES = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
};

export function MarketplaceLogo({ platform = 'All', size = 'sm', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const dim = LOGO_SIZES[size] || LOGO_SIZES.sm;

  if (platform === 'Meesho') {
    const gradId = `meesho-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${dim} ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9F2089" />
            <stop offset="55%" stopColor="#D91B7A" />
            <stop offset="100%" stopColor="#F43397" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill={`url(#${gradId})`} />
        <path
          d="M5.6 15.6V10.6C5.6 9.15 6.65 8.15 8.05 8.15C9.25 8.15 10.15 8.85 10.5 9.95C10.9 8.85 11.85 8.15 13.05 8.15C14.55 8.15 15.6 9.2 15.6 10.75V15.6"
          stroke="#FFFFFF"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.55 10.15V15.6"
          stroke="#FFFFFF"
          strokeWidth="2.15"
          strokeLinecap="round"
        />
        <circle cx="18.3" cy="14.7" r="1.45" fill="#FDE047" />
      </svg>
    );
  }

  if (platform === 'Flipkart') {
    const gradId = `flipkart-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${dim} ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D63DC" />
            <stop offset="100%" stopColor="#2874F0" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill={`url(#${gradId})`} />
        <path
          d="M15.4 6.5H13.1C11.45 6.5 10.45 7.45 10.15 9.15L9.1 17.5"
          stroke="#FFE500"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M7.6 11.4H14.1"
          stroke="#FFE500"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M16.2 15.8L18.1 17.4L16.2 19"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (platform === 'Amazon') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${dim} ${className}`}
      >
        <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#232F3E" />
        <path
          d="M9.1 8.1C9.75 7.15 10.95 6.65 12.35 6.65C14.3 6.65 15.35 7.6 15.35 9.4V13.45C15.35 13.8 15.55 14.05 15.85 14.2"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M15.2 10.55C14.3 10.1 13.1 9.95 11.95 10.1C10.15 10.35 8.85 11.2 8.85 12.55C8.85 13.75 9.95 14.45 11.45 14.45C12.9 14.45 14.25 13.8 15.2 12.75"
          stroke="#FFFFFF"
          strokeWidth="1.95"
          strokeLinecap="round"
        />
        <path
          d="M6.4 16.45C9.5 18.45 13.9 18.65 17.5 16.6"
          stroke="#FF9900"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M16.15 15.85L18.1 16.35L17.2 18.1"
          stroke="#FF9900"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (platform === 'Offline/Other') {
    const gradId = `offline-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${dim} ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill={`url(#${gradId})`} />
        <path
          d="M6.5 9.7L7.6 6.8H16.4L17.5 9.7C17.5 10.75 16.65 11.55 15.6 11.55C14.7 11.55 13.95 10.9 13.8 10.05C13.65 10.9 12.9 11.55 12 11.55C11.1 11.55 10.35 10.9 10.2 10.05C10.05 10.9 9.3 11.55 8.4 11.55C7.35 11.55 6.5 10.75 6.5 9.7Z"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M7.6 11.7V17.1H16.4V11.7"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const allGradId = `all-${uid}`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${dim} ${className}`}
    >
      <defs>
        <linearGradient id={allGradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="50%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill={`url(#${allGradId})`} />
      <rect x="6.5" y="6.5" width="4.4" height="4.4" rx="1.2" fill="#FFFFFF" />
      <rect x="13.1" y="6.5" width="4.4" height="4.4" rx="1.2" fill="#FDE047" />
      <rect x="6.5" y="13.1" width="4.4" height="4.4" rx="1.2" fill="#F9A8D4" />
      <rect x="13.1" y="13.1" width="4.4" height="4.4" rx="1.2" fill="#FFFFFF" />
    </svg>
  );
}

const SURFACE_MAP = {
  Meesho: 'bg-gradient-to-r from-fuchsia-50 to-pink-50 text-fuchsia-900 border-fuchsia-200',
  Flipkart: 'bg-gradient-to-r from-blue-50 to-sky-50 text-blue-900 border-blue-200',
  Amazon: 'bg-gradient-to-r from-amber-50 to-orange-50 text-amber-950 border-amber-300/90',
  'Offline/Other': 'bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-900 border-teal-200',
  All: 'bg-gradient-to-r from-emerald-50 to-sky-50 text-emerald-900 border-emerald-200',
};

const DARK_SURFACE_MAP = {
  Meesho: 'bg-fuchsia-500/20 text-fuchsia-100 border-fuchsia-400/30',
  Flipkart: 'bg-blue-500/20 text-blue-100 border-blue-400/30',
  Amazon: 'bg-amber-500/20 text-amber-100 border-amber-400/30',
  'Offline/Other': 'bg-teal-500/20 text-teal-100 border-teal-400/30',
  All: 'bg-emerald-500/20 text-emerald-100 border-emerald-400/30',
};

export default function PlatformBadge({
  platform = 'All',
  dark = false,
  showLogo = true,
  className = '',
}) {
  const { tEnum } = useLanguage();
  const surfaceCls = dark
    ? DARK_SURFACE_MAP[platform] || 'bg-white/10 text-slate-200 border-white/15'
    : SURFACE_MAP[platform] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = tEnum('platform', platform);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold tracking-tight whitespace-nowrap ${surfaceCls} ${className}`}
    >
      {showLogo && <MarketplaceLogo platform={platform} size="xs" />}
      <span>{label}</span>
    </span>
  );
}
