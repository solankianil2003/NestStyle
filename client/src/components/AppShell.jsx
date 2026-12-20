import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  Clock,
  Database,
  Eye,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Store,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import api, { extractApiError } from '../lib/api';
import brand from '../config/brand';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useLanguage } from '../hooks/useLanguage';
import { useTheme } from '../hooks/useTheme';
import LanguageSwitcher from './ui/LanguageSwitcher';
import { MarketplaceLogo } from './ui/PlatformBadge';
import ModalPortal from './ui/ModalPortal';

const NAV_ITEM_DEFS = [
  {
    to: '/dashboard',
    labelKey: 'nav.dashboard',
    shortLabelKey: 'nav.shortDashboard',
    icon: LayoutDashboard,
    activeWrap: 'bg-emerald-500/15 text-white border-emerald-400/25',
    activeIcon: 'text-emerald-400',
    activeBar: 'bg-emerald-400',
    idleIconHover: 'group-hover:text-emerald-300',
  },
  {
    to: '/inventory',
    labelKey: 'nav.inventory',
    shortLabelKey: 'nav.shortInventory',
    icon: Boxes,
    activeWrap: 'bg-sky-500/15 text-white border-sky-400/25',
    activeIcon: 'text-sky-400',
    activeBar: 'bg-sky-400',
    idleIconHover: 'group-hover:text-sky-300',
  },
  {
    to: '/orders',
    labelKey: 'nav.orders',
    shortLabelKey: 'nav.shortOrders',
    icon: ShoppingCart,
    activeWrap: 'bg-violet-500/15 text-white border-violet-400/25',
    activeIcon: 'text-violet-400',
    activeBar: 'bg-violet-400',
    idleIconHover: 'group-hover:text-violet-300',
  },
  {
    to: '/return-qc',
    labelKey: 'nav.returnQc',
    shortLabelKey: 'nav.shortReturnQc',
    icon: RotateCcw,
    activeWrap: 'bg-amber-500/15 text-white border-amber-400/25',
    activeIcon: 'text-amber-400',
    activeBar: 'bg-amber-400',
    idleIconHover: 'group-hover:text-amber-300',
  },
  {
    to: '/expenses',
    labelKey: 'nav.expenses',
    shortLabelKey: 'nav.shortExpenses',
    icon: Wallet,
    activeWrap: 'bg-rose-500/15 text-white border-rose-400/25',
    activeIcon: 'text-rose-400',
    activeBar: 'bg-rose-400',
    idleIconHover: 'group-hover:text-rose-300',
  },
  {
    to: '/settings',
    labelKey: 'nav.settings',
    shortLabelKey: 'nav.settings',
    icon: Settings,
    activeWrap: 'bg-teal-500/15 text-white border-teal-400/25',
    activeIcon: 'text-teal-400',
    activeBar: 'bg-teal-400',
    idleIconHover: 'group-hover:text-teal-300',
  },
];

const QUICK_TOOL_DEFS = [
  {
    id: 'calculator',
    labelKey: 'nav.priceCalculator',
    hash: '#calculator',
    icon: Calculator,
    iconTint: 'text-indigo-400',
  },
  {
    id: 'exports',
    labelKey: 'nav.csvReports',
    hash: '#exports',
    icon: FileSpreadsheet,
    iconTint: 'text-emerald-400',
  },
  {
    id: 'guide',
    labelKey: 'nav.guide',
    to: '/guide',
    icon: BookOpen,
    iconTint: 'text-amber-400',
  },
  {
    id: 'downloadApp',
    labelKey: 'nav.downloadApp',
    to: '/download-app',
    icon: Smartphone,
    iconTint: 'text-cyan-400',
  },
];

function getInitials(name = 'S') {
  const parts = String(name || 'S')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return (parts[0] || 'S').slice(0, 2).toUpperCase();
}

