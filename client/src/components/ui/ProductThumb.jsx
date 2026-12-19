import { useState } from 'react';
import { Shirt, X, ZoomIn } from 'lucide-react';
import ModalPortal from './ModalPortal';

const SIZE_CLASSES = {
  xs: { box: 'h-7 w-7 rounded-lg', icon: 'h-3.5 w-3.5' },
  sm: { box: 'h-9 w-9 rounded-xl', icon: 'h-4 w-4' },
  md: { box: 'h-12 w-12 rounded-xl', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14 rounded-2xl', icon: 'h-6 w-6' },
  xl: { box: 'h-20 w-20 rounded-2xl', icon: 'h-8 w-8' },
};

const FALLBACK_GRADIENTS = [
  'from-sky-100 via-blue-50 to-indigo-100 text-sky-700 border-sky-200/90',
  'from-emerald-100 via-teal-50 to-cyan-100 text-emerald-700 border-emerald-200/90',
  'from-violet-100 via-purple-50 to-fuchsia-100 text-violet-700 border-violet-200/90',
  'from-amber-100 via-orange-50 to-rose-100 text-amber-700 border-amber-200/90',
];

function getFallbackStyle(title = '') {
  let hash = 0;
  const s = String(title || '');
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) % 997;
  }
  return FALLBACK_GRADIENTS[hash % FALLBACK_GRADIENTS.length];
}

export default function ProductThumb({
  imageUrl = '',
  title = '',
  subtitle = '',
  size = 'md',
  zoomable = true,
  className = '',
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const dims = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const hasPhoto = Boolean(imageUrl) && !imgFailed;
  const fallbackCls = getFallbackStyle(title);

  return (
    <>
      {hasPhoto ? (
        zoomable ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewOpen(true);
            }}
            title={title}
            aria-label={title ? `${title}` : 'Product photo'}
            className={`group relative shrink-0 overflow-hidden border border-slate-200 bg-white shadow-2xs transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${dims.box} ${className}`}
          >
            <img
              src={imageUrl}
              alt={title || 'Product'}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/35 opacity-0 transition-opacity group-hover:opacity-100">
              <ZoomIn className="h-3.5 w-3.5 text-white drop-shadow" />
            </span>
          </button>
        ) : (
          <div
            className={`shrink-0 overflow-hidden border border-slate-200 bg-white shadow-2xs ${dims.box} ${className}`}
          >
            <img
              src={imageUrl}
              alt={title || 'Product'}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          </div>
        )
      ) : (
        <div
          className={`flex shrink-0 items-center justify-center border bg-gradient-to-br ${fallbackCls} ${dims.box} ${className}`}
        >
          <Shirt className={dims.icon} />
        </div>
      )}

      {previewOpen && hasPhoto && (
        <ModalPortal onBackdropClick={() => setPreviewOpen(false)}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{title || 'Product Photo'}</p>
                {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-slate-50 p-4">
              <img
                src={imageUrl}
                alt={title || 'Product'}
                className="max-h-[70dvh] w-auto rounded-xl border border-slate-200/80 bg-white object-contain shadow-sm"
              />
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
