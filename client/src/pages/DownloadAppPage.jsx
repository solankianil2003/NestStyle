import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Moon,
  QrCode,
  RotateCcw,
  Settings2,
  Share2,
  Smartphone,
  Sun,
  TabletSmartphone,
  X,
} from 'lucide-react';
import brand from '../config/brand';
import { useLanguage } from '../hooks/useLanguage';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';

function normalizeSafeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
  }
  return '';
}

function readStoredLinks() {
  try {
    const raw = localStorage.getItem(brand.appLinksStorageKey);
    if (!raw) return { androidUrl: '', iosUrl: '' };
    const parsed = JSON.parse(raw);
    const savedAndroid = normalizeSafeUrl(parsed?.androidUrl);
    const isLegacyExpoPage =
      savedAndroid.includes('expo.dev/accounts/solankianil2003/projects/neststyle/builds/') ||
      savedAndroid.includes('solankianil2003/NestStyle-IN-APP/releases/download/v1.0.0/') ||
      savedAndroid.includes('solankianil2003/NestStyle-IN-APP/releases/download/v1.0.1/');
    return {
      androidUrl: isLegacyExpoPage ? '' : savedAndroid,
      iosUrl: normalizeSafeUrl(parsed?.iosUrl),
    };
  } catch {
    return { androidUrl: '', iosUrl: '' };
  }
}

function QrPreviewBox({ url, caption, fallbackLabel }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!url) {
      setDataUrl('');
      return () => {
        active = false;
      };
    }
    QRCode.toDataURL(url, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((out) => {
        if (active) setDataUrl(out);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [url]);

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 text-center">
      <div className="flex h-40 w-40 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={caption}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-slate-400">
            <QrCode className="h-8 w-8" />
            <span className="text-[11px] font-medium">{fallbackLabel}</span>
          </div>
        )}
      </div>
      <p className="mt-2.5 max-w-xs text-xs leading-relaxed text-slate-600">{caption}</p>
    </div>
  );
}