export default function AppShell() {
  const {
    user,
    authUser,
    isReadOnly,
    isPartnerWorkspace,
    activeWorkspaceId,
    sharedWorkspaces,
    switchWorkspace,
    logout,
  } = useAuth();
  const { showSuccess, showError } = useToast();
  const { t, tEnum } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = useMemo(
    () =>
      NAV_ITEM_DEFS.map((item) => ({
        ...item,
        label: t(item.labelKey),
        shortLabel: t(item.shortLabelKey),
      })),
    [t]
  );

  const headerNavItems = useMemo(() => navItems.slice(0, 5), [navItems]);
  const mobileBottomItems = useMemo(() => navItems.slice(0, 5), [navItems]);

  const quickTools = useMemo(
    () =>
      QUICK_TOOL_DEFS.map((tool) => ({
        ...tool,
        label: t(tool.labelKey),
      })),
    [t]
  );

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(brand.sidebarStorageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [activeResultIdx, setActiveResultIdx] = useState(0);

  const [shellData, setShellData] = useState({
    skuCount: 0,
    inTransitCount: 0,
    returnQcHoldQty: 0,
    lowStockProducts: [],
    lowStockPackaging: [],
    unsettledDeliveredCount: 0,
    pendingReceivable: 0,
    products: [],
    orders: [],
    expenses: [],
  });

  const profileRef = useRef(null);
  const alertsRef = useRef(null);
  const commandInputRef = useRef(null);

  const businessName = user?.businessName || brand.defaultBusinessName;
  const brandName = user?.brandName || brand.defaultBrandName;
  const ownerInitials = getInitials(authUser?.name || user?.name);
  const gstTrimmed = (user?.gstNumber || '').trim();

  const currentNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav
    ? currentNav.label
    : location.pathname.startsWith('/download-app')
      ? t('nav.downloadApp')
      : location.pathname.startsWith('/guide')
        ? t('nav.guide')
        : t('nav.dashboard');
  const mobilePageTitle = currentNav
    ? currentNav.shortLabel
    : location.pathname.startsWith('/download-app')
      ? t('nav.shortDownloadApp')
      : location.pathname.startsWith('/guide')
        ? t('nav.guide')
        : t('nav.shortDashboard');

  const loadShellSummary = useCallback(async () => {
    if (!user) return;
    try {
      const { data: dash } = await api.get('/api/dashboard/overview?period=all');
      const products = dash?.calculatorDefaults?.products || [];
      const totalVariants = products.reduce(
        (sum, prod) => sum + (prod.variants?.length || 0),
        0
      );

      setShellData((prev) => ({
        ...prev,
        skuCount: totalVariants,
        inTransitCount: dash?.metrics?.inTransitCount ?? prev.inTransitCount,
        returnQcHoldQty: dash?.metrics?.returnQcHoldQty ?? dash?.alerts?.returnQcHoldQty ?? 0,
        lowStockProducts: dash?.alerts?.lowStockProducts || [],
        lowStockPackaging: dash?.alerts?.lowStockPackaging || [],
        unsettledDeliveredCount: dash?.alerts?.unsettledDeliveredCount || 0,
        pendingReceivable: dash?.alerts?.pendingReceivable || 0,
        products,
      }));
    } catch {
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadShellSummary();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadShellSummary, location.pathname]);

  useEffect(() => {
    if (alertsOpen) {
      loadShellSummary();
    }
  }, [alertsOpen, loadShellSummary]);

  useEffect(() => {
    if (!commandOpen) return;
    let active = true;
    Promise.allSettled([api.get('/api/orders'), api.get('/api/expenses')]).then(
      ([ordRes, expRes]) => {
        if (!active) return;
        const ord = ordRes.status === 'fulfilled' ? ordRes.value.data : null;
        const exp = expRes.status === 'fulfilled' ? expRes.value.data : null;
        setShellData((prev) => ({
          ...prev,
          inTransitCount: ord?.summary?.inTransitCount ?? prev.inTransitCount,
          orders: ord?.orders ?? prev.orders,
          expenses: exp?.expenses ?? prev.expenses,
        }));
      }
    );
    return () => {
      active = false;
    };
  }, [commandOpen]);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setProfileMenuOpen(false);
    setAlertsOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    try {
      localStorage.setItem(brand.sidebarStorageKey, String(sidebarCollapsed));
    } catch {
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target)) {
        setAlertsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setAlertsOpen(false);
        setProfileMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (commandOpen) {
      setCommandQuery('');
      setActiveResultIdx(0);
      setTimeout(() => commandInputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleWorkspaceSwitch = async (ownerId = '') => {
    try {
      setProfileMenuOpen(false);
      setMobileDrawerOpen(false);
      await switchWorkspace(ownerId);
      const target = sharedWorkspaces.find((s) => s.ownerId === ownerId);
      showSuccess(
        target
          ? t('workspace.switchedToPartner', { shop: target.brandName })
          : t('workspace.switchedToOwn')
      );
    } catch (err) {
      showError(extractApiError(err, t('common.genericError')));
    }
  };

  const handleQuickToolClick = useCallback(
    (hash) => {
      setMobileDrawerOpen(false);
      setCommandOpen(false);
      if (location.pathname === '/dashboard') {
        const targetId = hash.replace('#', '');
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      navigate(`/dashboard${hash}`);
    },
    [location.pathname, navigate]
  );

  const lowStockCount =
    shellData.lowStockProducts.length + shellData.lowStockPackaging.length;
  const totalAlertBadges =
    lowStockCount +
    (shellData.unsettledDeliveredCount > 0 ? 1 : 0) +
    (shellData.returnQcHoldQty > 0 ? 1 : 0);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const list = [];

    for (const item of navItems) {
      if (!q || item.label.toLowerCase().includes(q) || item.to.toLowerCase().includes(q)) {
        list.push({
          id: `nav-${item.to}`,
          group: t('nav.groupWorkspace'),
          title: item.label,
          subtitle: t('nav.goTo', { path: item.to }),
          icon: item.icon,
          action: () => navigate(item.to),
        });
      }
    }

    for (const tool of quickTools) {
      if (
        !q ||
        tool.label.toLowerCase().includes(q) ||
        'guide help calculator csv excel app apk android iphone mobile download'.includes(q)
      ) {
        list.push({
          id: `tool-${tool.id}`,
          group: t('nav.groupTools'),
          title: tool.label,
          subtitle: tool.to
            ? t('nav.goTo', { path: tool.to })
            : t('nav.jumpTo', { target: `/dashboard${tool.hash}` }),
          icon: tool.icon,
          action: () => (tool.to ? navigate(tool.to) : handleQuickToolClick(tool.hash)),
        });
      }
    }

    for (const prod of shellData.products) {
      for (const v of prod.variants || []) {
        const hay = `${v.sku} ${prod.title} ${v.color} ${v.size}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: `sku-${v._id}`,
            group: t('nav.groupInventory'),
            title: `${prod.title} (${v.color} • ${v.size})`,
            subtitle: t('nav.stockAndCostSub', { stock: v.stock, cost: v.costPrice }),
            icon: Boxes,
            action: () => navigate('/inventory'),
          });
        }
      }
    }

    for (const ord of shellData.orders.slice(0, 25)) {
      const firstTitle = ord.items?.[0]?.productTitle || '';
      const hay = `${ord.orderNumber} ${ord.platform} ${firstTitle}`.toLowerCase();
      if (q && hay.includes(q)) {
        list.push({
          id: `ord-${ord._id}`,
          group: t('nav.groupOrders'),
          title: `#${ord.orderNumber} (${tEnum('platform', ord.platform)})`,
          subtitle: `${tEnum('orderStatus', ord.status)}${firstTitle ? ` • ${firstTitle}` : ''}`,
          icon: ShoppingCart,
          action: () => navigate('/orders'),
        });
      }
    }

    for (const exp of shellData.expenses.slice(0, 25)) {
      const hay = `${exp.title} ${exp.vendorName || ''} ${exp.invoiceNumber || ''} ${exp.category}`.toLowerCase();
      if (q && hay.includes(q)) {
        list.push({
          id: `exp-${exp._id}`,
          group: t('nav.groupExpenses'),
          title: exp.title,
          subtitle: `${tEnum('expenseCategory', exp.category)} • ₹${exp.amount}`,
          icon: Receipt,
          action: () => navigate('/expenses'),
        });
      }
    }

    return list.slice(0, 12);
  }, [commandQuery, shellData, navItems, quickTools, navigate, handleQuickToolClick, t, tEnum]);

  const handleCommandKeyDown = (e) => {
    if (commandResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResultIdx((prev) => (prev + 1) % commandResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResultIdx((prev) => (prev - 1 + commandResults.length) % commandResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = commandResults[activeResultIdx] || commandResults[0];
      if (target) {
        target.action();
        setCommandOpen(false);
      }
    }
  };

  const renderSidebarBadge = (itemTo) => {
    if (itemTo === '/return-qc' && shellData.returnQcHoldQty > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-amber-500/20 border border-amber-400/30 px-1.5 text-[10.5px] font-semibold text-amber-200 tabular-nums">
          {shellData.returnQcHoldQty}
        </span>
      );
    }
    if (itemTo === '/orders' && shellData.inTransitCount > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-violet-500/20 border border-violet-400/30 px-1.5 text-[10.5px] font-semibold text-violet-200 tabular-nums">
          {shellData.inTransitCount}
        </span>
      );
    }
    if (itemTo === '/inventory' && lowStockCount > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-sky-500/20 border border-sky-400/30 px-1.5 text-[10.5px] font-semibold text-sky-200 tabular-nums">
          {lowStockCount}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="flex min-h-screen bg-[#F4F7FB] text-slate-900">
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0A1120] via-[#0F172A] to-[#0B1222] text-slate-200 border-r border-slate-800/90 z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        <div
          className={`flex items-center border-b border-white/[0.08] py-4 ${
            sidebarCollapsed ? 'justify-center px-2.5' : 'justify-between gap-2.5 px-4'
          }`}
        >
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 text-white shadow-lg shadow-emerald-500/20 ring-1 ring-white/20 font-extrabold text-sm tracking-tight">
                  {brandName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-white tracking-tight">
                    {brand.appName}
                  </p>
                  <p className="truncate text-[11px] font-medium text-slate-400">
                    {brandName} · {businessName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title={t('nav.collapseSidebar')}
                aria-label={t('nav.collapseSidebar')}
                className="sd-btn-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-400 hover:bg-white/[0.1] hover:text-white transition-colors"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title={t('nav.expandSidebar')}
              aria-label={t('nav.expandSidebar')}
              className="sd-btn-press flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 text-white shadow-lg shadow-emerald-500/20 ring-1 ring-white/20 hover:brightness-110 transition-all"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary Sidebar">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-widest text-slate-500">
                {t('nav.workspace')}
              </p>
            )}
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `relative group flex items-center rounded-xl py-2.5 text-[13px] font-medium transition-all duration-150 border ${
                      sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } ${
                      isActive
                        ? item.activeWrap
                        : 'border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className={`absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full ${item.activeBar}`} />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                          isActive
                            ? item.activeIcon
                            : `text-slate-400 ${item.idleIconHover}`
                        }`}
                      />
                      {!sidebarCollapsed && (
                        <>
                          <span className="min-w-0 truncate">{item.label}</span>
                          {renderSidebarBadge(item.to)}
                        </>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-widest text-slate-500">
                {t('nav.tools')}
              </p>
            )}
            {quickTools.map((tool) => {
              const Icon = tool.icon;
              const isToolActive = tool.to
                ? location.pathname.startsWith(tool.to)
                : location.pathname === '/dashboard' && location.hash === tool.hash;
              return (
                <button
                  key={tool.id}
                  type="button"
                  title={sidebarCollapsed ? tool.label : undefined}
                  onClick={() => (tool.to ? navigate(tool.to) : handleQuickToolClick(tool.hash))}
                  className={`group flex w-full items-center rounded-xl py-2.5 text-[13px] font-medium transition-all duration-150 border ${
                    sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                  } ${
                    isToolActive
                      ? 'bg-white/10 text-white border-white/15'
                      : 'border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                      isToolActive ? tool.iconTint : `${tool.iconTint} opacity-75 group-hover:opacity-100`
                    }`}
                  />
                  {!sidebarCollapsed && (
                    <span className="min-w-0 truncate">{tool.label}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-white/[0.07] p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 space-y-1">
              {gstTrimmed ? (
                <p className="truncate text-[11px] text-emerald-400 font-medium">
                  {t('nav.gstActive')} · <span className="font-mono text-[10.5px]">{gstTrimmed}</span>
                </p>
              ) : (
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                >
                  {t('nav.addGstinInSettings')} →
                </Link>
              )}
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-[10.5px] font-medium text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <MarketplaceLogo platform="Meesho" size="xs" />
                  Meesho
                </span>
                <span className="inline-flex items-center gap-1">
                  <MarketplaceLogo platform="Flipkart" size="xs" />
                  Flipkart
                </span>
                <span className="inline-flex items-center gap-1">
                  <MarketplaceLogo platform="Amazon" size="xs" />
                  Amazon
                </span>
              </div>
            </div>
          ) : (
            <Link
              to="/settings"
              title={gstTrimmed ? `${t('nav.gstActive')}: ${gstTrimmed}` : t('nav.addGstinInSettings')}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[10px] font-bold text-slate-300 hover:border-emerald-500/40"
            >
              GST
            </Link>
          )}
        </div>
      </aside>

      {mobileDrawerOpen && (
        <ModalPortal raw>
          <div className="fixed inset-0 z-[1200] lg:hidden overscroll-contain">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#0F172A] text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 text-white font-extrabold shadow-md shadow-emerald-500/20">
                  {brandName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{brand.appName}</p>
                  <p className="truncate text-xs text-slate-400">
                    {brandName} • {businessName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
                aria-label={t('nav.closeMenu')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {t('nav.workspace')}
                </p>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileDrawerOpen(false)}
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium border transition-colors ${
                          isActive
                            ? item.activeWrap
                            : 'border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className={`absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full ${item.activeBar}`} />
                          )}
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? item.activeIcon : 'text-slate-400'
                            }`}
                          />
                          <span className="min-w-0 truncate">{item.label}</span>
                          {renderSidebarBadge(item.to)}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>

              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {t('nav.tools')}
                </p>
                {quickTools.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        if (tool.to) navigate(tool.to);
                        else handleQuickToolClick(tool.hash);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/[0.06] hover:text-white"
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${tool.iconTint}`} />
                      <span className="min-w-0 truncate">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="border-t border-white/[0.07] p-4 space-y-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.1]"
              >
                {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-sky-300" />}
                {isDark ? t('nav.lightMode') : t('nav.darkMode')}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" />
                {t('nav.signOut')}
              </button>
            </div>
          </aside>
          </div>
        </ModalPortal>
      )}

      <div
        className={`flex flex-1 flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-40 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200/90 bg-white/95 backdrop-blur-md px-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-1 items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="sd-btn-press inline-flex lg:hidden h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 shrink-0"
              aria-label={t('nav.openMenu')}
            >
              <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            <h1 className="lg:hidden min-w-0 truncate text-[15px] sm:text-base font-bold text-slate-900 tracking-tight">
              <span className="sm:hidden">{mobilePageTitle}</span>
              <span className="hidden sm:inline">{pageTitle}</span>
            </h1>

            <nav aria-label="Header Navigation" className="hidden lg:flex items-center gap-1">
              {headerNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `sd-btn-press relative inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive ? item.activeIcon : 'text-slate-400'
                          }`}
                        />
                        <span>{item.shortLabel}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAlertsOpen(false);
                setProfileMenuOpen(false);
                setCommandOpen(true);
              }}
              aria-label={t('nav.quickSearch')}
              className="sd-btn-press inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 sm:px-3 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-white transition-colors shrink-0"
            >
              <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
              <span className="hidden xl:inline whitespace-nowrap">{t('common.search')}</span>
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                ⌘K
              </kbd>
            </button>

            <LanguageSwitcher variant="header" align="right" />

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? t('nav.lightMode') : t('nav.darkMode')}
              aria-label={isDark ? t('nav.lightMode') : t('nav.darkMode')}
              className="sd-btn-press flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setAlertsOpen((prev) => !prev);
                }}
                aria-label={t('nav.notificationsLabel')}
                aria-expanded={alertsOpen}
                className={`sd-btn-press relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border transition-colors ${
                  alertsOpen
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bell className="h-4 w-4" />
                {totalAlertBadges > 0 && (
                  <span className="absolute right-1.5 top-1.5 sm:right-2 sm:top-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
                )}
              </button>

              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 top-14 z-30 bg-slate-900/15 backdrop-blur-[1px] sm:hidden"
                    onClick={() => setAlertsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="sd-dropdown-enter fixed inset-x-3 top-[4rem] w-auto max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {t('nav.sellerAlerts')}
                    </p>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                      {t('nav.activeCount', { count: totalAlertBadges })}
                    </span>
                  </div>

                  {totalAlertBadges === 0 ? (
                    <p className="py-2 text-xs text-slate-500">
                      {t('nav.allCaughtUp')}
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {shellData.returnQcHoldQty > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <RotateCcw className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                              <span className="truncate">
                                {t('nav.pcsInReturnQc', { count: shellData.returnQcHoldQty })}
                              </span>
                            </span>
                            <Link
                              to="/return-qc"
                              onClick={() => setAlertsOpen(false)}
                              className="text-emerald-700 font-semibold hover:underline shrink-0"
                            >
                              {t('nav.inspectArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {t('nav.verifyReturnedBeforeStock')}
                          </p>
                        </div>
                      )}

                      {lowStockCount > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                              <span className="truncate">
                                {t('nav.lowStockAlertsCount', { count: lowStockCount })}
                              </span>
                            </span>
                            <Link
                              to="/inventory"
                              onClick={() => setAlertsOpen(false)}
                              className="text-emerald-700 font-semibold hover:underline shrink-0"
                            >
                              {t('nav.restockArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {t('nav.skuAndPackNeedRestock', {
                              skus: shellData.lowStockProducts.length,
                              packs: shellData.lowStockPackaging.length,
                            })}
                          </p>
                        </div>
                      )}

                      {shellData.unsettledDeliveredCount > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <Clock className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                              <span className="truncate">{t('nav.pendingPayoutsTitle')}</span>
                            </span>
                            <Link
                              to="/expenses?tab=settlements"
                              onClick={() => setAlertsOpen(false)}
                              className="text-emerald-700 font-semibold hover:underline shrink-0"
                            >
                              {t('nav.matchArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {t('nav.ordersAwaitingPayout', {
                              count: shellData.unsettledDeliveredCount,
                              amount: Math.round(shellData.pendingReceivable).toLocaleString('en-IN'),
                            })}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                </>
              )}
            </div>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen(false);
                  setProfileMenuOpen((prev) => !prev);
                }}
                className={`sd-btn-press flex h-8 w-8 sm:w-auto sm:h-9 items-center justify-center sm:gap-2 rounded-xl border sm:px-2.5 text-left transition-colors ${
                  profileMenuOpen
                    ? 'border-emerald-300 bg-emerald-50/60'
                    : 'border-slate-200/90 bg-white hover:bg-slate-50'
                }`}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-[10.5px] font-bold text-white shadow-xs">
                  {ownerInitials}
                </span>
                <div className="hidden sm:block max-w-[136px] leading-tight">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {authUser?.name || user?.name || 'Seller'}
                  </p>
                  <p
                    className={`truncate text-[10px] font-medium ${
                      isPartnerWorkspace
                        ? isReadOnly
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {isPartnerWorkspace
                      ? `${brandName} · ${isReadOnly ? t('workspace.readOnlyShort') : t('workspace.editShort')}`
                      : brandName}
                  </p>
                </div>
                <ChevronDown
                  className={`hidden sm:block h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
                    profileMenuOpen ? 'rotate-180 text-emerald-600' : ''
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 top-14 z-30 bg-slate-900/15 backdrop-blur-[1px] sm:hidden"
                    onClick={() => setProfileMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="sd-dropdown-enter fixed inset-x-3 top-[4rem] w-auto max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-2xl border border-slate-200 bg-white shadow-xl z-50"
                  >
                  <div className="border-b border-slate-100 bg-gradient-to-br from-emerald-50/75 via-teal-50/30 to-white px-4 py-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-sm font-extrabold text-white shadow-sm">
                        {ownerInitials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {authUser?.name || user?.name || 'Seller'}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {authUser?.email || user?.email}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] pt-2 border-t border-emerald-200/50">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                        <Store className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{businessName}</span>
                      </span>
                      {isPartnerWorkspace ? (
                        <span
                          className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                            isReadOnly ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {isReadOnly ? (
                            <>
                              <Lock className="h-3 w-3" />
                              {t('workspace.readOnlyShort')}
                            </>
                          ) : (
                            t('workspace.canEditShort')
                          )}
                        </span>
                      ) : gstTrimmed ? (
                        <span className="font-mono font-semibold text-emerald-700 shrink-0">
                          GST {gstTrimmed.slice(0, 6)}...
                        </span>
                      ) : (
                        <Link
                          to="/settings"
                          onClick={() => setProfileMenuOpen(false)}
                          className="font-semibold text-amber-700 hover:underline shrink-0"
                        >
                          + GSTIN
                        </Link>
                      )}
                    </div>
                  </div>

                  {(sharedWorkspaces.length > 0 || isPartnerWorkspace) && (
                    <div className="border-b border-slate-100 bg-slate-50/70 p-2 space-y-1">
                      <p className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {t('workspace.switchShopTitle')}
                      </p>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleWorkspaceSwitch('')}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                          !isPartnerWorkspace
                            ? 'bg-white font-bold text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                            : 'font-medium text-slate-700 hover:bg-white/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate">
                            {t('workspace.myOwnShop', {
                              brand: authUser?.brandName || brand.defaultBrandName,
                            })}
                          </p>
                          <p className="truncate text-[10.5px] font-normal text-slate-500">
                            {t('workspace.ownerFullControl')}
                          </p>
                        </div>
                        {!isPartnerWorkspace && (
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        )}
                      </button>

                      {sharedWorkspaces.map((sw) => {
                        const selected = activeWorkspaceId === sw.ownerId;
                        return (
                          <button
                            key={sw.ownerId}
                            type="button"
                            role="menuitem"
                            onClick={() => handleWorkspaceSwitch(sw.ownerId)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                              selected
                                ? 'bg-white font-bold text-slate-900 shadow-xs ring-1 ring-emerald-300'
                                : 'font-medium text-slate-700 hover:bg-white/80'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate">{sw.brandName}</p>
                              <p className="truncate text-[10.5px] font-normal text-slate-500">
                                {sw.ownerEmail} ·{' '}
                                <span
                                  className={
                                    sw.permission === 'edit'
                                      ? 'font-semibold text-emerald-700'
                                      : 'font-semibold text-amber-700'
                                  }
                                >
                                  {sw.permission === 'edit'
                                    ? t('workspace.canEditShort')
                                    : t('workspace.readOnlyShort')}
                                </span>
                              </p>
                            </div>
                            {selected && (
                              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="p-1.5 space-y-0.5">
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Settings className="h-4 w-4 text-teal-600 shrink-0" />
                      <span className="truncate">{t('nav.profileSettings')}</span>
                    </Link>

                    <Link
                      to="/settings#backup-partners"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Database className="h-4 w-4 text-sky-600 shrink-0" />
                      <span className="truncate">{t('workspace.menuBackupAndPartners')}</span>
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleQuickToolClick('#calculator');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Calculator className="h-4 w-4 text-indigo-600 shrink-0" />
                      <span className="truncate">{t('nav.priceCalculator')}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleQuickToolClick('#exports');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{t('nav.csvReports')}</span>
                    </button>

                    <Link
                      to="/guide"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <BookOpen className="h-4 w-4 text-amber-600 shrink-0" />
                      <span className="truncate">{t('nav.guide')}</span>
                    </Link>

                    <Link
                      to="/download-app"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Smartphone className="h-4 w-4 text-cyan-600 shrink-0" />
                      <span className="truncate">{t('nav.downloadApp')}</span>
                    </Link>
                  </div>

                  <div className="border-t border-slate-100 p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleLogout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>{t('nav.signOut')}</span>
                    </button>
                  </div>
                </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-10">
          {isPartnerWorkspace && (
            <div
              className={`mx-auto mb-5 max-w-[1380px] flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-xs ${
                isReadOnly
                  ? 'border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white text-amber-950'
                  : 'border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/60 to-white text-emerald-950'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isReadOnly ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {isReadOnly ? <Eye className="h-4 w-4" /> : <Users className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold truncate">
                    {isReadOnly
                      ? t('workspace.bannerReadOnlyTitle', { shop: `${brandName} (${businessName})` })
                      : t('workspace.bannerEditTitle', { shop: `${brandName} (${businessName})` })}
                  </p>
                  <p className="text-[11px] sm:text-xs opacity-80">
                    {isReadOnly
                      ? t('workspace.bannerReadOnlySub')
                      : t('workspace.bannerEditSub')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleWorkspaceSwitch('')}
                className="sd-btn-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 shrink-0"
              >
                {t('workspace.backToMyShop')}
              </button>
            </div>
          )}

          <div
            key={`${location.pathname}::${activeWorkspaceId || 'own'}`}
            className="sd-page-enter mx-auto max-w-[1380px]"
          >
            <Outlet />
          </div>
        </main>
      </div>

      <nav
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-lg lg:hidden pb-[env(safe-area-inset-bottom)]"
        aria-label={t('nav.mobileBottomNav')}
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative min-w-0 flex flex-col items-center justify-center gap-1 px-1 py-2.5 text-[10px] font-semibold leading-tight transition-colors ${
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-600" />
                  )}
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="max-w-full truncate">{item.shortLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {commandOpen && (
        <ModalPortal
          align="top"
          onBackdropClick={() => setCommandOpen(false)}
        >
          <div
            className="sd-modal-enter w-full max-w-xl max-h-[calc(100dvh-5rem)] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
              <Search className="h-4 w-4 text-emerald-600 shrink-0" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setActiveResultIdx(0);
                }}
                onKeyDown={handleCommandKeyDown}
                placeholder={t('nav.cmdPlaceholder')}
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {commandResults.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-slate-400">
                  {t('nav.cmdEmpty')}
                </p>
              ) : (
                commandResults.map((res, idx) => {
                  const Icon = res.icon;
                  const active = idx === activeResultIdx;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onMouseEnter={() => setActiveResultIdx(idx)}
                      onClick={() => {
                        res.action();
                        setCommandOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-emerald-50 text-emerald-950 border border-emerald-200'
                          : 'border border-transparent text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-emerald-600">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-semibold text-slate-900">
                            {res.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{res.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {res.group}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
