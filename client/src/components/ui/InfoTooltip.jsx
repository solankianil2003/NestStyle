import { useState } from 'react';
import { HelpCircle } from 'lucide-react';

export default function InfoTooltip({ text, className = '' }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;

  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onBlur={() => setOpen(false)}
        title={text}
        aria-label={text}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 w-56 -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] font-medium leading-snug text-white shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
