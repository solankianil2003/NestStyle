export function SkeletonBlock({ className = '' }) {
  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-slate-200/75 dark:bg-slate-800/80 ${className}`}
      aria-hidden="true"
    >
      <div className="sd-skeleton-shimmer absolute inset-0" />
    </div>
  );
}

export default function PageSkeleton({ variant = 'dashboard' }) {
  return (
    <div className="sd-page-enter space-y-5" role="status" aria-label="Loading workspace">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <SkeletonBlock className="h-7 w-48" />
          <SkeletonBlock className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-36 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-3.5 w-24" />
              <SkeletonBlock className="h-9 w-9 rounded-xl" />
            </div>
            <SkeletonBlock className="h-7 w-28" />
            <SkeletonBlock className="h-3 w-36" />
          </div>
        ))}
      </div>

      {variant === 'dashboard' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 space-y-4">
            <SkeletonBlock className="h-5 w-44" />
            <div className="grid grid-cols-3 gap-2.5">
              <SkeletonBlock className="h-14 rounded-xl" />
              <SkeletonBlock className="h-14 rounded-xl" />
              <SkeletonBlock className="h-14 rounded-xl" />
            </div>
            <SkeletonBlock className="h-28 rounded-xl" />
          </div>
          <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3.5">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-11 rounded-xl" />
            <SkeletonBlock className="h-11 rounded-xl" />
            <SkeletonBlock className="h-11 rounded-xl" />
          </div>
        </div>
      )}

      {variant === 'table' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
          <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-100">
            <SkeletonBlock className="h-8 w-24 rounded-xl" />
            <SkeletonBlock className="h-8 w-24 rounded-xl" />
            <SkeletonBlock className="h-8 w-48 rounded-xl" />
          </div>
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 py-2">
              <div className="flex items-center gap-3 flex-1">
                <SkeletonBlock className="h-10 w-10 rounded-xl shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <SkeletonBlock className="h-4 w-44 max-w-full" />
                  <SkeletonBlock className="h-3 w-28" />
                </div>
              </div>
              <SkeletonBlock className="h-5 w-20" />
            </div>
          ))}
        </div>
      )}

      {variant === 'cards' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((card) => (
            <div
              key={card}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-3">
                <SkeletonBlock className="h-11 w-11 rounded-xl shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <SkeletonBlock className="h-4 w-40" />
                  <SkeletonBlock className="h-3 w-28" />
                </div>
              </div>
              <SkeletonBlock className="h-10 rounded-xl" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
