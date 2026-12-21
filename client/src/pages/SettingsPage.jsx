import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import api, { extractApiError } from '../lib/api';
import brand from '../config/brand';
import PlatformBadge from '../components/ui/PlatformBadge';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import InfoTooltip from '../components/ui/InfoTooltip';
import { evaluateListingEconomics, solveRecommendedPrice } from '../lib/listingEconomics';
import MuiSelectField, { MuiMenuItem } from '../components/ui/MuiSelectField';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const GST_STATE_CODES = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  10: 'Bihar',
  11: 'Sikkim',
  12: 'Arunachal Pradesh',
  13: 'Nagaland',
  14: 'Manipur',
  15: 'Mizoram',
  16: 'Tripura',
  17: 'Meghalaya',
  18: 'Assam',
  19: 'West Bengal',
  20: 'Jharkhand',
  21: 'Odisha',
  22: 'Chhattisgarh',
  23: 'Madhya Pradesh',
  24: 'Gujarat',
  26: 'Dadra & Nagar Haveli',
  27: 'Maharashtra',
  29: 'Karnataka',
  30: 'Goa',
  31: 'Lakshadweep',
  32: 'Kerala',
  33: 'Tamil Nadu',
  34: 'Puducherry',
  35: 'Andaman & Nicobar',
  36: 'Telangana',
  37: 'Andhra Pradesh',
  38: 'Ladakh',
};

