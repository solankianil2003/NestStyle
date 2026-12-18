import { useCallback, useEffect, useMemo, useState } from 'react';
import { LanguageContext } from '../context/contexts';
import brand from '../config/brand';
import { DEFAULT_LANGUAGE_CODE, LANGUAGES, LANGUAGE_MAP } from './languages';
import enLocale from './locales/en';

const LOCALE_LOADERS = {
  hinglish: () => import('./locales/hinglish'),
  hi: () => import('./locales/hi'),
  gu: () => import('./locales/gu'),
  mr: () => import('./locales/mr'),
  kn: () => import('./locales/kn'),
  ta: () => import('./locales/ta'),
  te: () => import('./locales/te'),
  bn: () => import('./locales/bn'),
  pa: () => import('./locales/pa'),
  ml: () => import('./locales/ml'),
};

const FONT_LINK_ID = 'sellerdesk-i18n-font';

function getStoredLang() {
  try {
    const saved = localStorage.getItem(brand.langStorageKey);
    if (saved && LANGUAGE_MAP[saved]) return saved;
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_LANGUAGE_CODE;
}

function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;
  const parts = String(path).split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

function interpolate(str, vars) {
  if (typeof str !== 'string' || !vars) return str;
  return str.replace(/\{\{(\w+)\}\}/g, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : `{{${k}}}`
  );
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getStoredLang);
  const [loadedLocales, setLoadedLocales] = useState({ en: enLocale });
  const [isLoadingLang, setIsLoadingLang] = useState(false);

  const currentLanguage = LANGUAGE_MAP[lang] || LANGUAGE_MAP[DEFAULT_LANGUAGE_CODE];

  useEffect(() => {
    let active = true;

    async function ensureLocale() {
      if (lang === 'en' || loadedLocales[lang]) {
        setIsLoadingLang(false);
        return;
      }
      const loader = LOCALE_LOADERS[lang];
      if (!loader) return;
      setIsLoadingLang(true);
      try {
        const mod = await loader();
        if (active && mod?.default) {
          setLoadedLocales((prev) => ({ ...prev, [lang]: mod.default }));
        }
      } catch {
        // Fallback silently to English if chunk fails to load
      } finally {
        if (active) setIsLoadingLang(false);
      }
    }

    ensureLocale();
    return () => {
      active = false;
    };
  }, [lang, loadedLocales]);

  useEffect(() => {
    const meta = LANGUAGE_MAP[lang] || LANGUAGE_MAP[DEFAULT_LANGUAGE_CODE];
    document.documentElement.lang = lang === 'hinglish' ? 'en' : lang;
    document.documentElement.dir = meta.dir || 'ltr';
    document.documentElement.style.setProperty('--font-i18n', meta.fontFamily);

    const existingLink = document.getElementById(FONT_LINK_ID);
    if (meta.googleFontParam) {
      const href = `https://fonts.googleapis.com/css2?family=${meta.googleFontParam}&display=swap`;
      if (existingLink) {
        if (existingLink.getAttribute('href') !== href) {
          existingLink.setAttribute('href', href);
        }
      } else {
        const link = document.createElement('link');
        link.id = FONT_LINK_ID;
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      }
    } else if (existingLink) {
      existingLink.remove();
    }
  }, [lang]);

  const setLang = useCallback((nextCode) => {
    const valid = LANGUAGE_MAP[nextCode] ? nextCode : DEFAULT_LANGUAGE_CODE;
    setLangState(valid);
    try {
      localStorage.setItem(brand.langStorageKey, valid);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const activeDictionary = loadedLocales[lang] || enLocale;

  const t = useCallback(
    (key, vars) => {
      let val = getNestedValue(activeDictionary, key);
      if (val === undefined) {
        val = getNestedValue(enLocale, key);
      }
      if (val === undefined) return key;
      if (typeof val === 'string') return interpolate(val, vars);
      return val;
    },
    [activeDictionary]
  );

  const tEnum = useCallback(
    (group, rawValue) => {
      if (rawValue === undefined || rawValue === null) return '';
      const raw = String(rawValue);
      const fromActive = activeDictionary?.enums?.[group]?.[raw];
      if (fromActive !== undefined) return fromActive;
      const fromEn = enLocale?.enums?.[group]?.[raw];
      return fromEn !== undefined ? fromEn : raw;
    },
    [activeDictionary]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      tEnum,
      currentLanguage,
      languages: LANGUAGES,
      isLoadingLang,
    }),
    [lang, setLang, t, tEnum, currentLanguage, isLoadingLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
