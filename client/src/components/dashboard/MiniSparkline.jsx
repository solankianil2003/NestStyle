import { useId } from 'react';

const STROKE_COLORS = {
  emerald: '#10B981',
  slate: '#64748B',
  amber: '#F59E0B',
  indigo: '#6366F1',
  sky: '#0EA5E9',
  violet: '#8B5CF6',
  rose: '#F43F5E',
};

const DEFAULT_PATHS = {
  emerald: 'M 2 20 C 10 22, 16 12, 24 14 C 32 16, 38 6, 46 8 C 52 9, 55 4, 58 3',
  slate: 'M 2 18 C 12 16, 20 15, 30 13 C 40 12, 48 9, 58 8',
  amber: 'M 2 21 C 12 18, 18 19, 26 14 C 34 9, 42 13, 50 7 C 54 4, 56 5, 58 3',
  indigo: 'M 2 12 C 12 10, 20 17, 30 16 C 40 15, 48 9, 58 11',
  sky: 'M 2 19 C 10 15, 18 20, 28 13 C 38 7, 46 12, 58 5',
  violet: 'M 2 17 C 12 14, 22 18, 32 11 C 42 5, 50 9, 58 4',
  rose: 'M 2 6 C 12 8, 20 14, 30 13 C 40 12, 48 19, 58 21',
};

export default function MiniSparkline({ tone = 'slate', series }) {
  const gradId = useId();
  const stroke = STROKE_COLORS[tone] || STROKE_COLORS.slate;
  let d = DEFAULT_PATHS[tone] || DEFAULT_PATHS.slate;

  if (Array.isArray(series) && series.length >= 2) {
    const vals = series.map((n) => Number(n) || 0);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const pts = vals.map((v, idx) => {
      const x = 2 + (idx / (vals.length - 1)) * 56;
      const y = 21 - ((v - min) / span) * 17;
      return [x, y];
    });
    d = pts.reduce((acc, [x, y], idx) => {
      if (idx === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = pts[idx - 1];
      const cx = ((px + x) / 2).toFixed(1);
      return `${acc} C ${cx} ${py.toFixed(1)}, ${cx} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
  }

  const areaD = `${d} L 58 23 L 2 23 Z`;

  return (
    <svg
      viewBox="0 0 60 24"
      className="h-6 w-14 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} className="sd-chart-area" />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="sd-chart-line"
      />
    </svg>
  );
}
