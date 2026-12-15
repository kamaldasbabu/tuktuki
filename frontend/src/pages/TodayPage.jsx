import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock, Calendar as CalendarIcon, Wallet, TrendingUp, TrendingDown,
  CheckCircle2, Circle, AlertTriangle, ListTodo, Sparkles, ArrowRight
} from 'lucide-react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

const CATEGORY_COLORS = {
  Groceries: '#10b981', Dining: '#f97316', 'Bills & Utilities': '#3b82f6',
  'Fuel & Travel': '#8b5cf6', Shopping: '#ec4899', Health: '#14b8a6', Other: '#64748b'
};

const formatINR = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);
const toLocalISODate = (dt) => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
};

export default function TodayPage({ tasks, transactions, events, goals, budget, gradient, gradientCSS, darkMode, onToggleTask }) {
  // 1. Live Current Date & Time
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const todayISO = toLocalISODate(now);
  const currentMonthPrefix = todayISO.slice(0, 7);
  const currentHHMM = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

  const formattedDate = now.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  const formattedTime = now.toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
  });

  // 2. Today & Monthly Spend Analyzer
  const spendStats = useMemo(() => {
    const todayExpense = transactions
      .filter((t) => t.type === 'expense' && t.date === todayISO)
      .reduce((acc, t) => acc + t.amount, 0);

    const monthlyTxns = transactions.filter((t) => t.date.startsWith(currentMonthPrefix));
    const monthlyExpense = monthlyTxns
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    const monthlyIncome = monthlyTxns
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);

    const budgetPct = budget > 0 ? Math.min(100, Math.round((monthlyExpense / budget) * 100)) : 0;

    // Category Donut Data (monthly)
    const catMap = {};
    monthlyTxns
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        catMap[t.category] = (catMap[t.category] || 0) + t.amount;
      });
    const categoryData = Object.entries(catMap).map(([name, value]) => ({
      name,
      value,
      color: CATEGORY_COLORS[name] || '#64748b'
    }));

    // Last 7 Days Spend Bar Chart Data
    const dailySeries = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = toLocalISODate(d);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const expense = transactions
        .filter((t) => t.type === 'expense' && t.date === iso)
        .reduce((acc, t) => acc + t.amount, 0);
      dailySeries.push({ day: label, expense });
    }

    return { todayExpense, monthlyExpense, monthlyIncome, budgetPct, categoryData, dailySeries };
  }, [transactions, todayISO, currentMonthPrefix, budget, now]);

  // 3. Today New / Completed / Expired Tasks
  const taskStats = useMemo(() => {
    const todayList = tasks.filter((t) => t.date === todayISO);
    const completed = todayList.filter((t) => t.status === 'Done');
    const expired = todayList.filter((t) => t.status === 'Plan' && (t.endTime || '23:59') < currentHHMM);
    const activeNew = todayList.filter((t) => t.status === 'Plan' && (t.endTime || '23:59') >= currentHHMM);
    const pastOverdue = tasks.filter((t) => t.status === 'Plan' && t.date < todayISO);

    const chartData = [
      { name: 'New / Active', count: activeNew.length, fill: '#3b82f6' },
      { name: 'Completed', count: completed.length, fill: '#10b981' },
      { name: 'Expired', count: expired.length + pastOverdue.length, fill: '#f43f5e' }
    ];

    return {
      todayList,
      activeNew,
      completed,
      expired,
      totalExpired: expired.length + pastOverdue.length,
      chartData
    };
  }, [tasks, todayISO, currentHHMM]);

  return (
    <div className="space-y-6">
      {/* Hero Banner with Live Date & Time */}
      <div style={{ background: gradientCSS }} className="rounded-3xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold mb-2">
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>{formattedDate}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold">Today&apos;s Command Center</h2>
          <p className="text-white/90 text-sm mt-1">
            {taskStats.activeNew.length} new • {taskStats.completed.length} completed • {taskStats.totalExpired} expired tasks
          </p>
        </div>
        <div className="bg-black/20 backdrop-blur-sm rounded-2xl px-5 py-3.5 text-left md:text-right shrink-0">
          <div className="flex items-center md:justify-end gap-1.5 text-xs uppercase tracking-wider text-white/80">
            <Clock className="w-3.5 h-3.5" />
            <span>Live Time</span>
          </div>
          <p className="text-2xl sm:text-3xl font-mono font-bold tracking-tight mt-0.5">{formattedTime}</p>
        </div>
      </div>

      {/* KPI Row: Today Spend, Monthly Spend, New/Completed/Expired Tasks */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Today&apos;s Spend</span>
            <Wallet className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {formatINR(spendStats.todayExpense)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Monthly Spend</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-1">{formatINR(spendStats.monthlyExpense)}</p>
          <p className="text-[11px] text-stone-500 mt-0.5">{spendStats.budgetPct}% of {formatINR(budget)}</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>New / Active</span>
            <Sparkles className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-1 text-blue-600 dark:text-blue-400">
            {taskStats.activeNew.length}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {taskStats.completed.length}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Expired Tasks</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {taskStats.totalExpired}
          </p>
        </div>
      </div>

      {/* Charts Row: 7-Day Spend Bar Chart + Monthly Category Pie + Today Task Status Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Spend Trend */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm">Last 7 Days Spend</h3>
            <Link to="/spend" className="text-xs font-medium hover:underline" style={{ color: gradient?.c1 }}>
              Spend Page →
            </Link>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendStats.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#292524' : '#e7e5e4'} />
                <XAxis dataKey="day" fontSize={11} stroke={darkMode ? '#a8a29e' : '#57534e'} />
                <YAxis fontSize={11} stroke={darkMode ? '#a8a29e' : '#57534e'} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="expense" fill={gradient?.c1} radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Category Breakdown */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm">Monthly Spend by Category</h3>
            <span className="text-xs text-stone-500">{currentMonthPrefix}</span>
          </div>
          <div className="h-56">
            {spendStats.categoryData.length === 0 ? (
              <p className="text-xs text-stone-500 text-center pt-20">No expenses logged this month yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={spendStats.categoryData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                    {spendStats.categoryData.map((c) => <Cell key={c.name} fill={c.color} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatINR(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Today Task Status Chart */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm">Task Status Overview</h3>
            <Link to="/tasks" className="text-xs font-medium hover:underline" style={{ color: gradient?.c1 }}>
              Tasks Page →
            </Link>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskStats.chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#292524' : '#e7e5e4'} />
                <XAxis type="number" allowDecimals={false} fontSize={11} stroke={darkMode ? '#a8a29e' : '#57534e'} />
                <YAxis type="category" dataKey="name" width={85} fontSize={11} stroke={darkMode ? '#a8a29e' : '#57534e'} />
                <Tooltip />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {taskStats.chartData.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Today's Tasks Quick Checklist + Monthly Budget Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ListTodo className="w-5 h-5" style={{ color: gradient?.c1 }} />
              <h3 className="font-bold">Today&apos;s Tasks ({taskStats.todayList.length})</h3>
            </div>
            <Link to="/tasks" className="inline-flex items-center gap-1 text-xs font-semibold hover:underline" style={{ color: gradient?.c1 }}>
              Manage All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {taskStats.todayList.length === 0 ? (
            <p className="text-sm text-stone-500 py-6 text-center">No tasks scheduled for today ({todayISO}).</p>
          ) : (
            <div className="space-y-2.5">
              {taskStats.todayList.map((t) => {
                const isExpired = t.status === 'Plan' && (t.endTime || '23:59') < currentHHMM;
                return (
                  <div key={t.id} className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 flex items-center justify-between gap-3">
                    <button onClick={() => onToggleTask(t)} className="flex items-center gap-3 text-left flex-1 min-w-0">
                      {t.status === 'Done' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                      ) : isExpired ? (
                        <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-blue-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className={'text-sm font-semibold truncate ' + (t.status === 'Done' ? 'line-through text-stone-400' : '')}>
                          {t.name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {t.startTime}–{t.endTime} • {t.health} {t.recurrence && t.recurrence !== 'None' ? '• Repeat: ' + t.recurrence : ''}
                        </p>
                      </div>
                    </button>
                    <span className={'px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ' + (t.status === 'Done' ? 'bg-emerald-100 text-emerald-700' : isExpired ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700')}>
                      {t.status === 'Done' ? 'Completed' : isExpired ? 'Expired' : 'New'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between space-y-4">
          <div>
            <h3 className="font-bold mb-1">Monthly Financial Summary</h3>
            <p className="text-xs text-stone-500">Budget utilization for {currentMonthPrefix}</p>
            <div className="mt-4 h-3 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
              <div style={{ width: spendStats.budgetPct + '%', background: gradientCSS }} className="h-full rounded-full" />
            </div>
            <div className="flex justify-between text-xs mt-2 text-stone-500">
              <span>Spent: <strong className="text-stone-900 dark:text-stone-100">{formatINR(spendStats.monthlyExpense)}</strong></span>
              <span>Budget: <strong>{formatINR(budget)}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-stone-100 dark:border-stone-800">
            <div>
              <p className="text-xs text-stone-500 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-emerald-500" /> Monthly Income</p>
              <p className="text-lg font-bold text-emerald-600">{formatINR(spendStats.monthlyIncome)}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Upcoming Events</p>
              <p className="text-lg font-bold">{events.length} <span className="text-xs font-normal text-stone-400">• {goals.length} goals</span></p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
