import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

export default function InfoTooltip({ text, className = '' }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(240, vw - 24);
    const center = rect.left + rect.width / 2;
    const left = Math.round(Math.max(12, Math.min(center - width / 2, vw - width - 12)));
    const placeBelow = rect.top < 110 && vh - rect.bottom > rect.top;

    if (placeBelow) {
      setCoords({
        left,
        top: Math.round(rect.bottom + 8),
        width,
      });
    } else {
      setCoords({
        left,
        bottom: Math.round(vh - rect.top + 8),
        width,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (triggerRef.current && !triggerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [open, updateCoords]);

  if (!text) return null;

  return (
    <span
      ref={triggerRef}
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

      {open &&
        typeof document !== 'undefined' &&
        coords &&
        createPortal(
          <span
            role="tooltip"
            style={coords}
            className="pointer-events-none fixed z-[1600] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] font-medium leading-snug text-white shadow-xl"
          >
            {text}
          </span>,
          document.body
        )}
    </span>
  );
}
