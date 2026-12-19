import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Loader2 } from 'lucide-react';
import { LANGUAGES } from '../../i18n/languages';
import { useLanguage } from '../../hooks/useLanguage';

export default function LanguageSwitcher({ variant = 'header', align = 'right' }) {
  const { lang, setLang, currentLanguage, isLoadingLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const buttonCls =
    variant === 'auth'
      ? 'sd-btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors'
      : 'sd-btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors';

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('common.chooseLanguage')}
        className={buttonCls}
      >
        {isLoadingLang ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 shrink-0" />
        ) : (
          <Globe className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        )}
        <span className="max-w-[96px] truncate">{currentLanguage.nativeLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('common.chooseLanguage')}
          className={`sd-dropdown-enter absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 w-64 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl z-50 max-h-80 overflow-y-auto`}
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
                      <span className="text-[10px] font-semibold text-emerald-700">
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
      )}
    </div>
  );
}
