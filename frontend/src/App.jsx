import React, { useState, useEffect, useMemo } from 'react';
import {
  Sun, Moon, Plus, LayoutDashboard, BookOpen, Wallet, Calendar as CalendarIcon,
  Target, Trash2, X, CheckCircle2, Circle, ListTodo, Palette, Sparkles, Clock, Heart, AlertTriangle, MinusCircle
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { api } from './api.js';

const COMMON_TASK_NAMES = [
  'Study', 'Office', 'Outing', 'Outside Dinner/Food',
  'Yoga / Exercise', 'Family Time', 'Side Project', 'Home / Errands', 'Custom...'
];

const GRADIENT_PRESETS = [
  { id: 'warm-amber', name: 'Warm Amber', c1: '#f59e0b', c2: '#ea580c', angle: 135 },
  { id: 'indigo-violet', name: 'Indigo Violet', c1: '#6366f1', c2: '#a855f7', angle: 135 },
  { id: 'ocean-breeze', name: 'Ocean Breeze', c1: '#0284c7', c2: '#06b6d4', angle: 135 },
  { id: 'emerald-mint', name: 'Emerald Mint', c1: '#059669', c2: '#14b8a6', angle: 135 },
  { id: 'sunset-glow', name: 'Sunset Glow', c1: '#f97316', c2: '#f43f5e', angle: 135 },
  { id: 'royal-berry', name: 'Royal Berry', c1: '#9333ea', c2: '#e11d48', angle: 135 }
];

const CATEGORY_COLORS = {
  Groceries: '#10b981', Dining: '#f97316', 'Bills & Utilities': '#3b82f6',
  'Fuel & Travel': '#8b5cf6', Shopping: '#ec4899', Health: '#14b8a6', Other: '#64748b'
};

const formatINR = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);
const todayISO = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [activeTab, setActiveTab] = useState('today');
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

  // Form states
  const [taskPreset, setTaskPreset] = useState('Study');
  const [taskCustom, setTaskCustom] = useState('');
  const [taskStatus, setTaskStatus] = useState('Plan');
  const [taskDate, setTaskDate] = useState(todayISO());
  const [taskStart, setTaskStart] = useState('09:00');
  const [taskEnd, setTaskEnd] = useState('10:30');
  const [taskSpend, setTaskSpend] = useState('0');
  const [taskHealth, setTaskHealth] = useState('Healthy');
  const [taskNote, setTaskNote] = useState('');
  const [syncSpend, setSyncSpend] = useState(true);

  const [diaryTitle, setDiaryTitle] = useState('');
  const [diaryMood, setDiaryMood] = useState('Calm');
  const [diaryContent, setDiaryContent] = useState('');

  const [txnType, setTxnType] = useState('expense');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnCategory, setTxnCategory] = useState('Groceries');
  const [txnMode, setTxnMode] = useState('UPI');
  const [txnNote, setTxnNote] = useState('');

  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayISO());
  const [evTime, setEvTime] = useState('10:00');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalQuarter, setGoalQuarter] = useState('Q4');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const gradientCSS = 'linear-gradient(' + gradient.angle + 'deg, ' + gradient.c1 + ', ' + gradient.c2 + ')';

  // Load all data from Express + PostgreSQL backend on mount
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

  const handleAddTask = async (e) => {
    e.preventDefault();
    const name = taskPreset === 'Custom...' ? taskCustom.trim() : taskPreset;
    if (!name) return;
    try {
      const created = await api.createTask({
        name, status: taskStatus, date: taskDate, startTime: taskStart, endTime: taskEnd,
        spend: Number(taskSpend) || 0, health: taskHealth, note: taskNote, syncToSpend: syncSpend
      });
      setTasks([created, ...tasks]);
      if (syncSpend && Number(taskSpend) > 0) {
        const refreshedTxns = await api.getTransactions();
        setTransactions(refreshedTxns);
      }
      setTaskNote('');
      setTaskSpend('0');
      setTaskCustom('');
      notify('Task saved to PostgreSQL!');
    } catch (err) {
      notify('Error: ' + err.message);
    }
  };

  const toggleTask = async (task) => {
    const next = task.status === 'Done' ? 'Plan' : 'Done';
    const updated = await api.updateTask(task.id, { status: next });
    setTasks(tasks.map((t) => (t.id === task.id ? updated : t)));
  };

  const removeTask = async (id) => {
    await api.deleteTask(id);
    setTasks(tasks.filter((t) => t.id !== id));
    notify('Task deleted.');
  };

  const handleAddDiary = async (e) => {
    e.preventDefault();
    if (!diaryTitle.trim() || !diaryContent.trim()) return;
    const created = await api.createDiary({
      date: todayISO(), title: diaryTitle.trim(), mood: diaryMood, tags: [], content: diaryContent.trim()
    });
    setDiary([created, ...diary]);
    setDiaryTitle('');
    setDiaryContent('');
    notify('Diary entry saved!');
  };

  const handleAddTxn = async (e) => {
    e.preventDefault();
    if (!Number(txnAmount)) return;
    const created = await api.createTransaction({
      date: todayISO(), type: txnType, amount: Number(txnAmount), category: txnCategory, paymentMode: txnMode, note: txnNote
    });
    setTransactions([created, ...transactions]);
    setTxnAmount('');
    setTxnNote('');
    notify('Transaction logged!');
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const created = await api.createEvent({ title: evTitle.trim(), date: evDate, time: evTime, category: 'Personal' });
    setEvents([...events, created]);
    setEvTitle('');
    notify('Event scheduled!');
  };

  const handleAddGoal = async (e) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const created = await api.createGoal({ title: goalTitle.trim(), quarter: goalQuarter, progress: 0 });
    setGoals([created, ...goals]);
    setGoalTitle('');
    notify('Goal added!');
  };

  const updateTheme = async (next) => {
    setGradient(next);
    try {
      await api.saveSetting('gradient_theme', next);
    } catch {}
  };

  const totalIncome = useMemo(() => transactions.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0), [transactions]);
  const totalExpense = useMemo(() => transactions.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0), [transactions]);

  const categoryData = useMemo(() => {
    const map = {};
    transactions.filter((t) => t.type === 'expense').forEach((t) => {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value, color: CATEGORY_COLORS[name] || '#64748b' }));
  }, [transactions]);

  const navItems = [
    { id: 'today', label: 'Today', icon: LayoutDashboard },
    { id: 'tasks', label: 'Tasks', icon: ListTodo },
    { id: 'diary', label: 'Diary', icon: BookOpen },
    { id: 'spend', label: 'Spend', icon: Wallet },
    { id: 'events', label: 'Events', icon: CalendarIcon },
    { id: 'planner', label: 'Planner', icon: Target }
  ];

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100 flex flex-col md:flex-row">
        {/* Sidebar */}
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
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                style={active ? { background: gradientCSS } : undefined}
                className={'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ' + (active ? 'text-white' : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800')}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main */}
        <div className="flex-1 flex flex-col pb-20 md:pb-0">
          <header className="h-16 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 px-5 flex items-center justify-between">
            <h1 className="font-bold text-lg capitalize">{activeTab}</h1>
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

            {activeTab === 'today' && (
              <div className="space-y-6">
                <div style={{ background: gradientCSS }} className="rounded-3xl p-6 text-white shadow-md">
                  <h2 className="text-2xl font-bold">Welcome to LifeLog Full-Stack</h2>
                  <p className="text-white/90 text-sm mt-1">
                    {tasks.filter((t) => t.status === 'Done').length}/{tasks.length} tasks completed • Total Spend: {formatINR(totalExpense)} • {events.length} scheduled events
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                    <p className="text-xs text-stone-500">Income</p>
                    <p className="text-2xl font-bold text-emerald-600">{formatINR(totalIncome)}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                    <p className="text-xs text-stone-500">Expense</p>
                    <p className="text-2xl font-bold text-rose-600">{formatINR(totalExpense)}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                    <p className="text-xs text-stone-500">Net Savings</p>
                    <p className="text-2xl font-bold">{formatINR(totalIncome - totalExpense)}</p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tasks' && (
              <div className="space-y-6">
                <form onSubmit={handleAddTask} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
                  <h3 className="font-bold">Add Task / Plan</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select value={taskStatus} onChange={(e) => setTaskStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                      <option value="Plan">Plan</option>
                      <option value="Done">Done</option>
                    </select>
                    <select value={taskPreset} onChange={(e) => setTaskPreset(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                      {COMMON_TASK_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <select value={taskHealth} onChange={(e) => setTaskHealth(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                      <option value="Healthy">Healthy</option>
                      <option value="Neutral">Neutral</option>
                      <option value="Unhealthy">Unhealthy</option>
                    </select>
                  </div>
                  {taskPreset === 'Custom...' && (
                    <input value={taskCustom} onChange={(e) => setTaskCustom(e.target.value)} placeholder="Custom task name" className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input type="date" value={taskDate} onChange={(e) => setTaskDate(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                    <input type="time" value={taskStart} onChange={(e) => setTaskStart(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                    <input type="time" value={taskEnd} onChange={(e) => setTaskEnd(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                    <input type="number" min="0" value={taskSpend} onChange={(e) => setTaskSpend(e.target.value)} placeholder="Spend (₹)" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  </div>
                  <input value={taskNote} onChange={(e) => setTaskNote(e.target.value)} placeholder="Short note (optional)" className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={syncSpend} onChange={(e) => setSyncSpend(e.target.checked)} />
                      <span>Also log spend in Spend Analyzer</span>
                    </label>
                    <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">
                      <Plus className="w-4 h-4 inline mr-1" /> Save Task
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {tasks.map((t) => (
                    <div key={t.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
                      <button onClick={() => toggleTask(t)} className="flex items-center gap-3 text-left flex-1">
                        {t.status === 'Done' ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <Circle className="w-5 h-5 text-stone-400" />}
                        <div>
                          <p className={'font-semibold ' + (t.status === 'Done' ? 'line-through text-stone-400' : '')}>{t.name}</p>
                          <p className="text-xs text-stone-500">
                            {t.date} • <Clock className="w-3 h-3 inline" /> {t.startTime}-{t.endTime} • {t.health} {t.spend > 0 ? '• ' + formatINR(t.spend) : ''}
                          </p>
                        </div>
                      </button>
                      <button onClick={() => removeTask(t.id)} className="p-2 text-stone-400 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'diary' && (
              <div className="space-y-6">
                <form onSubmit={handleAddDiary} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
                  <h3 className="font-bold">Write Daily Diary</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input value={diaryTitle} onChange={(e) => setDiaryTitle(e.target.value)} placeholder="Title" className="sm:col-span-2 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                    <select value={diaryMood} onChange={(e) => setDiaryMood(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                      <option>Great</option><option>Calm</option><option>Focused</option><option>Tired</option><option>Stressed</option>
                    </select>
                  </div>
                  <textarea rows={3} value={diaryContent} onChange={(e) => setDiaryContent(e.target.value)} placeholder="Write your daily journal..." className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Save Entry</button>
                </form>
                <div className="space-y-3">
                  {diary.map((d) => (
                    <div key={d.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                      <div className="flex justify-between">
                        <h4 className="font-bold">{d.title}</h4>
                        <span className="text-xs text-stone-500">{d.date} • {d.mood}</span>
                      </div>
                      <p className="text-sm text-stone-600 dark:text-stone-300 mt-2">{d.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'spend' && (
              <div className="space-y-6">
                <form onSubmit={handleAddTxn} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <select value={txnType} onChange={(e) => setTxnType(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                    <option value="expense">Expense</option><option value="income">Income</option>
                  </select>
                  <input type="number" value={txnAmount} onChange={(e) => setTxnAmount(e.target.value)} placeholder="Amount (₹)" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <input value={txnCategory} onChange={(e) => setTxnCategory(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <input value={txnNote} onChange={(e) => setTxnNote(e.target.value)} placeholder="Note" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Log</button>
                </form>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 h-72">
                    <h3 className="font-bold mb-2">Expense Breakdown</h3>
                    <ResponsiveContainer width="100%" height="85%">
                      <PieChart>
                        <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
                          {categoryData.map((c) => <Cell key={c.name} fill={c.color} />)}
                        </Pie>
                        <Tooltip formatter={(v) => formatINR(v)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2 max-h-72 overflow-y-auto">
                    <h3 className="font-bold mb-2">Recent Transactions</h3>
                    {transactions.map((t) => (
                      <div key={t.id} className="flex justify-between text-sm py-1.5 border-b border-stone-100 dark:border-stone-800">
                        <span>{t.note || t.category} ({t.date})</span>
                        <span className={t.type === 'income' ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                          {t.type === 'income' ? '+' : '-'}{formatINR(t.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'events' && (
              <div className="space-y-4">
                <form onSubmit={handleAddEvent} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row gap-3">
                  <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event title" className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <input type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Add Event</button>
                </form>
                {events.map((ev) => (
                  <div key={ev.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex justify-between">
                    <div><p className="font-bold">{ev.title}</p><p className="text-xs text-stone-500">{ev.date} • {ev.time}</p></div>
                    <button onClick={async () => { await api.deleteEvent(ev.id); setEvents(events.filter((x) => x.id !== ev.id)); }} className="text-stone-400 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'planner' && (
              <div className="space-y-4">
                <form onSubmit={handleAddGoal} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row gap-3">
                  <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Add 2026 goal..." className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
                  <select value={goalQuarter} onChange={(e) => setGoalQuarter(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
                    <option>Q1</option><option>Q2</option><option>Q3</option><option>Q4</option>
                  </select>
                  <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Add Goal</button>
                </form>
                {goals.map((g) => (
                  <div key={g.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2">
                    <div className="flex justify-between font-bold">
                      <span>[{g.quarter}] {g.title}</span>
                      <span>{g.progress}%</span>
                    </div>
                    <input
                      type="range" min="0" max="100" step="5" value={g.progress}
                      onChange={async (e) => {
                        const updated = await api.updateGoal(g.id, Number(e.target.value));
                        setGoals(goals.map((x) => (x.id === g.id ? updated : x)));
                      }}
                      className="w-full"
                    />
                  </div>
                ))}
              </div>
            )}
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex justify-around py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} onClick={() => setActiveTab(item.id)} style={activeTab === item.id ? { color: gradient.c1 } : undefined} className="flex flex-col items-center text-[10px]">
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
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
