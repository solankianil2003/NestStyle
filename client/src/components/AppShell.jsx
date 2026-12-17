import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Boxes,
  Calculator,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import api from '../lib/api';
import brand from '../config/brand';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from './ui/LanguageSwitcher';

const NAV_ITEM_DEFS = [
  { to: '/dashboard', labelKey: 'nav.dashboard', shortLabelKey: 'nav.shortDashboard', icon: LayoutDashboard },
  { to: '/inventory', labelKey: 'nav.inventory', shortLabelKey: 'nav.shortInventory', icon: Boxes },
  { to: '/return-qc', labelKey: 'nav.returnQc', shortLabelKey: 'nav.shortReturnQc', icon: RotateCcw },
  { to: '/orders', labelKey: 'nav.orders', shortLabelKey: 'nav.shortOrders', icon: ShoppingCart },
  { to: '/expenses', labelKey: 'nav.expenses', shortLabelKey: 'nav.shortExpenses', icon: Wallet },
  { to: '/settings', labelKey: 'nav.settings', shortLabelKey: 'nav.settings', icon: Settings },
];

const QUICK_TOOL_DEFS = [
  {
    id: 'calculator',
    labelKey: 'nav.priceCalculator',
    hash: '#calculator',
    icon: Calculator,
  },
  {
    id: 'exports',
    labelKey: 'nav.csvReports',
    hash: '#exports',
    icon: FileSpreadsheet,
  },
  {
    id: 'guide',
    labelKey: 'nav.guide',
    to: '/guide',
    icon: BookOpen,
  },
];

