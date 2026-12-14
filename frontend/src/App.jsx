import React, { useState, useEffect } from 'react';
import { Routes, Route, NavLink, useLocation, Navigate } from 'react-router-dom';
import {
  Sun, Moon, LayoutDashboard, BookOpen, Wallet, Calendar as CalendarIcon,
  Target, X, ListTodo, Palette, Sparkles
} from 'lucide-react';
import { api } from './api.js';
import TodayPage from './pages/TodayPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import DiaryPage from './pages/DiaryPage.jsx';
import SpendPage from './pages/SpendPage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import PlannerPage from './pages/PlannerPage.jsx';

const GRADIENT_PRESETS = [
  { id: 'warm-amber', name: 'Warm Amber', c1: '#f59e0b', c2: '#ea580c', angle: 135 },
  { id: 'indigo-violet', name: 'Indigo Violet', c1: '#6366f1', c2: '#a855f7', angle: 135 },
  { id: 'ocean-breeze', name: 'Ocean Breeze', c1: '#0284c7', c2: '#06b6d4', angle: 135 },
  { id: 'emerald-mint', name: 'Emerald Mint', c1: '#059669', c2: '#14b8a6', angle: 135 },
  { id: 'sunset-glow', name: 'Sunset Glow', c1: '#f97316', c2: '#f43f5e', angle: 135 },
  { id: 'royal-berry', name: 'Royal Berry', c1: '#9333ea', c2: '#e11d48', angle: 135 }
];

