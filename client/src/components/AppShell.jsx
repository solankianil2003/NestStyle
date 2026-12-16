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
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Settings,
  X,
} from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/inventory', label: 'Inventory', shortLabel: 'Inventory', icon: Boxes },
  { to: '/orders', label: 'Orders & Packing', shortLabel: 'Orders', icon: PackageCheck },
  { to: '/expenses', label: 'Expenses & Settlements', shortLabel: 'Expenses', icon: IndianRupee },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const QUICK_TOOLS = [
  {
    id: 'calculator',
    label: 'Price Calculator',
    hash: '#calculator',
    icon: Calculator,
  },
  {
    id: 'exports',
    label: 'CSV Reports',
    hash: '#exports',
    icon: FileSpreadsheet,
  },
  {
    id: 'guide',
    label: 'Seller Guide',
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
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('nextstyle_sidebar_collapsed') === 'true';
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

  const businessName = user?.businessName || 'NextStyle';
  const brandName = user?.brandName || 'NestStyle';
  const ownerInitials = getInitials(user?.name);
  const gstTrimmed = (user?.gstNumber || '').trim();

  const currentNav = NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav
    ? currentNav.label
    : location.pathname.startsWith('/guide')
      ? 'Seller Guide'
      : 'Dashboard';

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
    }, 200);
    return () => clearTimeout(timer);
  }, [loadShellSummary]);

  // Refresh alerts when notification popover opens
  useEffect(() => {
    if (alertsOpen) {
      loadShellSummary();
    }
  }, [alertsOpen, loadShellSummary]);

  // Fetch orders & expenses on demand when opening Command Palette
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
      localStorage.setItem('nextstyle_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore storage errors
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

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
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

  const handleQuickToolClick = (hash) => {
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
  };

  const lowStockCount =
    shellData.lowStockProducts.length + shellData.lowStockPackaging.length;
  const totalAlertBadges =
    lowStockCount + (shellData.unsettledDeliveredCount > 0 ? 1 : 0);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const list = [];

    for (const item of NAV_ITEMS) {
      if (!q || item.label.toLowerCase().includes(q)) {
        list.push({
          id: `nav-${item.to}`,
          group: 'Workspace',
          title: item.label,
          subtitle: `Go to ${item.to}`,
          icon: item.icon,
          action: () => navigate(item.to),
        });
      }
    }

    for (const tool of QUICK_TOOLS) {
      if (!q || tool.label.toLowerCase().includes(q) || 'dashboard guide help'.includes(q)) {
        list.push({
          id: `tool-${tool.id}`,
          group: 'Quick Tools',
          title: tool.label,
          subtitle: tool.to ? `Go to ${tool.to}` : `Jump to /dashboard${tool.hash}`,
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
            group: 'Inventory SKUs',
            title: `${v.sku} — ${prod.title}`,
            subtitle: `${v.color} • ${v.size} • Stock: ${v.stock} pcs`,
            icon: Boxes,
            action: () => navigate('/inventory'),
          });
        }
      }
    }

    for (const ord of shellData.orders.slice(0, 25)) {
      const firstSku = ord.items?.[0]?.sku || '';
      const hay = `${ord.orderNumber} ${ord.platform} ${firstSku} ${ord.customerName || ''} ${ord.customerCity || ''}`.toLowerCase();
      if (q && hay.includes(q)) {
        list.push({
          id: `ord-${ord._id}`,
          group: 'Orders',
          title: `#${ord.orderNumber} (${ord.platform})`,
          subtitle: `${ord.status}${firstSku ? ` • ${firstSku}` : ''}`,
          icon: PackageCheck,
          action: () => navigate('/orders'),
        });
      }
    }

    for (const exp of shellData.expenses.slice(0, 25)) {
      const hay = `${exp.title} ${exp.vendorName || ''} ${exp.invoiceNumber || ''} ${exp.category}`.toLowerCase();
      if (q && hay.includes(q)) {
        list.push({
          id: `exp-${exp._id}`,
          group: 'Expenses & Bills',
          title: exp.title,
          subtitle: `${exp.category} • ₹${exp.amount}`,
          icon: Receipt,
          action: () => navigate('/expenses'),
        });
      }
    }

    return list.slice(0, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commandQuery, shellData, location.pathname]);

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
    if (itemTo === '/inventory') {
      if (lowStockCount > 0) {
        return (
          <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-amber-500/35 bg-amber-500/15 px-1.5 text-[10.5px] font-bold text-amber-300 tabular-nums">
            {lowStockCount}
          </span>
        );
      }
      if (shellData.skuCount > 0) {
        return (
          <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-white/[0.08] bg-[#161B2E] px-1.5 text-[10.5px] font-semibold text-slate-300 tabular-nums">
            {shellData.skuCount}
          </span>
        );
      }
    }
    if (itemTo === '/orders' && shellData.inTransitCount > 0) {
      return (
        <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-indigo-500/35 bg-indigo-500/20 px-1.5 text-[10.5px] font-bold text-indigo-300 tabular-nums">
          {shellData.inTransitCount}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="flex min-h-screen bg-[#090B10] text-slate-100">
      {/* 1. DESKTOP COLLAPSIBLE LEFT SIDEBAR */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-[#0C0E16] border-r border-white/[0.07] z-30 transition-all duration-200 ${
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
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.45)] font-bold text-sm">
                  {businessName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white tracking-tight">
                    {businessName}
                  </p>
                  <p className="truncate text-[11px] font-medium text-indigo-300/90">
                    Brand: {brandName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#141928] text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="group flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.4)] hover:brightness-110 transition-all"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary Sidebar">
          {/* Section 1: WORKSPACE */}
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Workspace
              </p>
            )}
            {NAV_ITEMS.map((item) => {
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
                        ? 'bg-indigo-500/15 text-white border-indigo-500/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                        : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.9)]" />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive
                            ? 'text-indigo-400 drop-shadow-[0_0_8px_rgba(99,102,241,0.65)]'
                            : 'text-slate-500 group-hover:text-slate-300'
                        }`}
                      />
                      {!sidebarCollapsed && (
                        <>
                          <span className="truncate">{item.label}</span>
                          {renderSidebarBadge(item.to)}
                        </>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          {/* Section 2: QUICK TOOLS */}
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Quick Tools
              </p>
            )}
            {QUICK_TOOLS.map((tool) => {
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
                      ? tool.to
                        ? 'bg-[#f43397]/15 text-white border-[#f43397]/35'
                        : 'bg-indigo-500/15 text-white border-indigo-500/30'
                      : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isToolActive
                        ? tool.to
                          ? 'text-[#f43397]'
                          : 'text-indigo-400'
                        : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  {!sidebarCollapsed && (
                    <>
                      <span className="truncate">{tool.label}</span>
                      {tool.to && (
                        <span className="ml-auto rounded-full border border-[#f43397]/30 bg-[#f43397]/15 px-1.5 py-0.5 text-[9.5px] font-bold text-[#ffd5e9]">
                          Help
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Pinned Bottom Card: Connected Channels & GST */}
        <div className="border-t border-white/[0.07] p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111522] p-3 space-y-2">
              <p className="text-[11px] font-semibold text-white">Connected Channels &amp; GST</p>
              {gstTrimmed ? (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
                  <span className="truncate">
                    GST Active • <span className="font-mono">{gstTrimmed}</span>
                  </span>
                </div>
              ) : (
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  Add GSTIN in Settings →
                </Link>
              )}
              <div className="flex flex-wrap gap-1 pt-0.5">
                <span className="rounded border border-fuchsia-500/30 bg-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300">
                  Meesho
                </span>
                <span className="rounded border border-blue-500/30 bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                  Flipkart
                </span>
                <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  Amazon
                </span>
              </div>
            </div>
          ) : (
            <Link
              to="/settings"
              title={gstTrimmed ? `GST Active: ${gstTrimmed}` : 'Add GSTIN in Settings'}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-white/[0.08] bg-[#111522] hover:border-indigo-500/40"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  gstTrimmed
                    ? 'bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.9)]'
                    : 'bg-amber-400'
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
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#0C0E16] border-r border-white/[0.08] text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_0_16px_rgba(99,102,241,0.4)] font-bold">
                  {businessName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{businessName}</p>
                  <p className="truncate text-xs text-indigo-300">Brand: {brandName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  Workspace
                </p>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium border transition-colors ${
                          isActive
                            ? 'bg-indigo-500/15 text-white border-indigo-500/30'
                            : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-indigo-500" />
                          )}
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-indigo-400' : 'text-slate-500'
                            }`}
                          />
                          <span>{item.label}</span>
                          {renderSidebarBadge(item.to)}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>

              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  Quick Tools
                </p>
                {QUICK_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        if (tool.to) {
                          navigate(tool.to);
                        } else {
                          handleQuickToolClick(tool.hash);
                        }
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/[0.04] hover:text-white"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="border-t border-white/[0.07] p-4 space-y-3">
              <div className="rounded-xl border border-white/[0.08] bg-[#111522] p-3 text-xs space-y-1.5">
                <p className="font-semibold text-white">Connected Channels &amp; GST</p>
                {gstTrimmed ? (
                  <p className="text-[11px] text-emerald-400 truncate">
                    GST Active • {gstTrimmed}
                  </p>
                ) : (
                  <Link
                    to="/settings"
                    className="block text-[11px] font-medium text-amber-300"
                  >
                    Add GSTIN in Settings →
                  </Link>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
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
        {/* 2. STICKY TOP HEADER BAR */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0B0D14]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile Menu Trigger + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex lg:hidden items-center justify-center rounded-xl border border-white/[0.08] bg-[#111522] p-2 text-slate-300 hover:bg-white/[0.08] hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-medium text-slate-400">Seller Hub</span>
              <span className="hidden sm:inline text-slate-600">/</span>
              <h1 className="truncate font-semibold text-white tracking-tight">{pageTitle}</h1>
            </nav>
          </div>

          {/* Center: Command Search Trigger */}
          <div className="hidden md:flex flex-1 max-w-md justify-center">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111522] px-3.5 py-2 text-xs sm:text-sm text-slate-400 hover:border-indigo-500/40 hover:text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate">Search orders, SKUs, bills...</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-white/[0.08] bg-[#161B2E] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Utility Cluster */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Mobile Compact Search Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Quick search"
              className="inline-flex md:hidden items-center justify-center rounded-xl border border-white/[0.08] bg-[#111522] p-2 text-slate-300 hover:border-indigo-500/40 hover:text-white"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Live DB Synced Pill */}
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
              DB Synced
            </span>

            {/* Quick Seller Guide Link */}
            <Link
              to="/guide"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#f43397]/30 bg-[#f43397]/15 px-3 py-1.5 text-xs font-semibold text-[#ffd5e9] hover:bg-[#f43397]/25 transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#f43397]" />
              Guide
            </Link>

            {/* Notification Bell Popover */}
            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                onClick={() => setAlertsOpen((prev) => !prev)}
                aria-label="Notifications and Alerts"
                aria-expanded={alertsOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#111522] text-slate-300 hover:border-indigo-500/40 hover:text-white transition-colors"
              >
                <Bell className="h-4 w-4" />
                {totalAlertBadges > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-[#111522]" />
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-white/[0.09] bg-[#131726] p-4 shadow-[0_18px_45px_rgba(0,0,0,0.65)] z-40 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Seller Alerts
                    </p>
                    <span className="rounded-full border border-white/[0.08] bg-[#161B2E] px-2 py-0.5 text-[10.5px] font-semibold text-slate-300 tabular-nums">
                      {totalAlertBadges} active
                    </span>
                  </div>

                  {totalAlertBadges === 0 ? (
                    <p className="py-2 text-xs text-slate-400">
                      All garment SKUs, packaging items, and marketplace payouts are caught up.
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {lowStockCount > 0 && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 space-y-1.5">
                          <div className="flex items-center justify-between font-semibold text-rose-300">
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {lowStockCount} Low Stock Alerts
                            </span>
                            <Link
                              to="/inventory"
                              className="text-rose-200 hover:underline"
                            >
                              Restock →
                            </Link>
                          </div>
                          <p className="text-[11px] text-slate-300">
                            {shellData.lowStockProducts.length} SKU(s) &amp;{' '}
                            {shellData.lowStockPackaging.length} packing item(s) at/below
                            threshold.
                          </p>
                        </div>
                      )}

                      {shellData.unsettledDeliveredCount > 0 && (
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 space-y-1.5">
                          <div className="flex items-center justify-between font-semibold text-amber-300">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5" />
                              Pending Receivable
                            </span>
                            <Link
                              to="/expenses"
                              className="text-amber-200 hover:underline"
                            >
                              Reconcile →
                            </Link>
                          </div>
                          <p className="text-[11px] text-slate-300 tabular-nums">
                            {shellData.unsettledDeliveredCount} delivered order(s) awaiting ₹
                            {Math.round(shellData.pendingReceivable).toLocaleString('en-IN')}.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Elevated User Profile Pill */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#111522] px-2.5 py-1.5 text-left hover:border-indigo-500/40 hover:bg-[#171C2E] transition-colors"
                aria-expanded={profileMenuOpen}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-[11px] font-bold text-white shadow-sm">
                  {ownerInitials}
                </span>
                <div className="hidden sm:block leading-tight">
                  <p className="text-xs font-semibold text-white">{user?.name || 'Seller'}</p>
                  <p className="text-[10.5px] text-slate-400">{businessName} • Owner</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/[0.09] bg-[#131726] py-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.65)] z-40">
                  <div className="border-b border-white/[0.07] px-4 py-2.5">
                    <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
                    <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                    <p className="mt-1 text-[11px] font-medium text-indigo-400">
                      {businessName} • {brandName}
                    </p>
                  </div>
                  <Link
                    to="/settings"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    Profile &amp; Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Page Content */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <div className="mx-auto max-w-[1380px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* 3. MOBILE FIXED BOTTOM NAVIGATION BAR (< lg) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-white/[0.08] bg-[#0B0D14]/95 backdrop-blur-lg lg:hidden pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile Bottom Navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${
                  isActive ? 'text-indigo-400' : 'text-slate-500 hover:text-slate-300'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-8 rounded-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.9)]" />
                  )}
                  <Icon className="h-5 w-5" />
                  <span className="truncate">{item.shortLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* COMMAND PALETTE MODAL (Ctrl+K / Cmd+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-16 sm:pt-24 p-4 backdrop-blur-sm"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111522] shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
              <Search className="h-4 w-4 text-indigo-400 shrink-0" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setActiveResultIdx(0);
                }}
                onKeyDown={handleCommandKeyDown}
                placeholder="Search pages, SKUs, order IDs, or expense bills..."
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="rounded-lg border border-white/[0.08] bg-[#161B2E] px-2 py-0.5 text-[11px] font-semibold text-slate-400 hover:text-white"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {commandResults.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-slate-500">
                  No matching pages, SKUs, orders, or expenses found.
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
                          ? 'bg-indigo-500/15 text-white border border-indigo-500/30'
                          : 'border border-transparent text-slate-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0D101B] text-indigo-400">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-semibold text-white">
                            {res.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">{res.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-md border border-white/[0.07] bg-[#0D101B] px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                          {res.group}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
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