export default function SettingsPage() {
  const {
    user,
    authUser,
    canEditWorkspace,
    isPartnerWorkspace,
    activeWorkspaceId,
    sharedWorkspaces,
    updateProfile,
    switchWorkspace,
    refreshAuth,
  } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, currentLanguage, languages, lang, setLang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    businessName: brand.defaultBusinessName,
    brandName: brand.defaultBrandName,
    gstNumber: '',
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  const [pinForm, setPinForm] = useState({ currentPassword: '', recoveryPin: '' });
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState('');

  const [resetForm, setResetForm] = useState({ password: '', confirmation: '' });
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const [workspaceSummary, setWorkspaceSummary] = useState({
    partners: [],
    sharedWithMe: [],
    recordCounts: {
      products: 0,
      packagingItems: 0,
      packingRecipes: 0,
      stockMovements: 0,
      orders: 0,
      returnHolds: 0,
      expenses: 0,
      settlements: 0,
      totalRecords: 0,
    },
  });
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [backupPreview, setBackupPreview] = useState(null);
  const [restoreMode, setRestoreMode] = useState('merge');
  const [applyProfileSettings, setApplyProfileSettings] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const backupFileInputRef = useRef(null);

  const [partnerForm, setPartnerForm] = useState({
    email: '',
    name: '',
    permission: 'read',
  });
  const [addingPartner, setAddingPartner] = useState(false);
  const [togglingPartnerId, setTogglingPartnerId] = useState('');
  const [removingPartnerId, setRemovingPartnerId] = useState('');

  const loadWorkspaceSummary = useCallback(async () => {
    if (!authUser || !user) return;
    setLoadingWorkspace(true);
    try {
      const { data } = await api.get('/api/workspace/summary');
      setWorkspaceSummary({
        partners: Array.isArray(data?.partners) ? data.partners : [],
        sharedWithMe: Array.isArray(data?.sharedWithMe) ? data.sharedWithMe : [],
        recordCounts: data?.recordCounts || {},
      });
    } catch {
    } finally {
      setLoadingWorkspace(false);
    }
  }, [authUser, user]);

  useEffect(() => {
    loadWorkspaceSummary();
  }, [loadWorkspaceSummary]);

  useEffect(() => {
    if (location.hash === '#backup-partners') {
      const timer = setTimeout(() => {
        const el = document.getElementById('backup-partners');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [location.hash]);

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || '',
      businessName: user.businessName || brand.defaultBusinessName,
      brandName: user.brandName || brand.defaultBrandName,
      gstNumber: user.gstNumber || '',
      packagingCostPerOrder: user.defaultBufferSettings?.packagingCostPerOrder ?? 7.5,
      returnBufferPct: user.defaultBufferSettings?.returnBufferPct ?? 12,
      targetMarginPct: user.defaultBufferSettings?.targetMarginPct ?? 20,
    });
  }, [user]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = t('settings.errOwnerReq');
    if (!form.businessName.trim()) next.businessName = t('settings.errBizReq');
    if (!form.brandName.trim()) next.brandName = t('settings.errBrandReq');
    const gst = form.gstNumber.trim().toUpperCase();
    if (gst && !GSTIN_REGEX.test(gst)) {
      next.gstNumber = t('settings.errGstinInvalid', { sample: brand.sampleGstin });
    }
    if (Number(form.packagingCostPerOrder) < 0) {
      next.packagingCostPerOrder = t('settings.errPackNeg');
    }
    if (Number(form.returnBufferPct) < 0 || Number(form.returnBufferPct) > 100) {
      next.returnBufferPct = t('settings.errRetRange');
    }
    if (Number(form.targetMarginPct) < 0 || Number(form.targetMarginPct) > 100) {
      next.targetMarginPct = t('settings.errMarginRange');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isOwnerSession) {
      showError(t('workspace.partnerViewingNoticeSub'));
      return;
    }
    if (!validate()) return;

    setSaving(true);
    try {
      await updateProfile({
        name: form.name.trim(),
        businessName: form.businessName.trim(),
        brandName: form.brandName.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        defaultBufferSettings: {
          packagingCostPerOrder: Number(form.packagingCostPerOrder) || 0,
          returnBufferPct: Number(form.returnBufferPct) || 0,
          targetMarginPct: Number(form.targetMarginPct) || 0,
        },
      });
      showSuccess(t('settings.toastProfileSaved'));
    } catch (err) {
      showError(extractApiError(err, t('settings.profileUpdateFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwError('');

    if (!isOwnerSession) {
      setPwError(t('workspace.partnerViewingNoticeSub'));
      return;
    }
    if (authUser?.isDemo) {
      setPwError(t('settings.errDemoPw'));
      return;
    }
    if (!pwForm.currentPassword) {
      setPwError(t('settings.errCurPwReq'));
      return;
    }
    if (pwForm.newPassword.length < 8) {
      setPwError(t('settings.errNewPwMin8'));
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError(t('settings.errPwMismatch'));
      return;
    }

    setPwSaving(true);
    try {
      await api.put('/api/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showSuccess(t('settings.toastPwUpdated'));
    } catch (err) {
      const msg = extractApiError(err, t('settings.pwUpdateFailed'));
      setPwError(msg);
      showError(msg);
    } finally {
      setPwSaving(false);
    }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    setPinError('');
    if (!isOwnerSession) {
      setPinError(t('workspace.partnerViewingNoticeSub'));
      return;
    }
    if (authUser?.isDemo) {
      setPinError(t('settings.errDemoPw'));
      return;
    }
    if (!pinForm.currentPassword) {
      setPinError(t('settings.errCurPwReq'));
      return;
    }
    const cleanPin = pinForm.recoveryPin.trim();
    if (cleanPin.length < 4 || cleanPin.length > 8) {
      setPinError(t('auth.errPinRange'));
      return;
    }

    setPinSaving(true);
    try {
      await api.put('/api/auth/recovery-pin', {
        currentPassword: pinForm.currentPassword,
        recoveryPin: cleanPin,
      });
      setPinForm({ currentPassword: '', recoveryPin: '' });
      await refreshAuth();
      showSuccess(t('settings.toastPinUpdated'));
    } catch (err) {
      const msg = extractApiError(err, t('common.genericError'));
      setPinError(msg);
      showError(msg);
    } finally {
      setPinSaving(false);
    }
  };

  const handleResetWorkspace = async (e) => {
    e.preventDefault();
    setResetError('');

    if (!isOwnerSession) {
      setResetError(t('workspace.partnerViewingNoticeSub'));
      return;
    }
    if (authUser?.isDemo) {
      setResetError(t('settings.errDemoReset'));
      return;
    }
    if (!resetForm.password) {
      setResetError(t('settings.errResetPwReq'));
      return;
    }
    if (resetForm.confirmation.trim().toUpperCase() !== 'RESET') {
      setResetError(t('settings.errResetConfirm'));
      return;
    }

    setResetting(true);
    try {
      const { data } = await api.post('/api/auth/reset-workspace', {
        password: resetForm.password,
        confirmation: resetForm.confirmation.trim().toUpperCase(),
      });
      setResetForm({ password: '', confirmation: '' });
      await loadWorkspaceSummary();
      showSuccess(
        t('settings.toastResetDone', { count: data?.deleted?.totalDeleted ?? 0 })
      );
    } catch (err) {
      const msg = extractApiError(err, t('settings.resetFailed'));
      setResetError(msg);
      showError(msg);
    } finally {
      setResetting(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (!canEditWorkspace) {
      showError(t('workspace.downloadBackupBlockedReadOnly'));
      return;
    }
    setDownloadingBackup(true);
    try {
      const res = await api.get('/api/workspace/backup', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        String(user?.brandName || brand.csvPrefix || 'shop')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'shop';
      a.href = url;
      a.download = `${brand.csvPrefix}-backup-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showSuccess(t('workspace.downloadBackupSuccess'));
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleSelectBackupFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
        showError(t('workspace.invalidBackupFile'));
        setBackupPreview(null);
        return;
      }
      const d = parsed.data;
      setBackupPreview({
        fileName: file.name,
        raw: parsed,
        sourceBrand: parsed.sourceAccount?.brandName || brand.defaultBrandName,
        sourceBusiness: parsed.sourceAccount?.businessName || brand.defaultBusinessName,
        exportedAt: parsed.exportedAt || '',
        counts: {
          products: Array.isArray(d.products) ? d.products.length : 0,
          orders: Array.isArray(d.orders) ? d.orders.length : 0,
          packaging: Array.isArray(d.packagingItems) ? d.packagingItems.length : 0,
          expenses: Array.isArray(d.expenses) ? d.expenses.length : 0,
          settlements: Array.isArray(d.settlements) ? d.settlements.length : 0,
        },
      });
    } catch {
      showError(t('workspace.invalidBackupFile'));
      setBackupPreview(null);
    }
  };

  const handleRestoreBackup = async () => {
    if (!backupPreview?.raw) return;
    if (authUser?.isDemo || isPartnerWorkspace) return;

    setImportingBackup(true);
    try {
      const { data } = await api.post('/api/workspace/restore', {
        backup: backupPreview.raw,
        mode: restoreMode,
        applyProfileSettings,
      });
      setBackupPreview(null);
      if (backupFileInputRef.current) {
        backupFileInputRef.current.value = '';
      }
      await Promise.all([refreshAuth(), loadWorkspaceSummary()]);
      showSuccess(
        t('workspace.importSuccess', { count: data?.importedCounts?.totalImported ?? 0 })
      );
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setImportingBackup(false);
    }
  };

  const handleConnectPartner = async (e) => {
    e.preventDefault();
    if (authUser?.isDemo || isPartnerWorkspace) return;
    const email = partnerForm.email.trim().toLowerCase();
    if (!email) {
      showError(t('auth.errEmailReq'));
      return;
    }

    setAddingPartner(true);
    try {
      await api.post('/api/workspace/partners', {
        email,
        name: partnerForm.name.trim(),
        permission: partnerForm.permission,
      });
      setPartnerForm({ email: '', name: '', permission: 'read' });
      await loadWorkspaceSummary();
      showSuccess(t('workspace.partnerConnectedToast', { email }));
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setAddingPartner(false);
    }
  };

  const handleTogglePartnerPermission = async (partner, nextPermission) => {
    if (!partner || partner.permission === nextPermission) return;
    setTogglingPartnerId(partner.id);
    try {
      await api.patch(`/api/workspace/partners/${partner.id}`, {
        permission: nextPermission,
      });
      await loadWorkspaceSummary();
      showSuccess(
        nextPermission === 'edit'
          ? t('workspace.permUpdatedEdit', { email: partner.partnerEmail })
          : t('workspace.permUpdatedRead', { email: partner.partnerEmail })
      );
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setTogglingPartnerId('');
    }
  };

  const handleRemovePartner = async (partner) => {
    setRemovingPartnerId(partner.id);
    try {
      await api.delete(`/api/workspace/partners/${partner.id}`);
      await loadWorkspaceSummary();
      showSuccess(t('workspace.partnerRemovedToast', { email: partner.partnerEmail }));
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    } finally {
      setRemovingPartnerId('');
    }
  };

  const handleOpenSharedShop = async (ownerId) => {
    try {
      await switchWorkspace(ownerId);
      const target = sharedWorkspaces.find((s) => s.ownerId === ownerId);
      showSuccess(
        target
          ? t('workspace.switchedToPartner', { shop: target.brandName })
          : t('workspace.switchedToOwn')
      );
      navigate('/dashboard');
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    }
  };

  const handleLeaveSharedShop = async (sw) => {
    try {
      await api.delete(`/api/workspace/leave/${sw.ownerId}`);
      if (activeWorkspaceId === sw.ownerId) {
        await switchWorkspace('');
      } else {
        await refreshAuth();
      }
      await loadWorkspaceSummary();
      showSuccess(t('workspace.leftShopToast', { shop: sw.brandName }));
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    }
  };

  const normalizedGst = form.gstNumber.trim().toUpperCase();
  const isValidGst = Boolean(normalizedGst && GSTIN_REGEX.test(normalizedGst));
  const gstStateCode = isValidGst ? normalizedGst.slice(0, 2) : '';
  const gstStateName = gstStateCode ? GST_STATE_CODES[gstStateCode] : '';
  const gstBadgeLabel = gstStateName
    ? t('settings.stateActive', { state: gstStateName, code: gstStateCode })
    : t('settings.validGstinActive');

  const sampleBaseCost = 170;
  const pCost = Math.max(0, Number(form.packagingCostPerOrder) || 0);
  const retBufRate = Math.max(0, Math.min(60, Number(form.returnBufferPct) || 0));
  const marginRate = Math.max(0, Math.min(65, Number(form.targetMarginPct) || 0));
  const gstRate = 5;
  const sampleDtoPct = 8;
  const sampleReverseReturnFee = 155;
  const sampleForwardShipFee = 61;

  const { recommendedPrice } = solveRecommendedPrice({
    wCost: sampleBaseCost,
    tagCost: 0,
    packCost: pCost,
    gstRate,
    commRate: 0,
    closingFee: 0,
    forwardShipFee: sampleForwardShipFee,
    shipDeductedFromSeller: false,
    rtoPct: retBufRate,
    dtoPct: sampleDtoPct,
    reverseReturnFee: sampleReverseReturnFee,
    targetMarginPct: marginRate,
  });

  const simEval = evaluateListingEconomics({
    sellingPrice: recommendedPrice,
    wCost: sampleBaseCost,
    tagCost: 0,
    packCost: pCost,
    gstRate,
    commRate: 0,
    closingFee: 0,
    forwardShipFee: sampleForwardShipFee,
    shipDeductedFromSeller: false,
    rtoPct: retBufRate,
    dtoPct: sampleDtoPct,
    reverseReturnFee: sampleReverseReturnFee,
  });

  const returnBufferReserve = simEval.avgReturnLossPerOrder;
  const gstOutput = simEval.gstDeduction;
  const netProfitPerOrder = simEval.trueProfitPerOrder;

  const displayBusiness = form.businessName.trim() || brand.defaultBusinessName;
  const displayBrand = form.brandName.trim() || brand.defaultBrandName;
  const brandInitial =
    displayBrand.charAt(0).toUpperCase() ||
    brand.defaultBrandName.charAt(0).toUpperCase() ||
    'S';

  const inputCls =
    'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

  const isOwnerSession = !isPartnerWorkspace;
  const ownAccount = authUser || user;
  const resetTargetName =
    [ownAccount?.brandName, ownAccount?.name].filter(Boolean).join(' · ') ||
    ownAccount?.businessName ||
    ownAccount?.email ||
    brand.defaultBrandName;
  const counts = workspaceSummary.recordCounts || {};
  const sharedList =
    workspaceSummary.sharedWithMe.length > 0 ? workspaceSummary.sharedWithMe : sharedWorkspaces;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('settings.title')}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            {t('settings.subtitle')}
          </p>
        </div>
      </section>

      {isPartnerWorkspace && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3.5 text-amber-950">
          <div className="flex items-start gap-3 min-w-0">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold">
                {t('workspace.partnerViewingNoticeTitle', { shop: displayBrand })}
              </p>
              <p className="text-xs text-amber-900/80">
                {t('workspace.partnerViewingNoticeSub')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => switchWorkspace('')}
            className="sd-btn-press rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100/40 shrink-0"
          >
            {t('workspace.backToMyShop')}
          </button>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.identityTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('settings.identitySub')}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {t('settings.verifiedAccount')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700">
                  {t('settings.ownerName')}
                </label>
                <input
                  id="set-name"
                  type="text"
                  disabled={!isOwnerSession}
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder={brand.sampleOwnerName}
                  className={`${inputCls} ${
                    errors.name ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.name && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="set-email" className="block text-xs font-semibold text-slate-700">
                  {t('settings.accountEmail')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="set-email"
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-20 text-sm text-slate-500 cursor-not-allowed"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">
                    {t('settings.loginId')}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="set-business"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t('settings.legalName')}
                </label>
                <input
                  id="set-business"
                  type="text"
                  disabled={!isOwnerSession}
                  value={form.businessName}
                  onChange={(e) => handleChange('businessName', e.target.value)}
                  placeholder={brand.defaultBusinessName}
                  className={`${inputCls} ${
                    errors.businessName ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.businessName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.businessName}</p>
                )}
              </div>

              <div>
                <label htmlFor="set-brand" className="block text-xs font-semibold text-slate-700">
                  {t('settings.brandName')}
                </label>
                <input
                  id="set-brand"
                  type="text"
                  disabled={!isOwnerSession}
                  value={form.brandName}
                  onChange={(e) => handleChange('brandName', e.target.value)}
                  placeholder={brand.defaultBrandName}
                  className={`${inputCls} ${
                    errors.brandName ? 'border-rose-400 focus:border-rose-500' : ''
                  }`}
                />
                {errors.brandName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.brandName}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="set-gst" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <span>
                    {t('settings.gstinOptional')}{' '}
                    <span className="font-normal text-slate-400">({t('common.optional')})</span>
                  </span>
                  <InfoTooltip text={t('tooltips.gst')} />
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="set-gst"
                    type="text"
                    maxLength={15}
                    disabled={!isOwnerSession}
                    value={form.gstNumber}
                    onChange={(e) => handleChange('gstNumber', e.target.value.toUpperCase())}
                    placeholder={`e.g. ${brand.sampleGstin}`}
                    className={`block w-full rounded-xl border bg-white py-2.5 pl-3.5 text-sm font-mono uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
                      isValidGst ? 'pr-44' : 'pr-3.5'
                    } ${
                      errors.gstNumber
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                        : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-500/15'
                    }`}
                  />
                  {isValidGst && (
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {gstBadgeLabel}
                    </span>
                  )}
                </div>
                {errors.gstNumber ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.gstNumber}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    {t('settings.gstHelper')}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Sliders className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t('settings.bufferRulesTitle')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('settings.bufferRulesSub')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="set-pkg" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{t('settings.defaultPackOrder')}</span>
                  <InfoTooltip text={t('tooltips.packCost')} />
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-pkg"
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!isOwnerSession}
                    value={form.packagingCostPerOrder}
                    onChange={(e) => handleChange('packagingCostPerOrder', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    ₹
                  </span>
                </div>
                {errors.packagingCostPerOrder && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.packagingCostPerOrder}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="set-ret" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{t('settings.defaultReturnBuffer')}</span>
                  <InfoTooltip text={t('tooltips.returnBuffer')} />
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-ret"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!isOwnerSession}
                    value={form.returnBufferPct}
                    onChange={(e) => handleChange('returnBufferPct', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    %
                  </span>
                </div>
                {errors.returnBufferPct && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.returnBufferPct}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="set-margin" className="block text-xs font-semibold text-slate-700">
                  {t('settings.targetMargin')}
                </label>
                <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <input
                    id="set-margin"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!isOwnerSession}
                    value={form.targetMarginPct}
                    onChange={(e) => handleChange('targetMarginPct', e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  <span className="flex items-center justify-center border-l border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-500">
                    %
                  </span>
                </div>
                {errors.targetMarginPct && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.targetMarginPct}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-5">
              <span className="text-xs text-slate-500">
                {t('settings.bufferHelper')}
              </span>
              <button
                type="submit"
                disabled={saving || !isOwnerSession}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? t('common.saving') : t('settings.saveProfileBtn')}
              </button>
            </div>
          </section>
        </form>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.languageTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('settings.languageSub')}</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {t('settings.activeLangBadge', { lang: currentLanguage.nativeLabel })}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-700">
                  {t('settings.hubCoverageLabel', { hub: currentLanguage.hubNote })}
                </p>
                <p className="text-[11px] text-slate-500">{t('settings.langSavedClientNote')}</p>
              </div>
              <LanguageSwitcher variant="header" align="right" />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {(languages || []).map((item) => {
                const selected = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.nativeLabel}
                  </button>
                );
              })}
            </div>
          </section>

          <div id="backup-partners" className="space-y-6 scroll-mt-24">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                    <Database className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900">
                      {t('workspace.backupTitle')}
                    </h3>
                    <p className="text-xs text-slate-500">{t('workspace.backupSub')}</p>
                  </div>
                </div>
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                  {t('workspace.backupBadge', { count: counts.totalRecords || 0 })}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 tabular-nums">
                {[
                  { label: t('workspace.countProducts'), val: counts.products || 0 },
                  { label: t('workspace.countOrders'), val: counts.orders || 0 },
                  { label: t('workspace.countPackaging'), val: counts.packagingItems || 0 },
                  { label: t('workspace.countExpenses'), val: counts.expenses || 0 },
                  { label: t('workspace.countSettlements'), val: counts.settlements || 0 },
                  { label: t('workspace.countReturns'), val: counts.returnHolds || 0 },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                  >
                    <p className="text-[11px] font-medium text-slate-500 truncate">{stat.label}</p>
                    <p className="text-base font-bold text-slate-900">
                      {loadingWorkspace ? '—' : stat.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={downloadingBackup || !canEditWorkspace}
                  className="sd-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {downloadingBackup ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  {downloadingBackup
                    ? t('workspace.downloadingBackup')
                    : t('workspace.downloadBackupBtn')}
                </button>

                {!canEditWorkspace && (
                  <span className="text-xs font-medium text-amber-700">
                    {t('workspace.downloadBackupBlockedReadOnly')}
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{t('workspace.restoreTitle')}</h4>
                  <p className="text-xs text-slate-500">{t('workspace.restoreSub')}</p>
                </div>

                {(authUser?.isDemo || !isOwnerSession) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    {authUser?.isDemo
                      ? t('workspace.demoDisabledNote')
                      : t('workspace.partnerViewingNoticeSub')}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onChange={handleSelectBackupFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onClick={() => backupFileInputRef.current?.click()}
                    className="sd-btn-press inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-500" />
                    {t('workspace.chooseBackupFile')}
                  </button>
                  {backupPreview && (
                    <span className="text-xs font-semibold text-slate-700 truncate max-w-xs">
                      {backupPreview.fileName}
                    </span>
                  )}
                </div>

                {backupPreview && (
                  <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-3">
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold text-slate-900">
                        {t('workspace.previewFromShop', {
                          brand: backupPreview.sourceBrand,
                          business: backupPreview.sourceBusiness,
                        })}
                      </p>
                      {backupPreview.exportedAt && (
                        <p className="text-slate-500">
                          {t('workspace.previewDate', {
                            date: new Date(backupPreview.exportedAt).toLocaleString(),
                          })}
                        </p>
                      )}
                      <p className="font-medium text-emerald-700 tabular-nums pt-0.5">
                        {t('workspace.previewSummary', backupPreview.counts)}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                      <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="restoreMode"
                          checked={restoreMode === 'merge'}
                          onChange={() => setRestoreMode('merge')}
                          className="accent-emerald-600"
                        />
                        <span>{t('workspace.modeMergeLabel')}</span>
                      </label>
                      <label className="flex items-center gap-2 font-medium text-rose-700 cursor-pointer">
                        <input
                          type="radio"
                          name="restoreMode"
                          checked={restoreMode === 'replace'}
                          onChange={() => setRestoreMode('replace')}
                          className="accent-rose-600"
                        />
                        <span>{t('workspace.modeReplaceLabel')}</span>
                      </label>
                      <label className="flex items-center gap-2 font-medium text-slate-600 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={applyProfileSettings}
                          onChange={(e) => setApplyProfileSettings(e.target.checked)}
                          className="rounded accent-emerald-600"
                        />
                        <span>{t('workspace.applyProfileLabel')}</span>
                      </label>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={importingBackup}
                        onClick={handleRestoreBackup}
                        className="sd-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {importingBackup ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {importingBackup
                          ? t('workspace.importingBtn')
                          : t('workspace.importBtn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                    <Users className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900">
                      {t('workspace.partnerTitle')}
                    </h3>
                    <p className="text-xs text-slate-500">{t('workspace.partnerSub')}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t('workspace.connectedPartnersTitle', {
                    count: workspaceSummary.partners.length,
                  })}
                </span>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('workspace.sharedWithMeTitle', { email: authUser?.email || '' })}
                </h4>
                {sharedList.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3.5 py-3 text-xs text-slate-500">
                    {t('workspace.sharedWithMeEmpty')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sharedList.map((sw) => {
                      const isCurrent = activeWorkspaceId === sw.ownerId;
                      return (
                        <div
                          key={sw.ownerId}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                            isCurrent
                              ? 'border-emerald-300 bg-emerald-50/60'
                              : 'border-slate-200 bg-slate-50/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {sw.brandName} ({sw.businessName})
                              </p>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  sw.permission === 'edit'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {sw.permission === 'edit' ? (
                                  t('workspace.canEditShort')
                                ) : (
                                  <>
                                    <Eye className="h-3 w-3" />
                                    {t('workspace.readOnlyShort')}
                                  </>
                                )}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 truncate">
                              {sw.ownerName} · {sw.ownerEmail}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isCurrent ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {t('workspace.currentlyOpenBadge')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenSharedShop(sw.ownerId)}
                                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {t('workspace.openShopBtn')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleLeaveSharedShop(sw)}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              {t('workspace.leaveShopBtn')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleConnectPartner}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-emerald-600" />
                  <h4 className="text-sm font-bold text-slate-900">
                    {t('workspace.addPartnerTitle')}
                  </h4>
                </div>

                {(authUser?.isDemo || !isOwnerSession) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    {authUser?.isDemo
                      ? t('workspace.demoDisabledNote')
                      : t('workspace.partnerViewingNoticeSub')}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="partner-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {t('workspace.partnerEmailLabel')}
                    </label>
                    <input
                      id="partner-email"
                      type="email"
                      disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                      value={partnerForm.email}
                      onChange={(e) =>
                        setPartnerForm((p) => ({ ...p, email: e.target.value }))
                      }
                      placeholder={t('workspace.partnerEmailPlaceholder')}
                      className={`${inputCls} disabled:bg-slate-100`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="partner-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {t('workspace.partnerNameLabel')}
                    </label>
                    <input
                      id="partner-name"
                      type="text"
                      disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                      value={partnerForm.name}
                      onChange={(e) =>
                        setPartnerForm((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder={t('workspace.partnerNamePlaceholder')}
                      className={`${inputCls} disabled:bg-slate-100`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="partner-perm"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {t('workspace.initialAccessLabel')}
                    </label>
                    <div className="mt-1">
                      <MuiSelectField
                        id="partner-perm"
                        disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                        value={partnerForm.permission}
                        onChange={(e) =>
                          setPartnerForm((p) => ({ ...p, permission: e.target.value }))
                        }
                        ariaLabel={t('workspace.initialAccessLabel')}
                      >
                        <MuiMenuItem value="read">{t('workspace.permReadOption')}</MuiMenuItem>
                        <MuiMenuItem value="edit">{t('workspace.permEditOption')}</MuiMenuItem>
                      </MuiSelectField>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingPartner || Boolean(authUser?.isDemo) || !isOwnerSession}
                    className="sd-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {addingPartner ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    {addingPartner
                      ? t('workspace.connectingPartner')
                      : t('workspace.connectPartnerBtn')}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('workspace.connectedPartnersTitle', {
                    count: workspaceSummary.partners.length,
                  })}
                </h4>

                {workspaceSummary.partners.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3.5 py-3 text-xs text-slate-500">
                    {t('workspace.noPartnersYet')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {workspaceSummary.partners.map((p) => {
                      const isToggling = togglingPartnerId === p.id;
                      const isRemoving = removingPartnerId === p.id;
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {p.partnerName || p.partnerEmail}
                              </p>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                                  p.partnerRegistered
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {p.partnerRegistered
                                  ? t('workspace.statusRegistered')
                                  : t('workspace.statusWaitingSignup')}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 truncate">{p.partnerEmail}</p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                              <button
                                type="button"
                                disabled={isToggling || !isOwnerSession || Boolean(authUser?.isDemo)}
                                onClick={() => handleTogglePartnerPermission(p, 'read')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                  p.permission === 'read'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <Eye className="h-3 w-3" />
                                {t('workspace.readOnlyShort')}
                              </button>
                              <button
                                type="button"
                                disabled={isToggling || !isOwnerSession || Boolean(authUser?.isDemo)}
                                onClick={() => handleTogglePartnerPermission(p, 'edit')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                  p.permission === 'edit'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {t('workspace.editShort')}
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={isRemoving || !isOwnerSession || Boolean(authUser?.isDemo)}
                              onClick={() => handleRemovePartner(p)}
                              aria-label={t('common.delete')}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                            >
                              {isRemoving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.securityTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('settings.securitySub')}
                  </p>
                </div>
              </div>

              {authUser?.isDemo ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {t('settings.demoSandboxLocked')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {t('settings.bcryptProtected')}
                </span>
              )}
            </div>

            {(authUser?.isDemo || !isOwnerSession) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                {authUser?.isDemo
                  ? t('settings.demoPwNotice')
                  : t('workspace.partnerViewingNoticeSub')}
              </div>
            )}

            {pwError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {pwError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pw-current" className="block text-xs font-semibold text-slate-700">
                  {t('settings.currentPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-current"
                    type={showPw.current ? 'text' : 'password'}
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    value={pwForm.currentPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                    placeholder={t('settings.currentPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.current ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.current ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pw-new" className="block text-xs font-semibold text-slate-700">
                  {t('settings.newPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-new"
                    type={showPw.next ? 'text' : 'password'}
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    value={pwForm.newPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, newPassword: e.target.value }))
                    }
                    placeholder={t('settings.min8Placeholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.next ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.next ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pw-confirm" className="block text-xs font-semibold text-slate-700">
                  {t('settings.confirmPassword')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pw-confirm"
                    type={showPw.confirm ? 'text' : 'password'}
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    value={pwForm.confirmPassword}
                    onChange={(e) =>
                      setPwForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                    }
                    placeholder={t('settings.repeatPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showPw.confirm ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPw.confirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-5">
              <span className="text-xs text-slate-500">
                {t('settings.securityHelper')}
              </span>
              <button
                type="submit"
                disabled={pwSaving || Boolean(authUser?.isDemo) || !isOwnerSession}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {pwSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                {pwSaving ? t('settings.updating') : t('settings.updatePasswordBtn')}
              </button>
            </div>
          </form>

          <form
            onSubmit={handlePinSubmit}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.recoveryPinTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('settings.recoveryPinSub')}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  ownAccount?.hasRecoveryPin
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {ownAccount?.hasRecoveryPin
                  ? t('settings.pinConfiguredBadge')
                  : t('settings.pinNotSetBadge')}
              </span>
            </div>

            {pinError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {pinError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pin-current-pw" className="block text-xs font-semibold text-slate-700">
                  {t('settings.currentPassword')}
                </label>
                <input
                  id="pin-current-pw"
                  type="password"
                  disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                  value={pinForm.currentPassword}
                  onChange={(e) =>
                    setPinForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                  }
                  placeholder={t('settings.currentPwPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="pin-value" className="block text-xs font-semibold text-slate-700">
                  {t('settings.recoveryPinLabel')}
                </label>
                <input
                  id="pin-value"
                  type="text"
                  maxLength={8}
                  disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                  value={pinForm.recoveryPin}
                  onChange={(e) =>
                    setPinForm((prev) => ({ ...prev, recoveryPin: e.target.value }))
                  }
                  placeholder={t('auth.recoveryPinPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">{t('settings.recoveryPinHelper')}</span>
              <button
                type="submit"
                disabled={pinSaving || Boolean(authUser?.isDemo) || !isOwnerSession}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {pinSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {pinSaving ? t('common.saving') : t('settings.savePinBtn')}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleResetWorkspace}
            className="rounded-2xl border border-rose-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rose-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {t('settings.resetTitle')}
                  </h3>
                  <p className="text-xs text-slate-500">{t('settings.resetSub')}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                {t('settings.resetBadge')}
              </span>
            </div>

            <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 px-4 py-3 text-xs font-medium text-rose-800">
              {t('settings.resetWarning', { name: resetTargetName })}
            </div>

            {(authUser?.isDemo || !isOwnerSession) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                {authUser?.isDemo
                  ? t('settings.errDemoReset')
                  : t('workspace.partnerViewingNoticeSub')}
              </div>
            )}

            {resetError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {resetError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reset-pw" className="block text-xs font-semibold text-slate-700">
                  {t('settings.resetPasswordLabel')}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-pw"
                    type={showResetPw ? 'text' : 'password'}
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    value={resetForm.password}
                    onChange={(e) =>
                      setResetForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    placeholder={t('settings.currentPwPlaceholder')}
                    className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                    onClick={() => setShowResetPw((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                    aria-label={showResetPw ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showResetPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm" className="block text-xs font-semibold text-slate-700">
                  {t('settings.resetConfirmLabel')}
                </label>
                <input
                  id="reset-confirm"
                  type="text"
                  disabled={Boolean(authUser?.isDemo) || !isOwnerSession}
                  value={resetForm.confirmation}
                  onChange={(e) =>
                    setResetForm((prev) => ({ ...prev, confirmation: e.target.value }))
                  }
                  placeholder={t('settings.resetConfirmPlaceholder')}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-rose-100 pt-4">
              <button
                type="submit"
                disabled={resetting || Boolean(authUser?.isDemo) || !isOwnerSession}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50 transition-colors"
              >
                {resetting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {resetting ? t('settings.resetting') : t('settings.resetBtn')}
              </button>
            </div>
          </form>
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <h3 className="text-sm font-bold text-slate-900">
              {t('settings.identityPreviewTitle')}
            </h3>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-lg font-bold text-white shadow-sm">
                {brandInitial}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 truncate">{displayBrand}</p>
                <p className="text-xs text-slate-500 truncate">
                  {t('settings.legalLine', { business: displayBusiness })}
                  {normalizedGst ? ` • ${t('settings.gstLine', { gst: normalizedGst })}` : ''}
                </p>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {t('settings.connectedChannels')}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PlatformBadge platform="Meesho" />
                <PlatformBadge platform="Flipkart" />
                <PlatformBadge platform="Amazon" />
              </div>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {t('settings.statusActiveSeller')}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
                <Calculator className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('settings.liveSimTitle', { cost: sampleBaseCost })}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('settings.liveSimSub', { cost: sampleBaseCost })}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t('settings.baseWholesale')}</span>
                <span className="font-semibold text-slate-900">₹{sampleBaseCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t('settings.packBuffer')}</span>
                <span className="font-semibold text-slate-900">₹{pCost.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  {t('settings.returnBufferPct', { pct: retBufRate })}
                </span>
                <span className="font-semibold text-slate-900">
                  ₹{returnBufferReserve.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  {t('settings.gstOutputPct', { pct: gstRate })}
                </span>
                <span className="font-semibold text-slate-900">₹{gstOutput.toFixed(2)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2 tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {t('settings.recommendedPrice')}
                </span>
                <span className="text-lg font-extrabold text-slate-900">₹{recommendedPrice}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  {t('settings.netProfitOrder')}
                </span>
                <span className="text-sm font-bold text-emerald-700">
                  +₹{netProfitPerOrder.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