const NAV_ITEMS = [
  { to: '/', label: 'Today', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/diary', label: 'Diary', icon: BookOpen },
  { to: '/spend', label: 'Spend', icon: Wallet },
  { to: '/events', label: 'Events', icon: CalendarIcon },
  { to: '/planner', label: 'Planner', icon: Target }
];

export default function App() {
  const location = useLocation();
  const [darkMode, setDarkMode] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState('loading');
  const [toast, setToast] = useState(null);

  const [tasks, setTasks] = useState([]);
  const [diary, setDiary] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [events, setEvents] = useState([]);
  const [goals, setGoals] = useState([]);
  const [budget, setBudget] = useState(45000);
  const [gradient, setGradient] = useState({ c1: '#f59e0b', c2: '#ea580c', angle: 135 });

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const gradientCSS = 'linear-gradient(' + gradient.angle + 'deg, ' + gradient.c1 + ', ' + gradient.c2 + ')';

  const loadAll = async () => {
    try {
      const [t, d, tx, ev, g, s] = await Promise.all([
        api.getTasks(), api.getDiary(), api.getTransactions(), api.getEvents(), api.getGoals(), api.getSettings()
      ]);
      setTasks(t);
      setDiary(d);
      setTransactions(tx);
      setEvents(ev);
      setGoals(g);
      if (s.monthly_budget) setBudget(Number(s.monthly_budget));
      if (s.gradient_theme) setGradient(s.gradient_theme);
      setApiStatus('connected');
    } catch (err) {
      console.error(err);
      setApiStatus('offline');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshTransactions = async () => {
    const refreshed = await api.getTransactions();
    setTransactions(refreshed);
  };

  const handleToggleTaskFromDashboard = async (task) => {
    const next = task.status === 'Done' ? 'Plan' : 'Done';
    const updated = await api.updateTask(task.id, { status: next });
    setTasks(tasks.map((t) => (t.id === task.id ? updated : t)));
  };

  const updateTheme = async (next) => {
    setGradient(next);
    try {
      await api.saveSetting('gradient_theme', next);
    } catch {}
  };

  const activeNav = NAV_ITEMS.find((n) => n.to === location.pathname) || NAV_ITEMS[0];

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100 flex flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-60 border-r border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 gap-2">
          <div className="flex items-center gap-2.5 pb-4 border-b border-stone-200 dark:border-stone-800">
            <div style={{ background: gradientCSS }} className="w-9 h-9 rounded-xl flex items-center justify-center text-white">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold leading-none">LifeLog</p>
              <p className="text-[11px] text-stone-500 mt-0.5">API: {apiStatus}</p>
            </div>
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                style={({ isActive }) => (isActive ? { background: gradientCSS } : undefined)}
                className={({ isActive }) =>
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ' +
                  (isActive ? 'text-white shadow-xs' : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800')
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </aside>

        {/* Main Wrapper */}
        <div className="flex-1 flex flex-col pb-20 md:pb-0">
          <header className="h-16 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 px-5 flex items-center justify-between">
            <h1 className="font-bold text-lg">{activeNav.label}</h1>
            <div className="flex items-center gap-2">
              <button onClick={() => setThemeOpen(true)} className="p-2 rounded-xl border border-stone-200 dark:border-stone-700" title="Custom Gradient Theme">
                <Palette className="w-4 h-4" style={{ color: gradient.c1 }} />
              </button>
              <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-xl border border-stone-200 dark:border-stone-700" title="Toggle Dark Mode">
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          <main className="p-5 max-w-6xl w-full mx-auto space-y-6">
            {apiStatus === 'offline' && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
                Backend API is not reachable at <strong>http://localhost:5000</strong>. Make sure PostgreSQL is running and start the backend with <code>cd backend &amp;&amp; npm run dev</code>.
              </div>
            )}

            <Routes>
              <Route
                path="/"
                element={
                  <TodayPage
                    tasks={tasks}
                    transactions={transactions}
                    events={events}
                    goals={goals}
                    budget={budget}
                    gradient={gradient}
                    gradientCSS={gradientCSS}
                    darkMode={darkMode}
                    onToggleTask={handleToggleTaskFromDashboard}
                  />
                }
              />
              <Route
                path="/tasks"
                element={
                  <TasksPage
                    tasks={tasks}
                    setTasks={setTasks}
                    refreshTransactions={refreshTransactions}
                    gradientCSS={gradientCSS}
                    notify={notify}
                  />
                }
              />
              <Route
                path="/diary"
                element={<DiaryPage diary={diary} setDiary={setDiary} gradientCSS={gradientCSS} notify={notify} />}
              />
              <Route
                path="/spend"
                element={
                  <SpendPage
                    transactions={transactions}
                    setTransactions={setTransactions}
                    gradient={gradient}
                    gradientCSS={gradientCSS}
                    darkMode={darkMode}
                    notify={notify}
                  />
                }
              />
              <Route
                path="/events"
                element={<EventsPage events={events} setEvents={setEvents} gradientCSS={gradientCSS} notify={notify} />}
              />
              <Route
                path="/planner"
                element={<PlannerPage goals={goals} setGoals={setGoals} gradientCSS={gradientCSS} notify={notify} />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex justify-around py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                style={({ isActive }) => (isActive ? { color: gradient.c1 } : undefined)}
                className="flex flex-col items-center text-[10px]"
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Gradient Theme Modal */}
        {themeOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-6 max-w-sm w-full space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold">Custom Gradient Theme</h3>
                <button onClick={() => setThemeOpen(false)}><X className="w-5 h-5" /></button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {GRADIENT_PRESETS.map((p) => (
                  <button key={p.id} onClick={() => updateTheme(p)} className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center gap-2 text-xs font-semibold">
                    <span className="w-5 h-5 rounded-md" style={{ background: 'linear-gradient(135deg,' + p.c1 + ',' + p.c2 + ')' }} />
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs">Color 1 <input type="color" value={gradient.c1} onChange={(e) => updateTheme({ ...gradient, c1: e.target.value })} className="block w-full h-9 mt-1" /></label>
                <label className="text-xs">Color 2 <input type="color" value={gradient.c2} onChange={(e) => updateTheme({ ...gradient, c2: e.target.value })} className="block w-full h-9 mt-1" /></label>
              </div>
            </div>
          </div>
        )}

        {toast && <div className="fixed bottom-20 md:bottom-6 right-5 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs shadow-lg">{toast}</div>}
      </div>
    </div>
  );
}