export default function DownloadAppPage({ standalone = false }) {
  const { t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const { showSuccess, showError } = useToast();

  const [storedLinks, setStoredLinks] = useState(readStoredLinks);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftAndroid, setDraftAndroid] = useState('');
  const [draftIos, setDraftIos] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const androidUrl = storedLinks.androidUrl || normalizeSafeUrl(brand.androidAppUrl);
  const iosUrl = storedLinks.iosUrl || normalizeSafeUrl(brand.iosAppUrl);
  const hasNativeIos = Boolean(iosUrl);
  const isDirectApk = androidUrl.toLowerCase().includes('.apk');

  const webAppOriginUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return '';
  }, []);

  const iosActiveUrl = hasNativeIos ? iosUrl : webAppOriginUrl;

  const rawAndroidSteps = t('downloadApp.androidSteps');
  const androidSteps = Array.isArray(rawAndroidSteps) ? rawAndroidSteps : [];

  const rawIosSteps = t(hasNativeIos ? 'downloadApp.iosReadySteps' : 'downloadApp.iosWebSteps');
  const iosSteps = Array.isArray(rawIosSteps) ? rawIosSteps : [];

  const rawSyncFeatures = t('downloadApp.syncFeatures');
  const syncFeatures = Array.isArray(rawSyncFeatures) ? rawSyncFeatures : [];

  const openEditor = () => {
    setDraftAndroid(androidUrl);
    setDraftIos(iosUrl);
    setEditorOpen(true);
  };

  const handleCopy = async (key, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showSuccess(t('downloadApp.copiedToast'));
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1800);
    } catch {
      showError(t('common.genericError'));
    }
  };

  const handleSaveLinks = (e) => {
    e.preventDefault();
    const cleanAndroid = draftAndroid.trim() ? normalizeSafeUrl(draftAndroid) : '';
    const cleanIos = draftIos.trim() ? normalizeSafeUrl(draftIos) : '';
    if (draftAndroid.trim() && !cleanAndroid) {
      showError(t('common.genericError'));
      return;
    }
    if (draftIos.trim() && !cleanIos) {
      showError(t('common.genericError'));
      return;
    }
    const next = {
      androidUrl: cleanAndroid,
      iosUrl: cleanIos,
    };
    setStoredLinks(next);
    try {
      localStorage.setItem(brand.appLinksStorageKey, JSON.stringify(next));
    } catch {
    }
    setEditorOpen(false);
    showSuccess(t('downloadApp.savedLinksToast'));
  };

  const handleResetLinks = () => {
    const empty = { androidUrl: '', iosUrl: '' };
    setStoredLinks(empty);
    try {
      localStorage.removeItem(brand.appLinksStorageKey);
    } catch {
    }
    setDraftAndroid(normalizeSafeUrl(brand.androidAppUrl));
    setDraftIos(normalizeSafeUrl(brand.iosAppUrl));
    setEditorOpen(false);
    showSuccess(t('downloadApp.resetLinksToast'));
  };

  const pageBody = (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#0B131E] p-6 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-2.5">
            <p className="text-xs font-medium tracking-wide text-emerald-400">
              {brand.appName} ·{' '}
              {t('downloadApp.metaSummary', {
                pkg: brand.appPackageId,
                version: brand.appVersion,
              })}
            </p>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white [text-wrap:balance]">
              {t('downloadApp.heroTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">{t('downloadApp.heroSub')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (editorOpen ? setEditorOpen(false) : openEditor())}
              className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/[0.14] whitespace-nowrap shrink-0 transition-colors"
            >
              <Settings2 className="h-3.5 w-3.5 text-emerald-400" />
              {t('downloadApp.configureLinksBtn')}
            </button>
          </div>
        </div>
      </section>

      {editorOpen && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {t('downloadApp.editTitle')}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">{t('downloadApp.editSub')}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={t('common.close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveLinks} className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label
                htmlFor="dl-android-url"
                className="block text-xs font-semibold text-slate-700"
              >
                {t('downloadApp.androidUrlLabel')}
              </label>
              <input
                id="dl-android-url"
                type="url"
                value={draftAndroid}
                onChange={(e) => setDraftAndroid(e.target.value)}
                placeholder="https://..."
                className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="dl-ios-url"
                className="block text-xs font-semibold text-slate-700"
              >
                {t('downloadApp.iosUrlLabel')}
              </label>
              <input
                id="dl-ios-url"
                type="url"
                value={draftIos}
                onChange={(e) => setDraftIos(e.target.value)}
                placeholder={t('downloadApp.iosUrlPlaceholder')}
                className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div className="lg:col-span-2 flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleResetLinks}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('downloadApp.resetLinksBtn')}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
                {t('downloadApp.saveLinksBtn')}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        <article className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {t('downloadApp.androidTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('downloadApp.androidSub')}</p>
                </div>
              </div>
            </div>

            <QrPreviewBox
              url={androidUrl}
              caption={t('downloadApp.androidScanHint')}
              fallbackLabel="Android APK"
            />

            <ol className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed text-slate-700">
              {androidSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
            <a
              href={androidUrl}
              download={isDirectApk ? 'NestStyle.apk' : undefined}
              target={isDirectApk ? undefined : '_blank'}
              rel={isDirectApk ? undefined : 'noopener noreferrer'}
              className="sd-btn-press inline-flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 whitespace-nowrap transition-colors"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>{t('downloadApp.androidBtn')}</span>
              {!isDirectApk && <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />}
            </a>
            <button
              type="button"
              onClick={() => handleCopy('android', androidUrl)}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedKey === 'android' ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
              <span>{t('downloadApp.copyLinkBtn')}</span>
            </button>
          </div>
        </article>

        <article className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600">
                  <TabletSmartphone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {t('downloadApp.iosTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {hasNativeIos ? t('downloadApp.iosSubReady') : t('downloadApp.iosSubWeb')}
                  </p>
                </div>
              </div>
            </div>

            <QrPreviewBox
              url={iosActiveUrl}
              caption={
                hasNativeIos ? t('downloadApp.iosScanReady') : t('downloadApp.iosScanWeb')
              }
              fallbackLabel="iPhone"
            />

            <ol className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed text-slate-700">
              {iosSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
            {hasNativeIos ? (
              <a
                href={iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="sd-btn-press inline-flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-slate-800 whitespace-nowrap transition-colors"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>{t('downloadApp.iosBtn')}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
              </a>
            ) : (
              <button
                type="button"
                onClick={openEditor}
                className="sd-btn-press inline-flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-slate-800 whitespace-nowrap transition-colors"
              >
                <Settings2 className="h-4 w-4 shrink-0" />
                <span>{t('downloadApp.iosAddLinkBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCopy('ios', iosActiveUrl)}
              className="sd-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedKey === 'ios' ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
              <span>{t('downloadApp.copyLinkBtn')}</span>
            </button>
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-slate-200/80">
          {syncFeatures.map((feat, idx) => (
            <div key={idx} className={idx > 0 ? 'md:pl-5' : ''}>
              <h4 className="text-sm font-bold text-slate-900">{feat.title}</h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  if (!standalone) {
    return pageBody;
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('downloadApp.backToSignIn')}</span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher variant="header" align="right" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? t('nav.lightMode') : t('nav.darkMode')}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{pageBody}</main>
    </div>
  );
}
