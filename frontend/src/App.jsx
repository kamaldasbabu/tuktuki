import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useLocation,
  useNavigate,
  useInRouterContext
} from 'react-router-dom';
import {
  LayoutDashboard,
  ListTodo,
  BookOpen,
  Wallet,
  Calendar as CalendarIcon,
  Target,
  MessageCircle,
  Video,
  Users,
  Crown,
  ShieldCheck,
  Settings,
  LogOut,
  Sun,
  Moon,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Menu,
  X
} from 'lucide-react';
import { api, clearApiCache } from './api.js';
import { getSocket, disconnectSocket } from './socket.js';
import { disconnectVideoSocket } from './videoSocket.js';

// Context & Global Widgets
import { VideoCallProvider } from './context/VideoCallContext.jsx';
import ChatOverlayWidget from './components/ChatOverlayWidget.jsx';

// All Pages
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import TodayPage from './pages/TodayPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import DiaryPage from './pages/DiaryPage.jsx';
import SpendPage from './pages/SpendPage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import PlannerPage from './pages/PlannerPage.jsx';
import ConnectionsPage from './pages/ConnectionsPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
import VideoCallPage from './pages/VideoCallPage.jsx';
import SubscriptionPage from './pages/SubscriptionPage.jsx';
import SettingsPage, { FONT_FAMILIES, FONT_SIZES } from './pages/SettingsPage.jsx';
import AdminPanelPage from './pages/AdminPanelPage.jsx';

// ============================================================================
// CONSTANTS & THEME HELPERS
// ============================================================================

const GRADIENT_PRESETS = [
  { id: 'warm-amber', name: 'Warm Amber', c1: '#f59e0b', c2: '#ea580c', c3: '#e11d48', useThird: false, angle: 135 },
  { id: 'indigo-violet', name: 'Indigo Violet', c1: '#6366f1', c2: '#a855f7', c3: '#ec4899', useThird: false, angle: 135 },
  { id: 'ocean-breeze', name: 'Ocean Breeze', c1: '#0284c7', c2: '#06b6d4', c3: '#10b981', useThird: false, angle: 135 },
  { id: 'sunset-glow', name: 'Sunset Glow', c1: '#f97316', c2: '#f43f5e', c3: '#a855f7', useThird: false, angle: 135 },
  { id: 'emerald-mint', name: 'Emerald Mint', c1: '#059669', c2: '#14b8a6', c3: '#06b6d4', useThird: false, angle: 135 },
  { id: 'royal-berry', name: 'Royal Berry', c1: '#9333ea', c2: '#e11d48', c3: '#f59e0b', useThird: false, angle: 135 }
];

const DEFAULT_GRADIENT = {
  presetId: 'warm-amber',
  c1: '#f59e0b',
  c2: '#ea580c',
  c3: '#e11d48',
  useThird: false,
  angle: 135
};

const buildGradientCSS = (cfg) => {
  if (!cfg) return 'linear-gradient(135deg, #f59e0b, #ea580c)';
  const stops = cfg.useThird ? `${cfg.c1}, ${cfg.c3}, ${cfg.c2}` : `${cfg.c1}, ${cfg.c2}`;
  return `linear-gradient(${cfg.angle || 135}deg, ${stops})`;
};

// ============================================================================
// ROUTE GUARDS
// ============================================================================

