const STROKE_COLORS = {
  emerald: '#059669',
  amber: '#D97706',
  indigo: '#2563EB',
  sky: '#7C3AED',
  rose: '#E11D48',
};

const DEFAULT_PATHS = {
  emerald: 'M 2 20 C 10 22, 16 12, 24 14 C 32 16, 38 6, 46 8 C 52 9, 55 4, 58 3',
  amber: 'M 2 21 C 12 18, 18 19, 26 14 C 34 9, 42 13, 50 7 C 54 4, 56 5, 58 3',
  indigo: 'M 2 12 C 12 10, 20 17, 30 16 C 40 15, 48 9, 58 11',
  sky: 'M 2 19 C 10 15, 18 20, 28 13 C 38 7, 46 12, 58 5',
  rose: 'M 2 6 C 12 8, 20 14, 30 13 C 40 12, 48 19, 58 21',
};

export default function MiniSparkline({ tone = 'emerald', series }) {
  const stroke = STROKE_COLORS[tone] || STROKE_COLORS.emerald;
  let d = DEFAULT_PATHS[tone] || DEFAULT_PATHS.emerald;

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

  return (
    <svg
      viewBox="0 0 60 24"
      className="h-6 w-14 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
