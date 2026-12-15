import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  BellOff,
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  Circle,
  Plus,
  ListTodo,
  BookOpen,
  Wallet,
  Target,
  MapPin,
  Repeat,
  Flag,
  Pin,
  Sparkles,
  ArrowRight,
  AlertCircle,
  Heart,
  Cake,
  X,
  Check
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// CONSTANTS & LOCAL DATE HELPERS (Zero UTC Timezone Shift)
// ============================================================================

const MOODS = [
  { id: 'Great', emoji: '😄' },
  { id: 'Calm', emoji: '😌' },
  { id: 'Focused', emoji: '🎯' },
  { id: 'Grateful', emoji: '🙏' },
  { id: 'Tired', emoji: '😴' },
  { id: 'Stressed', emoji: '😣' }
];

const EVENT_CATEGORIES = [
  'Personal',
  'Work',
  'Finance',
  'Health',
  'Birthday',
  'Anniversary',
  'Bill / Renewal',
  'Travel & Holiday',
  'Family',
  'Other'
];

const CATEGORY_COLORS = {
  Personal: '#f59e0b',
  Work: '#3b82f6',
  Finance: '#10b981',
  Health: '#14b8a6',
  Birthday: '#ec4899',
  Anniversary: '#f43f5e',
  'Bill / Renewal': '#ef4444',
  'Travel & Holiday': '#06b6d4',
  Family: '#8b5cf6',
  Other: '#64748b'
};

const PRIORITY_RANK = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1
};

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getNowHHMM = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const getGreetingLabel = () => {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
};

const formatFullTodayBanner = () =>
  new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

const formatDateReadable = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

const getDaysFromToday = (isoDate) => {
  if (!isoDate) return 999;
  const todayStr = getLocalTodayISO();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = String(isoDate).slice(0, 10).split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const eventUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eventUtc - todayUtc) / 86400000);
};

