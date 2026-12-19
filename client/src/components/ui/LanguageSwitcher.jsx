import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Globe, Loader2 } from 'lucide-react';
import { LANGUAGES } from '../../i18n/languages';
import { useLanguage } from '../../hooks/useLanguage';

export default function LanguageSwitcher({ variant = 'header', align = 'right' }) {
  const { lang, setLang, currentLanguage, isLoadingLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const wrapRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = useCallback(() => {
    const trigger = wrapRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const edge = vw < 640 ? 12 : 16;
    const panelWidth = Math.min(vw < 640 ? 320 : 264, vw - edge * 2);

    let left;
    if (vw < 640) {
      left = Math.round((vw - panelWidth) / 2);
    } else {
      const preferred = align === 'left' ? rect.left : rect.right - panelWidth;
      left = Math.round(Math.max(edge, Math.min(preferred, vw - panelWidth - edge)));
    }

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;

    if (openUpward) {
      setMenuStyle({
        left,
        bottom: Math.max(12, Math.round(vh - rect.top + 8)),
        width: panelWidth,
        maxHeight: Math.min(340, Math.max(160, Math.round(spaceAbove - 8))),
        transformOrigin: vw < 640 ? 'bottom center' : align === 'left' ? 'bottom left' : 'bottom right',
      });
    } else {
      setMenuStyle({
        left,
        top: Math.max(12, Math.round(rect.bottom + 8)),
        width: panelWidth,
        maxHeight: Math.min(340, Math.max(160, Math.round(spaceBelow - 8))),
        transformOrigin: vw < 640 ? 'top center' : align === 'left' ? 'top left' : 'top right',
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (wrapRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  const buttonCls =
    variant === 'auth'
      ? 'sd-btn-press inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-2.5 sm:px-3 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors'
      : 'sd-btn-press inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center sm:gap-1.5 rounded-xl border border-slate-200/90 bg-white sm:px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shrink-0';

  const labelCls =
    variant === 'auth'
      ? 'max-w-[84px] sm:max-w-[104px] truncate'
      : 'hidden sm:inline max-w-[104px] truncate';

  const chevronCls =
    variant === 'auth'
      ? 'h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150'
      : 'hidden sm:block h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150';

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={currentLanguage.nativeLabel}
        aria-label={`${t('common.chooseLanguage')}: ${currentLanguage.nativeLabel}`}
        className={buttonCls}
      >
        {isLoadingLang ? (
          <Loader2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin text-emerald-600 shrink-0" />
        ) : (
          <Globe className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-600 shrink-0" />
        )}
        <span className={labelCls}>{currentLanguage.nativeLabel}</span>
        <ChevronDown className={`${chevronCls} ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        menuStyle &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[1390] bg-slate-900/15 backdrop-blur-[1px] sm:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={menuRef}
              role="listbox"
              aria-label={t('common.chooseLanguage')}
              style={menuStyle}
              className="sd-dropdown-enter fixed z-[1400] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              {LANGUAGES.map((item) => {
                const active = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setLang(item.code);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-slate-900">
                          {item.nativeLabel}
                        </span>
                        {item.isDefault && (
                          <span className="shrink-0 text-[10px] font-semibold text-emerald-700">
                            · {t('common.default')}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">{item.englishLabel}</p>
                    </div>
                    {active && <Check className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