function getInitials(name = 'NS') {
  const parts = String(name || 'N')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return (parts[0] || 'N').slice(0, 2).toUpperCase();
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const { t, tEnum } = useLanguage();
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
  const ownerInitials = getInitials(user?.name);
  const gstTrimmed = (user?.gstNumber || '').trim();

  const currentNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav
    ? currentNav.label
    : location.pathname.startsWith('/guide')
      ? t('nav.guide')
      : t('nav.dashboard');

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
      // Non-fatal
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
      // ignore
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
    return () => document.removeEventListener('mousedown', handleOutsideClick);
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
      if (!q || tool.label.toLowerCase().includes(q) || 'guide help calculator csv excel'.includes(q)) {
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
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500/20 border border-amber-500/35 px-1.5 text-[10.5px] font-bold text-amber-300 tabular-nums">
          {shellData.returnQcHoldQty}
        </span>
      );
    }
    if (itemTo === '/orders' && shellData.inTransitCount > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white/10 px-1.5 text-[10.5px] font-semibold text-slate-200 tabular-nums">
          {shellData.inTransitCount}
        </span>
      );
    }
    if (itemTo === '/inventory' && lowStockCount > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500/20 border border-rose-500/35 px-1.5 text-[10.5px] font-bold text-rose-300 tabular-nums">
          {lowStockCount}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* 1. DESKTOP DARK SIDEBAR */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B131E] text-slate-200 border-r border-slate-800/80 z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        {/* Top Brand Card */}
        <div
          className={`flex items-center border-b border-white/[0.07] py-4 ${
            sidebarCollapsed ? 'justify-center px-2.5' : 'justify-between gap-2.5 px-4'
          }`}
        >
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/25 font-extrabold text-sm">
                  {brandName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white tracking-tight">
                    {brand.appName}
                  </p>
                  <p className="truncate text-[11px] font-medium text-slate-400">
                    {brandName} • {businessName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title={t('nav.collapseSidebar')}
                aria-label={t('nav.collapseSidebar')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors"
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
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/25 hover:brightness-110 transition-all"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary Sidebar">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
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
                    `relative group flex items-center rounded-xl py-2.5 text-[13px] font-medium transition-all border ${
                      sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                    } ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                        : 'border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive
                            ? 'text-emerald-400'
                            : 'text-slate-500 group-hover:text-slate-300'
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
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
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
                  className={`group flex w-full items-center rounded-xl py-2.5 text-[13px] font-medium transition-all border ${
                    sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                  } ${
                    isToolActive
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                      : 'border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isToolActive
                        ? 'text-emerald-400'
                        : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  {!sidebarCollapsed && (
                    <>
                      <span className="min-w-0 truncate">{tool.label}</span>
                      {tool.to && (
                        <span className="ml-auto shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                          ?
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Pinned Bottom Card */}
        <div className="border-t border-white/[0.07] p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-2">
              {gstTrimmed ? (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="truncate">
                    {t('nav.gstActive')} • <span className="font-mono">{gstTrimmed}</span>
                  </span>
                </div>
              ) : (
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  {t('nav.addGstinInSettings')} →
                </Link>
              )}
              <div className="flex flex-wrap gap-1">
                <span className="rounded-md border border-pink-500/30 bg-pink-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-pink-300">
                  Meesho
                </span>
                <span className="rounded-md border border-blue-500/30 bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                  Flipkart
                </span>
                <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  Amazon
                </span>
              </div>
            </div>
          ) : (
            <Link
              to="/settings"
              title={gstTrimmed ? `${t('nav.gstActive')}: ${gstTrimmed}` : t('nav.addGstinInSettings')}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] hover:border-emerald-500/40"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  gstTrimmed ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#0B131E] text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white font-extrabold">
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
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium border transition-colors ${
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                            : 'border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />
                          )}
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-emerald-400' : 'text-slate-500'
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
                      className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/[0.05] hover:text-white"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                      <span className="min-w-0 truncate">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="border-t border-white/[0.07] p-4 space-y-3">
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
      )}

      {/* Main Content Wrapper */}
      <div
        className={`flex flex-1 flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* 2. STICKY CRISP WHITE TOP HEADER */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200/80 bg-white/95 backdrop-blur-md px-3 sm:px-6 lg:px-8">
          {/* Left: Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex lg:hidden items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 shrink-0"
              aria-label={t('nav.openMenu')}
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <Link
                to="/dashboard"
                className="hidden sm:inline-flex items-center text-slate-400 hover:text-slate-600"
              >
                <Home className="h-3.5 w-3.5" />
              </Link>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="hidden sm:inline font-medium text-slate-500">
                {t('nav.workspace')}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="truncate font-semibold text-slate-900 tracking-tight">{pageTitle}</h1>
            </nav>
          </div>

          {/* Center: Command Search Trigger */}
          <div className="hidden md:flex flex-1 max-w-md justify-center">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs sm:text-sm text-slate-500 hover:border-emerald-400 hover:bg-white transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{t('nav.searchPlaceholder')}</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 shadow-2xs">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Utility Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label={t('nav.quickSearch')}
              className="inline-flex md:hidden items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Search className="h-4 w-4" />
            </button>

            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {t('nav.dbSynced')}
            </span>

            <LanguageSwitcher variant="header" align="right" />

            <Link
              to="/guide"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
              <span className="whitespace-nowrap">{t('nav.guide')}</span>
            </Link>

            {/* Bell Popover */}
            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                onClick={() => setAlertsOpen((prev) => !prev)}
                aria-label={t('nav.notificationsLabel')}
                aria-expanded={alertsOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {totalAlertBadges > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl z-40 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {t('nav.sellerAlerts')}
                    </p>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 tabular-nums">
                      {t('nav.activeCount', { count: totalAlertBadges })}
                    </span>
                  </div>

                  {totalAlertBadges === 0 ? (
                    <p className="py-2 text-xs text-slate-500">
                      {t('nav.allCaughtUp')}
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {shellData.returnQcHoldQty > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-amber-800">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {t('nav.pcsInReturnQc', { count: shellData.returnQcHoldQty })}
                              </span>
                            </span>
                            <Link to="/return-qc" className="text-amber-700 hover:underline shrink-0">
                              {t('nav.inspectArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-amber-700">
                            {t('nav.verifyReturnedBeforeStock')}
                          </p>
                        </div>
                      )}

                      {lowStockCount > 0 && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-rose-800">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {t('nav.lowStockAlertsCount', { count: lowStockCount })}
                              </span>
                            </span>
                            <Link to="/inventory" className="text-rose-700 hover:underline shrink-0">
                              {t('nav.restockArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-rose-700">
                            {t('nav.skuAndPackNeedRestock', {
                              skus: shellData.lowStockProducts.length,
                              packs: shellData.lowStockPackaging.length,
                            })}
                          </p>
                        </div>
                      )}

                      {shellData.unsettledDeliveredCount > 0 && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2 font-semibold text-emerald-800">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{t('nav.pendingPayoutsTitle')}</span>
                            </span>
                            <Link to="/expenses" className="text-emerald-700 hover:underline shrink-0">
                              {t('nav.matchArrow')}
                            </Link>
                          </div>
                          <p className="text-[11px] text-emerald-700 tabular-nums">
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
              )}
            </div>

            {/* User Profile Pill */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-left hover:bg-slate-50 transition-colors"
                aria-expanded={profileMenuOpen}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">
                  {ownerInitials}
                </span>
                <div className="hidden sm:block leading-tight">
                  <p className="text-xs font-semibold text-slate-900">{user?.name || 'Seller'}</p>
                  <p className="text-[10.5px] text-slate-500">{t('nav.storeOwner')}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl z-40">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    <p className="mt-1 text-[11px] font-medium text-emerald-700">
                      {businessName} • {brandName}
                    </p>
                  </div>
                  <Link
                    to="/settings"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    {t('nav.profileSettings')}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {t('nav.signOut')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <div className="mx-auto max-w-[1380px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* 3. MOBILE FIXED BOTTOM NAVIGATION BAR (< lg) */}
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

      {/* COMMAND PALETTE MODAL (Ctrl+K / Cmd+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-16 sm:pt-24 p-4 backdrop-blur-sm"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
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
        </div>
      )}
    </div>
  );
}
