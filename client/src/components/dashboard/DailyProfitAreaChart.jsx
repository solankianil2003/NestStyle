import { useId } from 'react';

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
  const formatted =
    abs >= 1000
      ? `₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
      : `₹${abs.toFixed(0)}`;
  return num >= 0 ? `+${formatted}` : `−${formatted}`;
}

export default function DailyProfitAreaChart({ trendSeries = [], totalNetProfit = 0 }) {
  const gradId = useId();

  const hasRealData = trendSeries.length > 0;
  const pointsSource =
    trendSeries.length >= 2
      ? trendSeries
      : trendSeries.length === 1
        ? [
            { date: '', netProfit: 0 },
            { date: '', netProfit: Math.round((trendSeries[0].netProfit || 0) * 0.45) },
            trendSeries[0],
          ]
        : [
            { date: '', netProfit: 0 },
            { date: '', netProfit: 0 },
            { date: '', netProfit: 0 },
            { date: '', netProfit: 0 },
          ];

  const width = 460;
  const height = 168;
  const padX = 14;
  const padTop = 18;
  const padBottom = 16;
  const innerH = height - padTop - padBottom;

  const vals = pointsSource.map((d) => Number(d.netProfit) || 0);
  const minVal = Math.min(0, ...vals);
  const maxVal = Math.max(10, ...vals);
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

  const isPositive = Number(totalNetProfit) >= 0;
  const strokeHex = isPositive ? '#059669' : '#E11D48';

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
            Daily Profit Trend
          </h3>
          <p className="text-xs text-slate-500">
            {hasRealData
              ? `Last ${trendSeries.length} active order dates`
              : 'Log orders to plot daily profit wave'}
          </p>
        </div>
        <span
          className={`text-sm font-bold tabular-nums ${
            isPositive ? 'text-emerald-600' : 'text-rose-600'
          }`}
        >
          {fmtCompactINR(totalNetProfit)}
        </span>
      </div>

      <div className="mt-4 flex-1 flex flex-col justify-end">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible"
          role="img"
          aria-label="Daily Profit Trend Chart"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeHex} stopOpacity="0.24" />
              <stop offset="100%" stopColor={strokeHex} stopOpacity="0.01" />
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

          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeHex}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {hasRealData &&
            coords.map((pt, idx) =>
              pt.date ? (
                <g key={pt.date + idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill="#FFFFFF"
                    stroke={strokeHex}
                    strokeWidth="2"
                  />
                  <title>
                    {fmtShortDate(pt.date)}: {fmtCompactINR(pt.netProfit)} ({pt.ordersCount} orders)
                  </title>
                </g>
              ) : null
            )}
        </svg>

        {labelItems.length > 0 && (
          <div className="mt-1 flex items-center justify-between px-1 text-[10.5px] font-medium text-slate-400 tabular-nums">
            {labelItems.map((pt) => (
              <span key={pt.date}>{fmtShortDate(pt.date)}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