function ProtectedRoute({ isAuthenticated, authChecking, children }) {
  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 text-stone-500 text-sm">
        Verifying session...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AdminRoute({ user, children }) {
  const elevatedRoles = ['admin', 'super_admin', 'god'];
  if (!user || !elevatedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function ServiceRoute({ user, serviceKey, label, children }) {
  const enabled = user?.entitlements?.services?.[serviceKey] !== false;
  if (!enabled) {
    return (
      <div className="max-w-lg mx-auto my-12 rounded-3xl bg-white dark:bg-stone-900 border border-rose-200 dark:border-rose-900/60 p-8 text-center shadow-sm space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold">{label || 'Service'} Unavailable</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          This service is currently disabled by the system administrator or not included in your active subscription plan.
        </p>
      </div>
    );
  }
  return children;
}

// ============================================================================
// INNER ROUTED APPLICATION SHELL
// ============================================================================

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();

  // Auth State
  const [token, setToken] = useState(() => localStorage.getItem('lifelog_token') || '');
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('lifelog_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem('lifelog_token')));

  // UI & Theme State
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('lifelog_dark') === 'true');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [gradientConfig, setGradientConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('lifelog_gradient');
      return saved ? JSON.parse(saved) : DEFAULT_GRADIENT;
    } catch {
      return DEFAULT_GRADIENT;
    }
  });
  const [fontFamily, setFontFamily] = useState(
    () => localStorage.getItem('lifelog_font_family') || 'inter'
  );
  const [fontSize, setFontSize] = useState(
    () => localStorage.getItem('lifelog_font_size') || 'base'
  );
  const [toast, setToast] = useState(null);

  // Core Application Data State
  const [tasks, setTasks] = useState([]);
  const [diary, setDiary] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [events, setEvents] = useState([]);
  const [goals, setGoals] = useState([]);
  const [monthlyBudget, setMonthlyBudget] = useState(45000);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState([]);

  const gradientCSS = useMemo(() => buildGradientCSS(gradientConfig), [gradientConfig]);
  const activeFontStack = useMemo(
    () => FONT_FAMILIES.find((f) => f.id === fontFamily)?.stack || FONT_FAMILIES[0].stack,
    [fontFamily]
  );
  const isAuthenticated = Boolean(token && user);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  // Load Google Fonts stylesheet once for custom font style choices
  useEffect(() => {
    if (document.getElementById('lifelog-google-fonts')) return;
    const link = document.createElement('link');
    link.id = 'lifelog-google-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Lora:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }, []);

  // Persist & apply theme, font family, and font size globally
  useEffect(() => {
    localStorage.setItem('lifelog_dark', String(darkMode));
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('lifelog_gradient', JSON.stringify(gradientConfig));
  }, [gradientConfig]);

  useEffect(() => {
    localStorage.setItem('lifelog_font_family', fontFamily);
    document.documentElement.style.fontFamily = activeFontStack;
    document.body.style.fontFamily = activeFontStack;
  }, [fontFamily, activeFontStack]);

  useEffect(() => {
    localStorage.setItem('lifelog_font_size', fontSize);
    const sizeObj = FONT_SIZES.find((s) => s.id === fontSize) || FONT_SIZES[1];
    document.documentElement.style.fontSize = sizeObj.px;
  }, [fontSize]);

  // Verify stored JWT session on mount / token change
  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    setAuthChecking(true);

    api
      .getMe()
      .then((data) => {
        if (cancelled) return;
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('lifelog_user', JSON.stringify(data.user));
        }
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem('lifelog_token');
        localStorage.removeItem('lifelog_user');
        setToken('');
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Listen for global 401 session expiration from Axios interceptor
  useEffect(() => {
    const onUnauthorized = () => {
      disconnectSocket();
      disconnectVideoSocket();
      setToken('');
      setUser(null);
      setTasks([]);
      setDiary([]);
      setTransactions([]);
      setEvents([]);
      setGoals([]);
      navigate('/login', { replace: true });
    };
    window.addEventListener('lifelog:unauthorized', onUnauthorized);
    return () => window.removeEventListener('lifelog:unauthorized', onUnauthorized);
  }, [navigate]);

  // Load all modules' data in parallel using Axios
  const loadAllData = useCallback(
    async (force = false) => {
      if (!token) return;
      try {
        const opts = force ? { force: true } : undefined;
        const [tData, dData, txnData, evData, gData, settingsData, unreadData] =
          await Promise.all([
            api.getTasks(opts).catch(() => []),
            api.getDiary(opts).catch(() => []),
            api.getTransactions(opts).catch(() => []),
            api.getEvents(opts).catch(() => []),
            api.getGoals(opts).catch(() => []),
            api.getSettings(opts).catch(() => ({})),
            api.getChatUnreadCount(opts).catch(() => ({ unreadCount: 0 }))
          ]);

        setTasks(Array.isArray(tData) ? tData : []);
        setDiary(Array.isArray(dData) ? dData : []);
        setTransactions(Array.isArray(txnData) ? txnData : []);
        setEvents(Array.isArray(evData) ? evData : []);
        setGoals(Array.isArray(gData) ? gData : []);
        setUnreadChatCount(Number(unreadData?.unreadCount) || 0);
        if (settingsData?.monthly_budget !== undefined) {
          setMonthlyBudget(Number(settingsData.monthly_budget) || 45000);
        }
        if (settingsData?.gradient_theme && typeof settingsData.gradient_theme === 'object') {
          setGradientConfig((prev) => ({ ...prev, ...settingsData.gradient_theme }));
        }
        if (settingsData?.font_family) {
          setFontFamily(String(settingsData.font_family));
        }
        if (settingsData?.font_size) {
          setFontSize(String(settingsData.font_size));
        }
      } catch (err) {
        console.error('Failed to load workspace data:', err);
      }
    },
    [token]
  );

  useEffect(() => {
    if (isAuthenticated) {
      loadAllData();
    }
  }, [isAuthenticated, loadAllData]);

  // Global Socket.IO listener for presence, unread badge & real-time kill-switches
  useEffect(() => {
    if (!isAuthenticated || !token || !user?.id) return;
    const socket = getSocket(token);
    if (!socket) return;

    const handlePresence = ({ onlineUserIds: ids }) => {
      setOnlineUserIds(Array.isArray(ids) ? ids : []);
    };

    const handleSocketConnect = () => {
      const appearOffline = localStorage.getItem('lifelog_chat_manual_offline') === 'true';
      if (appearOffline) {
        socket.emit('chat:set_presence', { appearOffline: true });
      }
    };

    const handleGlobalMessage = (msg) => {
      if (!msg) return;
      if (Number(msg.receiverId) === Number(user.id) && location.pathname !== '/chat') {
        setUnreadChatCount((prev) => prev + 1);
      }
    };

    const handleGovernanceUpdated = async () => {
      try {
        clearApiCache();
        const data = await api.getMe({ force: true });
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('lifelog_user', JSON.stringify(data.user));
        }
      } catch (err) {
        console.error('Failed to refresh entitlements:', err);
      }
    };

    if (socket.connected) {
      handleSocketConnect();
    }

    socket.on('connect', handleSocketConnect);
    socket.on('chat:presence', handlePresence);
    socket.on('chat:message', handleGlobalMessage);
    socket.on('governance:updated', handleGovernanceUpdated);

    return () => {
      socket.off('connect', handleSocketConnect);
      socket.off('chat:presence', handlePresence);
      socket.off('chat:message', handleGlobalMessage);
      socket.off('governance:updated', handleGovernanceUpdated);
    };
  }, [isAuthenticated, token, user?.id, location.pathname]);

  // Auth Callbacks
  const handleAuthSuccess = (data) => {
    clearApiCache();
    setToken(data.token);
    setUser(data.user);
    setAuthChecking(false);
    notify(`Welcome, ${data.user?.firstName || 'User'}!`);
  };

  const handleLogout = () => {
    disconnectSocket();
    disconnectVideoSocket();
    localStorage.removeItem('lifelog_token');
    localStorage.removeItem('lifelog_user');
    clearApiCache();
    setToken('');
    setUser(null);
    setTasks([]);
    setDiary([]);
    setTransactions([]);
    setEvents([]);
    setGoals([]);
    setUnreadChatCount(0);
    setOnlineUserIds([]);
    notify('Signed out successfully.');
    navigate('/login', { replace: true });
  };

  // Navigation items (filtered by RBAC role & live service entitlements)
  const navItems = useMemo(() => {
    const elevatedRoles = ['admin', 'super_admin', 'god'];
    const roleLabelMap = {
      god: 'God Console',
      super_admin: 'Super Admin',
      admin: 'Admin Panel'
    };
    const services = user?.entitlements?.services || {};

    const items = [
      { to: '/', label: 'Today', icon: LayoutDashboard, end: true },
      { to: '/tasks', label: 'Tasks', icon: ListTodo, serviceKey: 'tasks' },
      { to: '/diary', label: 'Daily Diary', icon: BookOpen, serviceKey: 'diary' },
      { to: '/spend', label: 'Spend Analyzer', icon: Wallet, serviceKey: 'spend' },
      { to: '/events', label: 'Event Store', icon: CalendarIcon, serviceKey: 'events' },
      { to: '/planner', label: 'Year Planner', icon: Target, serviceKey: 'planner' },
      { to: '/connections', label: 'Connections', icon: Users },
      { to: '/chat', label: 'Chat', icon: MessageCircle, badge: unreadChatCount, serviceKey: 'chat' },
      { to: '/video', label: 'Video Call', icon: Video, serviceKey: 'video_call' },
      { to: '/subscription', label: 'Subscription', icon: Crown },
      { to: '/settings', label: 'Settings', icon: Settings }
    ].filter((item) => !item.serviceKey || services[item.serviceKey] !== false);

    if (user && elevatedRoles.includes(user.role)) {
      items.push({
        to: '/admin',
        label: roleLabelMap[user.role] || 'Admin Panel',
        icon: ShieldCheck
      });
    }
    return items;
  }, [user, unreadChatCount]);

  const currentPageTitle =
    navItems.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))
      ?.label || 'LifeLog';

  const mobilePrimaryPaths = ['/', '/diary', '/spend', '/chat'];
  const mobilePrimaryItems = useMemo(
    () => navItems.filter((item) => mobilePrimaryPaths.includes(item.to)),
    [navItems]
  );
  const mobileMoreItems = useMemo(
    () => navItems.filter((item) => !mobilePrimaryPaths.includes(item.to)),
    [navItems]
  );
  const isMoreRouteActive = mobileMoreItems.some((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const isMaintenanceBlocked = Boolean(user?.entitlements?.maintenanceMode);

  // Render public Auth routes without the sidebar/header shell
  if (isAuthPage) {
    return (
      <div className={darkMode ? 'dark' : ''} style={{ fontFamily: activeFontStack }}>
        <Routes>
          <Route
            path="/login"
            element={
              isAuthenticated ? (
                <Navigate to="/" replace />
              ) : (
                <LoginPage
                  onAuthSuccess={handleAuthSuccess}
                  gradientCSS={gradientCSS}
                  darkMode={darkMode}
                  setDarkMode={setDarkMode}
                />
              )
            }
          />
          <Route
            path="/register"
            element={
              isAuthenticated ? (
                <Navigate to="/" replace />
              ) : (
                <RegisterPage
                  onAuthSuccess={handleAuthSuccess}
                  gradientCSS={gradientCSS}
                  darkMode={darkMode}
                  setDarkMode={setDarkMode}
                />
              )
            }
          />
        </Routes>
      </div>
    );
  }

  return (
    <div className={darkMode ? 'dark' : ''} style={{ fontFamily: activeFontStack }}>
      <ProtectedRoute isAuthenticated={isAuthenticated} authChecking={authChecking}>
        <VideoCallProvider
          currentUser={user}
          isAuthenticated={isAuthenticated && !isMaintenanceBlocked}
          gradientCSS={gradientCSS}
          notify={notify}
        >
          {isMaintenanceBlocked ? (
            <div className="min-h-screen flex items-center justify-center p-6 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100">
              <div className="max-w-md w-full rounded-3xl bg-white dark:bg-stone-900 border border-rose-200 dark:border-rose-900/60 p-8 text-center shadow-xl space-y-4">
                <div
                  style={{ background: gradientCSS }}
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-white mx-auto shadow-md"
                >
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <h2 className="text-2xl font-bold tracking-tight">System Under Maintenance</h2>
                <p className="text-sm text-stone-500 dark:text-stone-400">
                  LifeLog is temporarily paused for maintenance by the system administrator. Only Super Admin and God accounts can access the workspace right now.
                </p>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100 flex flex-col md:flex-row transition-colors duration-200">
              {/* ================= DESKTOP SIDEBAR ================= */}
              <aside
                className={`hidden md:flex flex-col fixed inset-y-0 left-0 z-30 border-r border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md transition-all duration-200 ${
                  sidebarCollapsed ? 'w-20' : 'w-64'
                }`}
              >
                {/* Brand */}
                <div className="h-16 flex items-center justify-between px-4 border-b border-stone-200 dark:border-stone-800">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div
                      style={{ background: gradientCSS }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
                    >
                      <Sparkles className="w-5 h-5" />
                    </div>
                    {!sidebarCollapsed && (
                      <div className="truncate">
                        <span className="font-bold text-lg tracking-tight block leading-none">
                          LifeLog
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          Personal OS
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="w-4 h-4" />
                    ) : (
                      <PanelLeftClose className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Links */}
                <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        style={({ isActive }) =>
                          isActive ? { background: gradientCSS } : undefined
                        }
                        className={({ isActive }) =>
                          `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all relative ${
                            isActive
                              ? 'text-white shadow-sm'
                              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800/70'
                          } ${sidebarCollapsed ? 'justify-center' : ''}`
                        }
                        title={sidebarCollapsed ? item.label : undefined}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate flex-1">{item.label}</span>}
                        {!sidebarCollapsed && item.badge > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                            {item.badge}
                          </span>
                        )}
                        {sidebarCollapsed && item.badge > 0 && (
                          <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500" />
                        )}
                      </NavLink>
                    );
                  })}
                </nav>

                {/* User Profile & Logout Footer */}
                <div className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                  {!sidebarCollapsed && user && (
                    <div className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-800/70">
                      <p className="text-xs font-bold truncate">{user.fullName || user.email}</p>
                      <p className="text-[11px] text-stone-500 truncate capitalize">
                        {user.role} • {user.email}
                      </p>
                    </div>
                  )}

                  <button
                    onClick={handleLogout}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer ${
                      sidebarCollapsed ? 'justify-center' : ''
                    }`}
                    title="Sign Out"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span>Logout</span>}
                  </button>
                </div>
              </aside>

              {/* ================= MAIN CONTENT ================= */}
              <div
                className={`flex-1 flex flex-col min-w-0 transition-all duration-200 pb-20 md:pb-0 ${
                  sidebarCollapsed ? 'md:ml-20' : 'md:ml-64'
                }`}
              >
                {/* Top Header */}
                <header className="sticky top-0 z-20 h-16 bg-white/85 dark:bg-stone-900/85 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 px-4 sm:px-6 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      style={{ background: gradientCSS }}
                      className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                    >
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                        {currentPageTitle}
                      </h1>
                      {user && (
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                          Signed in as {user.firstName} ({user.role})
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setThemeDrawerOpen(true)}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 cursor-pointer"
                      title="Gradient Theme"
                    >
                      <Palette className="w-4 h-4" style={{ color: gradientConfig.c1 }} />
                    </button>

                    <button
                      onClick={() => setDarkMode(!darkMode)}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 cursor-pointer"
                      title={darkMode ? 'Light Mode' : 'Dark Mode'}
                    >
                      {darkMode ? (
                        <Sun className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Moon className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-xs font-semibold transition-colors cursor-pointer"
                      title="Logout"
                    >
                      <LogOut className="w-4 h-4" />
                      <span className="hidden sm:inline">Logout</span>
                    </button>
                  </div>
                </header>

                {/* All Page Routes */}
                <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
                  <Routes>
                    <Route
                      path="/"
                      element={
                        <TodayPage
                          user={user}
                          tasks={tasks}
                          setTasks={setTasks}
                          diary={diary}
                          setDiary={setDiary}
                          transactions={transactions}
                          events={events}
                          setEvents={setEvents}
                          goals={goals}
                          monthlyBudget={monthlyBudget}
                          gradientCSS={gradientCSS}
                          gradientConfig={gradientConfig}
                          notify={notify}
                          showToast={notify}
                        />
                      }
                    />
                    <Route
                      path="/tasks"
                      element={
                        <ServiceRoute user={user} serviceKey="tasks" label="Tasks">
                          <TasksPage
                            tasks={tasks}
                            setTasks={setTasks}
                            onRefresh={() => loadAllData(true)}
                            gradientCSS={gradientCSS}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/diary"
                      element={
                        <ServiceRoute user={user} serviceKey="diary" label="Daily Diary">
                          <DiaryPage
                            diary={diary}
                            setDiary={setDiary}
                            gradientCSS={gradientCSS}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/spend"
                      element={
                        <ServiceRoute user={user} serviceKey="spend" label="Spend Analyzer">
                          <SpendPage
                            transactions={transactions}
                            setTransactions={setTransactions}
                            monthlyBudget={monthlyBudget}
                            setMonthlyBudget={setMonthlyBudget}
                            darkMode={darkMode}
                            gradientCSS={gradientCSS}
                            gradientConfig={gradientConfig}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/events"
                      element={
                        <ServiceRoute user={user} serviceKey="events" label="Event Store">
                          <EventsPage
                            events={events}
                            setEvents={setEvents}
                            gradientCSS={gradientCSS}
                            gradientConfig={gradientConfig}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/planner"
                      element={
                        <ServiceRoute user={user} serviceKey="planner" label="Year Planner">
                          <PlannerPage
                            goals={goals}
                            setGoals={setGoals}
                            diary={diary}
                            gradientCSS={gradientCSS}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/connections"
                      element={
                        <ConnectionsPage
                          onlineUserIds={onlineUserIds}
                          gradientCSS={gradientCSS}
                          notify={notify}
                        />
                      }
                    />
                    <Route
                      path="/chat"
                      element={
                        <ServiceRoute user={user} serviceKey="chat" label="Chat">
                          <ChatPage
                            currentUser={user}
                            onlineUserIds={onlineUserIds}
                            onUnreadChange={setUnreadChatCount}
                            gradientCSS={gradientCSS}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/video"
                      element={
                        <ServiceRoute user={user} serviceKey="video_call" label="Video Call">
                          <VideoCallPage
                            gradientCSS={gradientCSS}
                            notify={notify}
                            showToast={notify}
                          />
                        </ServiceRoute>
                      }
                    />
                    <Route
                      path="/subscription"
                      element={
                        <SubscriptionPage
                          user={user}
                          setUser={setUser}
                          gradientCSS={gradientCSS}
                          notify={notify}
                          showToast={notify}
                        />
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <SettingsPage
                          user={user}
                          setUser={setUser}
                          gradientConfig={gradientConfig}
                          setGradientConfig={setGradientConfig}
                          gradientCSS={gradientCSS}
                          fontFamily={fontFamily}
                          setFontFamily={setFontFamily}
                          fontSize={fontSize}
                          setFontSize={setFontSize}
                          darkMode={darkMode}
                          setDarkMode={setDarkMode}
                          monthlyBudget={monthlyBudget}
                          setMonthlyBudget={setMonthlyBudget}
                          setEvents={setEvents}
                          notify={notify}
                          showToast={notify}
                        />
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <AdminRoute user={user}>
                          <AdminPanelPage
                            currentUser={user}
                            gradientCSS={gradientCSS}
                            notify={notify}
                            showToast={notify}
                          />
                        </AdminRoute>
                      }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </main>
              </div>

              {/* ================= MOBILE BOTTOM NAV (4 Primary + More) ================= */}
              <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-5 px-1 py-1.5">
                {mobilePrimaryItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMoreOpen(false)}
                      style={({ isActive }) => (isActive ? { color: gradientConfig.c1 } : undefined)}
                      className={({ isActive }) =>
                        `relative flex flex-col items-center justify-center py-1 px-1 rounded-xl ${
                          isActive ? 'font-bold' : 'text-stone-500 dark:text-stone-400'
                        }`
                      }
                    >
                      <Icon className="w-5 h-5" />
                      {item.badge > 0 && (
                        <span className="absolute top-0.5 right-3 px-1 min-w-[14px] h-[14px] rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                          {item.badge}
                        </span>
                      )}
                      <span className="text-[10px] font-medium mt-0.5 truncate">
                        {item.label === 'Daily Diary'
                          ? 'Diary'
                          : item.label === 'Spend Analyzer'
                          ? 'Spend'
                          : item.label}
                      </span>
                    </NavLink>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setMobileMoreOpen((prev) => !prev)}
                  style={mobileMoreOpen || isMoreRouteActive ? { color: gradientConfig.c1 } : undefined}
                  className={`relative flex flex-col items-center justify-center py-1 px-1 rounded-xl cursor-pointer ${
                    mobileMoreOpen || isMoreRouteActive
                      ? 'font-bold'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  <Menu className="w-5 h-5" />
                  <span className="text-[10px] font-medium mt-0.5 truncate">More</span>
                </button>
              </nav>

              {/* ================= MOBILE "MORE" FEATURES SHEET ================= */}
              {mobileMoreOpen && (
                <div
                  className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-end"
                  onClick={() => setMobileMoreOpen(false)}
                >
                  <div
                    className="w-full rounded-t-3xl bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 p-5 pb-24 shadow-2xl space-y-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-base">More Features</h3>
                      <button
                        type="button"
                        onClick={() => setMobileMoreOpen(false)}
                        className="p-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {mobileMoreItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            onClick={() => setMobileMoreOpen(false)}
                            style={({ isActive }) =>
                              isActive ? { background: gradientCSS } : undefined
                            }
                            className={({ isActive }) =>
                              `relative flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border text-center transition-all ${
                                isActive
                                  ? 'text-white border-transparent shadow-sm'
                                  : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                              }`
                            }
                          >
                            <Icon className="w-5 h-5" />
                            <span className="text-[11px] font-semibold leading-tight">
                              {item.label}
                            </span>
                          </NavLink>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ================= THEME PICKER DRAWER ================= */}
              {themeDrawerOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
                  <div className="bg-white dark:bg-stone-900 border-l border-stone-200 dark:border-stone-800 w-full max-w-xs h-full p-5 shadow-2xl space-y-5 overflow-y-auto">
                    <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
                      <h3 className="font-bold text-base">Gradient Theme</h3>
                      <button
                        onClick={() => setThemeDrawerOpen(false)}
                        className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {GRADIENT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() => {
                            setGradientConfig({
                              presetId: preset.id,
                              c1: preset.c1,
                              c2: preset.c2,
                              angle: preset.angle
                            });
                            notify(`Applied ${preset.name} theme.`);
                          }}
                          className="p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 flex items-center gap-2 text-left cursor-pointer"
                        >
                          <span
                            style={{ background: buildGradientCSS(preset) }}
                            className="w-6 h-6 rounded-lg shrink-0"
                          />
                          <span className="text-xs font-semibold truncate">{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ================= TOAST ================= */}
              {toast && (
                <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs sm:text-sm font-medium shadow-xl">
                  {toast}
                </div>
              )}

              {/* ================= FLOATING QUICK CHAT OVERLAY ================= */}
              {location.pathname !== '/chat' &&
                user?.entitlements?.services?.chat !== false && (
                  <ChatOverlayWidget
                    currentUser={user}
                    unreadCount={unreadChatCount}
                    gradientCSS={gradientCSS}
                  />
                )}
            </div>
          )}
        </VideoCallProvider>
      </ProtectedRoute>
    </div>
  );
}

// ============================================================================
// ROOT EXPORT (Works whether main.jsx wraps <BrowserRouter> or not)
// ============================================================================

export default function App() {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <AppShell />;
  }
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}