const getNextAnnualMilestone = (isoDate) => {
  if (!isoDate) return null;
  const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let nextYear = now.getFullYear();
  let targetUtc = Date.UTC(nextYear, m - 1, d);
  if (targetUtc < todayUtc) {
    nextYear += 1;
    targetUtc = Date.UTC(nextYear, m - 1, d);
  }
  const daysAway = Math.round((targetUtc - todayUtc) / 86400000);
  return {
    daysAway,
    yearsCount: nextYear - y,
    nextDateISO: `${nextYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  };
};

// ============================================================================
// MAIN TODAY (HOME SCREEN) COMPONENT
// ============================================================================

export default function TodayPage({
  user,
  tasks = [],
  setTasks,
  diary = [],
  setDiary,
  transactions = [],
  events = [],
  setEvents,
  goals = [],
  monthlyBudget = 45000,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  gradientConfig,
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const todayISO = getLocalTodayISO();
  const nowHHMM = getNowHHMM();

  // Notification Filter & Dismissed State
  const [notifyFilter, setNotifyFilter] = useState('all'); // 'all' | 'events' | 'tasks'
  const [dismissedKeys, setDismissedKeys] = useState([]);

  // Quick Add Event Modal / Inline Drawer State
  const [quickEventOpen, setQuickEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayISO);
  const [evTime, setEvTime] = useState('10:00');
  const [evCategory, setEvCategory] = useState('Personal');
  const [evLocation, setEvLocation] = useState('');
  const [evRecurrence, setEvRecurrence] = useState('None');
  const [evReminder, setEvReminder] = useState(true);
  const [savingEvent, setSavingEvent] = useState(false);

  // Quick Add Task Inline Input State
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState('Medium');
  const [savingTask, setSavingTask] = useState(false);

  // Quick Diary Check-in State
  const [quickMood, setQuickMood] = useState('Calm');
  const [quickSubject, setQuickSubject] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [savingDiary, setSavingDiary] = useState(false);

  // ==========================================================================
  // SAFE API HELPERS
  // ==========================================================================

  const authHeaders = () => {
    const token = localStorage.getItem('lifelog_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  };

  const patchTaskApi = async (id, payload) => {
    if (api?.updateTask) return api.updateTask(id, payload);
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const postTaskApi = async (payload) => {
    if (api?.createTask) return api.createTask(payload);
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const postEventApi = async (payload) => {
    if (api?.createEvent) return api.createEvent(payload);
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const patchEventApi = async (id, payload) => {
    if (api?.updateEvent) return api.updateEvent(id, payload);
    const res = await fetch(`/api/events/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // ==========================================================================
  // COMPUTED DATA: TODAY'S NOTIFICATIONS, EVENTS, TASKS, BUDGET & GOALS
  // ==========================================================================

  // 1. Today's Tasks (sorted by Pinned -> Priority -> Start Time)
  const todayTasks = useMemo(() => {
    return [...tasks]
      .filter((t) => t.date === todayISO)
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
        const pDiff = (PRIORITY_RANK[b.priority] || 2) - (PRIORITY_RANK[a.priority] || 2);
        if (pDiff !== 0) return pDiff;
        return String(a.startTime || '00:00').localeCompare(String(b.startTime || '00:00'));
      });
  }, [tasks, todayISO]);

  // 2. Today's Events (all events scheduled on todayISO)
  const todayEvents = useMemo(() => {
    return [...events]
      .filter((ev) => ev.date === todayISO)
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
  }, [events, todayISO]);

  // 3. Next Upcoming Events (strictly after todayISO, sorted chronologically)
  const nextUpcomingEvents = useMemo(() => {
    return [...events]
      .filter((ev) => ev.date > todayISO && ev.status !== 'Completed')
      .sort(
        (a, b) =>
          String(a.date).localeCompare(String(b.date)) ||
          String(a.time || '').localeCompare(String(b.time || ''))
      )
      .slice(0, 6);
  }, [events, todayISO]);

  // 4. Unified "Today's Notify Events & Tasks" Feed
  const todayNotifications = useMemo(() => {
    const items = [];

    // Today's events (prioritizing events with reminder enabled or upcoming status)
    todayEvents.forEach((ev) => {
      const key = `event-${ev.id}`;
      if (dismissedKeys.includes(key)) return;
      if (ev.status === 'Completed') return;
      items.push({
        key,
        kind: 'event',
        id: ev.id,
        title: ev.title,
        timeLabel: ev.time ? `${ev.time}${ev.endTime ? ` – ${ev.endTime}` : ''}` : 'All Day',
        badge: ev.reminder ? 'Reminder Alert' : 'Today Event',
        isReminder: Boolean(ev.reminder),
        category: ev.category || 'Personal',
        location: ev.location || '',
        priority: ev.priority || 'Normal',
        raw: ev
      });
    });

    // Today's pending tasks + any overdue tasks from earlier dates
    const pendingTodayOrOverdueTasks = tasks.filter(
      (t) => t.status !== 'Done' && (t.date === todayISO || t.date < todayISO)
    );

    pendingTodayOrOverdueTasks
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
        return (PRIORITY_RANK[b.priority] || 2) - (PRIORITY_RANK[a.priority] || 2);
      })
      .forEach((t) => {
        const key = `task-${t.id}`;
        if (dismissedKeys.includes(key)) return;
        const isOverdue = t.date < todayISO || (t.date === todayISO && t.endTime && t.endTime < nowHHMM);
        items.push({
          key,
          kind: 'task',
          id: t.id,
          title: t.name,
          timeLabel:
            t.date < todayISO
              ? `Overdue (${formatDateReadable(t.date)})`
              : t.startTime === '00:00' && t.endTime === '23:59'
              ? 'Whole Day'
              : `${t.startTime} – ${t.endTime}`,
          badge: isOverdue ? 'Due / Overdue' : `${t.priority || 'Medium'} Priority`,
          isOverdue,
          priority: t.priority || 'Medium',
          spend: Number(t.spend) || 0,
          raw: t
        });
      });

    return items;
  }, [todayEvents, tasks, todayISO, nowHHMM, dismissedKeys]);

  const filteredNotifications = useMemo(() => {
    if (notifyFilter === 'events') return todayNotifications.filter((n) => n.kind === 'event');
    if (notifyFilter === 'tasks') return todayNotifications.filter((n) => n.kind === 'task');
    return todayNotifications;
  }, [todayNotifications, notifyFilter]);

  // 5. Personal Birthday & Anniversary Milestones (if within 30 days)
  const personalMilestones = useMemo(() => {
    const list = [];
    const bday = getNextAnnualMilestone(user?.dob);
    if (bday && bday.daysAway <= 30) {
      list.push({
        id: 'bday',
        icon: Cake,
        label: `${user?.firstName || 'Your'}'s Birthday`,
        daysAway: bday.daysAway,
        dateISO: bday.nextDateISO,
        color: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/40'
      });
    }
    const anniv = getNextAnnualMilestone(user?.anniversaryDate);
    if (anniv && anniv.daysAway <= 30) {
      list.push({
        id: 'anniv',
        icon: Heart,
        label: `Anniversary (${anniv.yearsCount} yrs)`,
        daysAway: anniv.daysAway,
        dateISO: anniv.nextDateISO,
        color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
      });
    }
    return list;
  }, [user]);

  // 6. Current Month Spend & Budget Stats
  const financeStats = useMemo(() => {
    const monthPrefix = todayISO.slice(0, 7);
    const monthTxns = transactions.filter((t) => String(t.date).startsWith(monthPrefix));
    const income = monthTxns
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const expense = monthTxns
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const budgetPct =
      monthlyBudget > 0 ? Math.min(100, Math.round((expense / monthlyBudget) * 100)) : 0;
    return { income, expense, net: income - expense, budgetPct };
  }, [transactions, todayISO, monthlyBudget]);

  // 7. Active Goals
  const activeGoals = useMemo(() => {
    return goals.filter((g) => g.status !== 'Completed').slice(0, 3);
  }, [goals]);

  // ==========================================================================
  // INTERACTIVE HANDLERS
  // ==========================================================================

  const handleToggleTaskDone = async (task) => {
    const nextStatus = task.status === 'Done' ? 'Plan' : 'Done';
    try {
      const updated = await patchTaskApi(task.id, { status: nextStatus });
      if (setTasks) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      }
      toast(nextStatus === 'Done' ? `Completed "${task.name}"!` : `Reopened "${task.name}".`);
    } catch (err) {
      toast(`Failed to update task: ${err.message}`);
    }
  };

  const handleQuickAddTask = async (e) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    try {
      setSavingTask(true);
      const created = await postTaskApi({
        name: quickTaskTitle.trim(),
        status: 'Plan',
        date: todayISO,
        startTime: '00:00',
        endTime: '23:59',
        spend: 0,
        priority: quickTaskPriority,
        recurrence: 'None'
      });
      if (setTasks) {
        setTasks((prev) => [created, ...prev]);
      }
      setQuickTaskTitle('');
      toast(`Added "${created.name}" to today's tasks!`);
    } catch (err) {
      toast(`Failed to add task: ${err.message}`);
    } finally {
      setSavingTask(false);
    }
  };

  const handleQuickAddEvent = async (e) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    try {
      setSavingEvent(true);
      const created = await postEventApi({
        title: evTitle.trim(),
        date: evDate || todayISO,
        time: evTime || '10:00',
        endTime: '11:00',
        category: evCategory,
        location: evLocation.trim(),
        priority: 'Normal',
        recurrence: evRecurrence,
        reminder: evReminder,
        reminderMinutes: 60
      });
      if (setEvents) {
        setEvents((prev) => [...prev, created]);
      }
      setEvTitle('');
      setEvLocation('');
      setQuickEventOpen(false);
      toast(
        created.date === todayISO
          ? `Added "${created.title}" to Today's Events & Notifications!`
          : `Scheduled "${created.title}" for ${formatDateReadable(created.date)}!`
      );
    } catch (err) {
      toast(`Failed to add event: ${err.message}`);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleEventComplete = async (ev) => {
    const nextStatus = ev.status === 'Completed' ? 'Upcoming' : 'Completed';
    try {
      const updated = await patchEventApi(ev.id, { status: nextStatus });
      if (setEvents) {
        setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
      }
      toast(
        nextStatus === 'Completed'
          ? `Event "${ev.title}" marked completed.`
          : `Event "${ev.title}" reopened.`
      );
    } catch (err) {
      toast(`Failed to update event: ${err.message}`);
    }
  };

  const handleToggleEventReminder = async (ev) => {
    try {
      const updated = await patchEventApi(ev.id, { reminder: !ev.reminder });
      if (setEvents) {
        setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
      }
      toast(!ev.reminder ? 'Event notification enabled.' : 'Event notification muted.');
    } catch (err) {
      toast(`Failed to toggle reminder: ${err.message}`);
    }
  };

  const handleQuickDiarySave = async (e) => {
    e.preventDefault();
    if (!quickNote.trim()) return;

    try {
      setSavingDiary(true);
      const existingToday = diary.find((d) => d.date === todayISO);

      if (existingToday && api?.updateDiary) {
        const updated = await api.updateDiary(existingToday.id, {
          mood: quickMood,
          content: `${existingToday.content}<p><strong>[Quick Note]:</strong> ${quickNote.trim()}</p>`,
          isLocked: true,
          editReason: 'Quick check-in appended from Home screen'
        });
        if (setDiary) {
          setDiary((prev) => prev.map((d) => (d.id === existingToday.id ? updated : d)));
        }
        toast("Appended quick note to today's diary page!");
      } else if (api?.createDiary) {
        const created = await api.createDiary({
          date: todayISO,
          subject: quickSubject.trim() || `Daily Check-in (${formatDateReadable(todayISO)})`,
          title: quickSubject.trim() || `Daily Check-in (${formatDateReadable(todayISO)})`,
          mood: quickMood,
          tags: ['quick-checkin'],
          content: `<p>${quickNote.trim()}</p>`,
          shouldNotDone: 'Logged via Home quick check-in',
          missedTodo: 'Review full checklist in Daily Diary',
          isLocked: true
        });
        if (setDiary) {
          setDiary((prev) => [created, ...prev]);
        }
        toast("Saved today's diary check-in!");
      }

      setQuickNote('');
      setQuickSubject('');
    } catch (err) {
      toast(`Failed to save diary check-in: ${err.message}`);
    } finally {
      setSavingDiary(false);
    }
  };

  const dismissNotification = (key) => {
    setDismissedKeys((prev) => [...prev, key]);
  };

  const getCountdownBadge = (isoDate) => {
    const diff = getDaysFromToday(isoDate);
    if (diff === 0) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
          Today
        </span>
      );
    }
    if (diff === 1) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
          Tomorrow
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300">
        In {diff} days
      </span>
    );
  };

  const doneTodayCount = todayTasks.filter((t) => t.status === 'Done').length;
  const notifiedEventsCount = todayEvents.filter((e) => e.status !== 'Completed').length;
  const pendingTasksCount = todayNotifications.filter((n) => n.kind === 'task').length;

  return (
    <div className="space-y-6">
      {/* ================= 1. DYNAMIC GREETING BANNER + QUICK ACTIONS ================= */}
      <div
        style={{ background: gradientCSS }}
        className="rounded-3xl p-6 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="space-y-1.5">
          <p className="text-white/85 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            {formatFullTodayBanner()}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {getGreetingLabel()}, {user?.firstName || 'Friend'}!
          </h2>
          <p className="text-white/90 text-xs sm:text-sm max-w-2xl leading-relaxed">
            You have{' '}
            <span className="font-bold underline decoration-white/50">
              {notifiedEventsCount} event{notifiedEventsCount === 1 ? '' : 's'}
            </span>{' '}
            today,{' '}
            <span className="font-bold underline decoration-white/50">
              {nextUpcomingEvents.length} upcoming event{nextUpcomingEvents.length === 1 ? '' : 's'}
            </span>
            , and{' '}
            <span className="font-bold underline decoration-white/50">
              {todayTasks.filter((t) => t.status !== 'Done').length} pending task
              {todayTasks.filter((t) => t.status !== 'Done').length === 1 ? '' : 's'}
            </span>{' '}
            scheduled for today.
          </p>
        </div>

        {/* Quick Action Buttons on Home Screen */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEvDate(todayISO);
              setQuickEventOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white text-stone-900 text-xs sm:text-sm font-bold shadow-sm hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Event</span>
          </button>

          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-xs border border-white/25 text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            <ListTodo className="w-4 h-4" />
            <span>All Tasks</span>
          </Link>
        </div>
      </div>

      {/* ================= 2. TODAY'S NOTIFY EVENTS & TASKS CENTER ================= */}
      <section className="rounded-2xl bg-white dark:bg-stone-900 border border-amber-200/80 dark:border-amber-800/50 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              style={{ background: gradientCSS }}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
            >
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base">Today&apos;s Notifications &amp; Due Alerts</h3>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-bold">
                  {todayNotifications.length}
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Active event reminders and due/priority tasks requiring your attention today.
              </p>
            </div>
          </div>

          {/* Filter Pills + Restore Dismissed */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${todayNotifications.length})` },
              { id: 'events', label: `Notify Events (${notifiedEventsCount})` },
              { id: 'tasks', label: `Due Tasks (${pendingTasksCount})` }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setNotifyFilter(pill.id)}
                style={notifyFilter === pill.id ? { background: gradientCSS } : undefined}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  notifyFilter === pill.id
                    ? 'text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {pill.label}
              </button>
            ))}

            {dismissedKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setDismissedKeys([])}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
              >
                Restore ({dismissedKeys.length})
              </button>
            )}
          </div>
        </div>

        {/* Notification Items Grid */}
        {filteredNotifications.length === 0 ? (
          <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-100 dark:border-stone-800 p-6 text-center">
            <Sparkles className="w-7 h-7 text-emerald-500 mx-auto mb-1.5" />
            <p className="text-sm font-semibold">All caught up for today!</p>
            <p className="text-xs text-stone-500 mt-0.5">
              No pending event notifications or overdue tasks right now.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredNotifications.map((item) => {
              const isEvent = item.kind === 'event';
              return (
                <div
                  key={item.key}
                  className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 transition-all ${
                    isEvent
                      ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/60'
                      : item.isOverdue
                      ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/60'
                      : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200/80 dark:border-stone-700/70'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {isEvent ? (
                      <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                        <Bell className="w-4 h-4" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleTaskDone(item.raw)}
                        className="mt-1 shrink-0 text-stone-400 hover:text-emerald-600"
                        title="Mark task done"
                      >
                        <Circle className="w-5 h-5" />
                      </button>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            isEvent
                              ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                              : item.isOverdue
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                              : 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300'
                          }`}
                        >
                          {isEvent ? 'Event Notify' : 'Task Alert'}
                        </span>
                        <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                          {item.badge}
                        </span>
                      </div>

                      <p className="text-sm font-bold truncate mt-1">{item.title}</p>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-500 dark:text-stone-400 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {item.timeLabel}
                        </span>
                        {isEvent && item.category && <span>• {item.category}</span>}
                        {isEvent && item.location && (
                          <span className="inline-flex items-center gap-1">
                            • <MapPin className="w-3 h-3 text-rose-500" /> {item.location}
                          </span>
                        )}
                        {!isEvent && item.spend > 0 && (
                          <span className="font-semibold text-stone-700 dark:text-stone-200">
                            • {formatINR(item.spend)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Action & Dismiss */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        isEvent
                          ? handleToggleEventComplete(item.raw)
                          : handleToggleTaskDone(item.raw)
                      }
                      className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      title={isEvent ? 'Mark event completed' : 'Mark task completed'}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissNotification(item.key)}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                      title="Dismiss alert"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ================= 3. QUICK KPI STRIP ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Today&apos;s Tasks
          </p>
          <p className="text-2xl font-bold mt-1">
            {doneTodayCount}{' '}
            <span className="text-sm font-normal text-stone-400">/ {todayTasks.length} Done</span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Today / Next Events
          </p>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {todayEvents.length}{' '}
            <span className="text-sm font-normal text-stone-400">
              Today • {nextUpcomingEvents.length} Next
            </span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Monthly Spend
          </p>
          <p className="text-2xl font-bold mt-1">
            {formatINR(financeStats.expense)}{' '}
            <span className="text-xs font-semibold text-stone-400">
              ({financeStats.budgetPct}%)
            </span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Active Year Goals
          </p>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {activeGoals.length}
          </p>
        </div>
      </div>

      {/* ================= 4. MAIN BENTO: TODAY & UPCOMING EVENTS + TODAY'S TASKS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT (6 Cols): TODAY'S EVENTS & NEXT UPCOMING EVENTS */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5" style={{ color: gradientConfig?.c1 || '#f59e0b' }} />
                <h3 className="font-bold text-base">Today &amp; Next Upcoming Events</h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEvDate(todayISO);
                    setQuickEventOpen((prev) => !prev);
                  }}
                  style={{ background: gradientCSS }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Quick Event</span>
                </button>
                <Link
                  to="/events"
                  className="text-xs font-semibold hover:underline inline-flex items-center gap-0.5"
                  style={{ color: gradientConfig?.c1 || '#f59e0b' }}
                >
                  Store <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Inline Quick Add Event Form (Toggled on Home Screen) */}
            {quickEventOpen && (
              <form
                onSubmit={handleQuickAddEvent}
                className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Schedule Today or Upcoming Event
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickEventOpen(false)}
                    className="text-stone-400 hover:text-stone-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event title (e.g. Client Call, Dentist, Birthday)"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                />

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  />
                  <input
                    type="time"
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  />
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value)}
                    className="col-span-2 sm:col-span-1 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={evLocation}
                    onChange={(e) => setEvLocation(e.target.value)}
                    placeholder="Location / Link (optional)"
                    className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  />
                  <select
                    value={evRecurrence}
                    onChange={(e) => setEvRecurrence(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  >
                    {['None', 'Daily', 'Weekdays', 'Weekly', 'Monthly', 'Yearly'].map((r) => (
                      <option key={r} value={r}>
                        Repeat: {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evReminder}
                      onChange={(e) => setEvReminder(e.target.checked)}
                      className="rounded"
                    />
                    <span>Notify on Event Day</span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingEvent}
                    style={{ background: gradientCSS }}
                    className="px-4 py-1.5 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95 disabled:opacity-50"
                  >
                    {savingEvent ? 'Saving...' : 'Save Event'}
                  </button>
                </div>
              </form>
            )}

            {/* Personal Milestones (Upcoming Birthday / Anniversary within 30 days) */}
            {personalMilestones.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {personalMilestones.map((m) => {
                  const Icon = m.icon;
                  return (
                    <div
                      key={m.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold ${m.color}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>
                        {m.label}:{' '}
                        {m.daysAway === 0
                          ? 'Today!'
                          : m.daysAway === 1
                          ? 'Tomorrow'
                          : `In ${m.daysAway} days`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Sub-section A: Today's Events */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Today&apos;s Events ({todayEvents.length})
              </p>

              {todayEvents.length === 0 ? (
                <p className="text-xs text-stone-500 py-2.5 px-3 rounded-xl bg-stone-50 dark:bg-stone-800/50">
                  No events scheduled specifically for today.
                </p>
              ) : (
                <div className="space-y-2">
                  {todayEvents.map((ev) => {
                    const isCompleted = ev.status === 'Completed';
                    return (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handleToggleEventComplete(ev)}
                            className="mt-0.5 shrink-0"
                            title={isCompleted ? 'Reopen event' : 'Mark event completed'}
                          >
                            {isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Circle className="w-4 h-4 text-amber-600" />
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: CATEGORY_COLORS[ev.category] || '#f59e0b'
                                }}
                              />
                              <p
                                className={`text-sm font-bold truncate ${
                                  isCompleted ? 'line-through text-stone-400' : ''
                                }`}
                              >
                                {ev.title}
                              </p>
                              {getCountdownBadge(ev.date)}
                            </div>
                            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                              {ev.time} • {ev.category}
                              {ev.location ? ` • ${ev.location}` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleEventReminder(ev)}
                          className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-stone-800 text-stone-500 shrink-0"
                          title={ev.reminder ? 'Mute notification' : 'Enable notification'}
                        >
                          {ev.reminder ? (
                            <Bell className="w-4 h-4 text-amber-500" />
                          ) : (
                            <BellOff className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sub-section B: Next Upcoming Events */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Next Upcoming Events ({nextUpcomingEvents.length})
              </p>

              {nextUpcomingEvents.length === 0 ? (
                <p className="text-xs text-stone-500 py-3 px-3 rounded-xl bg-stone-50 dark:bg-stone-800/50">
                  No upcoming events scheduled yet. Click &quot;Quick Event&quot; above to add one.
                </p>
              ) : (
                <div className="space-y-2">
                  {nextUpcomingEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: CATEGORY_COLORS[ev.category] || '#64748b'
                            }}
                          />
                          <p className="text-sm font-semibold truncate">{ev.title}</p>
                          {getCountdownBadge(ev.date)}
                          {ev.recurrence && ev.recurrence !== 'None' && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                              <Repeat className="w-2.5 h-2.5" /> {ev.recurrence}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                          {formatDateReadable(ev.date)} • {ev.time} • {ev.category}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleEventReminder(ev)}
                        className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-500 shrink-0"
                        title={ev.reminder ? 'Reminder ON' : 'Reminder OFF'}
                      >
                        {ev.reminder ? (
                          <Bell className="w-4 h-4 text-amber-500" />
                        ) : (
                          <BellOff className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT (6 Cols): TODAY'S TASKS CHECKLIST + QUICK ADD TASK */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListTodo className="w-5 h-5" style={{ color: gradientConfig?.c1 || '#f59e0b' }} />
                <h3 className="font-bold text-base">Today&apos;s Tasks &amp; Plan</h3>
              </div>
              <Link
                to="/tasks"
                className="text-xs font-semibold hover:underline inline-flex items-center gap-0.5"
                style={{ color: gradientConfig?.c1 || '#f59e0b' }}
              >
                Manage All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Quick Add Task Bar */}
            <form onSubmit={handleQuickAddTask} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="+ Add a quick task for today..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none"
              />
              <div className="flex gap-2">
                <select
                  value={quickTaskPriority}
                  onChange={(e) => setQuickTaskPriority(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
                <button
                  type="submit"
                  disabled={savingTask || !quickTaskTitle.trim()}
                  style={{ background: gradientCSS }}
                  className="px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95 disabled:opacity-40 shrink-0"
                >
                  {savingTask ? 'Adding...' : 'Add'}
                </button>
              </div>
            </form>

            {/* Today's Tasks List */}
            {todayTasks.length === 0 ? (
              <div className="py-10 text-center text-sm text-stone-500">
                No tasks planned for today yet. Add one above!
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {todayTasks.map((task) => {
                  const isOverdue =
                    task.status !== 'Done' && task.endTime && task.endTime < nowHHMM;
                  return (
                    <div
                      key={task.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                        task.isPinned
                          ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200/80 dark:border-amber-800/50'
                          : 'bg-stone-50 dark:bg-stone-800/60 border-stone-100 dark:border-stone-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTaskDone(task)}
                        className="flex items-start gap-3 text-left min-w-0 flex-1"
                      >
                        {task.status === 'Done' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : isOverdue ? (
                          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-stone-400 hover:text-amber-500 shrink-0 mt-0.5" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {task.isPinned && (
                              <Pin className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                            )}
                            <p
                              className={`text-sm font-semibold truncate ${
                                task.status === 'Done' ? 'line-through text-stone-400' : ''
                              }`}
                            >
                              {task.name}
                            </p>
                          </div>

                          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                            {task.startTime === '00:00' && task.endTime === '23:59'
                              ? 'Whole Day'
                              : `${task.startTime} – ${task.endTime}`}
                            {Number(task.spend) > 0 ? ` • ${formatINR(task.spend)}` : ''}
                            {task.recurrence && task.recurrence !== 'None'
                              ? ` • ${task.recurrence}`
                              : ''}
                          </p>
                        </div>
                      </button>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                          task.priority === 'Urgent'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                            : task.priority === 'High'
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                            : task.priority === 'Medium'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                            : 'bg-stone-200 text-stone-600 dark:bg-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <Flag className="w-2.5 h-2.5" />
                        {task.priority || 'Medium'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 5. BOTTOM ROW: QUICK DIARY CHECK-IN, BUDGET & YEAR PLANNER ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Quick Daily Diary Check-in (6 Cols) */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-600" />
              <h3 className="font-bold text-base">Quick Diary Check-in</h3>
            </div>
            <Link
              to="/diary"
              className="text-xs font-semibold hover:underline inline-flex items-center gap-0.5"
              style={{ color: gradientConfig?.c1 || '#f59e0b' }}
            >
              Open Full Diary <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <form onSubmit={handleQuickDiarySave} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setQuickMood(m.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-medium flex items-center gap-1 border transition-all ${
                    quickMood === m.id
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200 ring-1 ring-amber-500'
                      : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <span>{m.emoji}</span>
                  <span>{m.id}</span>
                </button>
              ))}
            </div>

            {!diary.some((d) => d.date === todayISO) && (
              <input
                type="text"
                value={quickSubject}
                onChange={(e) => setQuickSubject(e.target.value)}
                placeholder="Today's diary subject (optional)..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-xs sm:text-sm focus:outline-none"
              />
            )}

            <textarea
              rows={2}
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Write a quick reflection, win, or note for today's diary..."
              className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 px-3.5 py-2 text-xs sm:text-sm focus:outline-none"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDiary || !quickNote.trim()}
                style={{ background: gradientCSS }}
                className="px-4 py-2 rounded-xl disabled:opacity-40 text-white text-xs font-semibold transition-opacity hover:opacity-95"
              >
                {savingDiary ? 'Saving...' : 'Save to Diary'}
              </button>
            </div>
          </form>
        </div>

        {/* Monthly Budget Snapshot (3 Cols) */}
        <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base">Budget</h3>
              </div>
              <Link
                to="/spend"
                className="text-xs font-semibold hover:underline"
                style={{ color: gradientConfig?.c1 || '#f59e0b' }}
              >
                Analyze →
              </Link>
            </div>

            <p className="text-2xl font-bold">{formatINR(financeStats.expense)}</p>
            <p className="text-xs text-stone-500 mt-0.5">
              of {formatINR(monthlyBudget)} monthly limit
            </p>

            <div className="mt-4 h-2.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
              <div
                style={{ width: `${financeStats.budgetPct}%`, background: gradientCSS }}
                className="h-full rounded-full transition-all duration-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-xs">
            <div>
              <span className="text-stone-500 block">Income</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {formatINR(financeStats.income)}
              </span>
            </div>
            <div>
              <span className="text-stone-500 block">Net Saved</span>
              <span className="font-bold">{formatINR(financeStats.net)}</span>
            </div>
          </div>
        </div>

        {/* Active Year Planner Goals (3 Cols) */}
        <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-rose-600" />
                <h3 className="font-bold text-base">Focus Goals</h3>
              </div>
              <Link
                to="/planner"
                className="text-xs font-semibold hover:underline"
                style={{ color: gradientConfig?.c1 || '#f59e0b' }}
              >
                Planner →
              </Link>
            </div>

            {activeGoals.length === 0 ? (
              <p className="text-xs text-stone-500 py-4">No active planner goals yet.</p>
            ) : (
              <div className="space-y-3">
                {activeGoals.map((g) => (
                  <div key={g.id}>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span className="truncate pr-2">{g.title}</span>
                      <span className="shrink-0 font-bold">{g.progress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        style={{ width: `${g.progress}%`, background: gradientCSS }}
                        className="h-full rounded-full"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}