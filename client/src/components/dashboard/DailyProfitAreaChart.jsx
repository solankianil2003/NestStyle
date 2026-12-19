import { useId } from 'react';
import { useLanguage } from '../../hooks/useLanguage';
import { useTheme } from '../../hooks/useTheme';

function fmtShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function fmtCompactINR(val) {
  const num = Number(val) || 0;
  const abs = Math.abs(num);
  return abs >= 1000
    ? `₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
    : `₹${abs.toFixed(0)}`;
}

export default function DailyProfitAreaChart({
  trendSeries = [],
  totalDispatchedUnits = 0,
  totalBankReceived = 0,
}) {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const gradId = useId();

  const hasRealData = trendSeries.length > 0;
  const pointsSource =
    trendSeries.length >= 2
      ? trendSeries
      : trendSeries.length === 1
        ? [
            { date: '', dispatchedUnits: 0, bankReceived: 0 },
            {
              date: '',
              dispatchedUnits: Math.max(
                1,
                Math.round((trendSeries[0].dispatchedUnits || 0) * 0.45)
              ),
              bankReceived: 0,
            },
            trendSeries[0],
          ]
        : [
            { date: '', dispatchedUnits: 0, bankReceived: 0 },
            { date: '', dispatchedUnits: 0, bankReceived: 0 },
            { date: '', dispatchedUnits: 0, bankReceived: 0 },
            { date: '', dispatchedUnits: 0, bankReceived: 0 },
          ];

  const width = 460;
  const height = 168;
  const padX = 14;
  const padTop = 18;
  const padBottom = 16;
  const innerH = height - padTop - padBottom;

  const vals = pointsSource.map((d) => Number(d.dispatchedUnits) || 0);
  const minVal = 0;
  const maxVal = Math.max(4, ...vals);
  const range = maxVal - minVal || 1;

  const coords = pointsSource.map((item, idx) => {
    const x = padX + (idx / Math.max(1, pointsSource.length - 1)) * (width - padX * 2);
    const normalized = (vals[idx] - minVal) / range;
    const y = padTop + innerH - normalized * innerH;
    return { x, y, ...item };
  });

  const linePath = coords.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = coords[idx - 1];
    const cx = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, '');

  const last = coords[coords.length - 1];
  const first = coords[0];
  const baselineY = (padTop + innerH).toFixed(1);
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`;

  const labelItems =
    trendSeries.length >= 2
      ? trendSeries.filter(
          (_, i) =>
            i === 0 ||
            i === trendSeries.length - 1 ||
            i % Math.max(1, Math.floor(trendSeries.length / 5)) === 0
        )
      : trendSeries;

  const lineGradId = `${gradId}-line`;

  return (
    <div className="sd-card-hover flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
            {t('dashboard.dailyDispatchesPayouts')}
          </h3>
          <p className="text-xs text-slate-500">
            {hasRealData
              ? t('dashboard.lastActiveDates', { count: trendSeries.length })
              : t('dashboard.logOrdersToPlot')}
          </p>
        </div>
        <div className="text-right tabular-nums shrink-0">
          <p className="text-sm font-bold text-emerald-600">
            {totalDispatchedUnits} {t('common.pcs')}
          </p>
          <p className="text-[11px] font-medium text-indigo-600">
            {t('dashboard.chartBankShort', { amount: fmtCompactINR(totalBankReceived) })}
          </p>
        </div>
      </div>

      <div className="mt-4 flex-1 flex flex-col justify-end">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible"
          role="img"
          aria-label={t('dashboard.profitChartAria')}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="55%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((step) => {
            const gy = padTop + innerH * step;
            return (
              <line
                key={step}
                x1={padX}
                x2={width - padX}
                y1={gy}
                y2={gy}
                stroke="rgba(148,163,184,0.22)"
                strokeDasharray="3 4"
              />
            );
          })}

          <path d={areaPath} fill={`url(#${gradId})`} className="sd-chart-area" />
          <path
            d={linePath}
            fill="none"
            stroke={`url(#${lineGradId})`}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="sd-chart-line"
          />

          {hasRealData &&
            coords.map((pt, idx) =>
              pt.date ? (
                <g key={pt.date + idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.75"
                    fill={isDark ? '#111C2E' : '#FFFFFF'}
                    stroke="#0EA5E9"
                    strokeWidth="2.25"
                    className="transition-transform duration-150 hover:scale-125"
                  />
                  <title>
                    {fmtShortDate(pt.date)}: {pt.dispatchedUnits || 0} {t('common.pcs')} ·{' '}
                    {t('dashboard.chartBankShort', { amount: fmtCompactINR(pt.bankReceived || 0) })}
                  </title>
                </g>
              ) : null
            )}
        </svg>

        {labelItems.length > 0 && (
          <div className="mt-1.5 flex items-center justify-between px-1 font-mono text-[10.5px] font-medium text-slate-400 tabular-nums">
            {labelItems.map((pt) => (
              <span key={pt.date}>{fmtShortDate(pt.date)}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
