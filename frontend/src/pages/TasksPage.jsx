import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  Clock,
  Wallet,
  Repeat,
  Pin,
  PinOff,
  Eye,
  Edit3,
  Copy,
  Trash2,
  X,
  CheckCircle2,
  Circle,
  AlertCircle,
  Flag,
  ListTodo,
  Sparkles
} from 'lucide-react';
import { api } from '../api';

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

const COMMON_TASK_NAMES = [
  'Study',
  'Office',
  'Outing',
  'Outside Dinner/Food',
  'Yoga / Exercise',
  'Family Time',
  'Side Project',
  'Home / Errands',
  'Custom...'
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const PRIORITY_RANK = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1
};

const RECURRENCE_OPTIONS = [
  'None',
  'Daily',
  'Weekdays',
  'Weekend',
  'Weekly',
  'Monthly',
  'Custom Days'
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_TO_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Returns local today date as YYYY-MM-DD
 */
const getTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Returns local current time as HH:MM
 */
const getNowHHMM = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

/**
 * Formats numbers in Indian Rupee style
 */
const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

/**
 * Formats YYYY-MM-DD into a human-friendly label
 */
const formatDateReadable = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

/**
 * Checks if a planned task is expired (past date or past endTime today)
 */
const isTaskExpired = (task) => {
  if (task.status === 'Done') return false;
  const today = getTodayISO();
  if (task.date < today) return true;
  if (task.date === today && task.endTime && task.endTime < getNowHHMM()) return true;
  return false;
};

/**
 * Computes the next occurrence date (YYYY-MM-DD) for a repeating task
 */
const getNextOccurrenceDate = (baseDateISO, recurrence, repeatDays = []) => {
  const [y, m, d] = baseDateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);

  if (recurrence === 'Daily') {
    dt.setDate(dt.getDate() + 1);
  } else if (recurrence === 'Weekly') {
    dt.setDate(dt.getDate() + 7);
  } else if (recurrence === 'Monthly') {
    dt.setMonth(dt.getMonth() + 1);
  } else if (recurrence === 'Weekdays') {
    do {
      dt.setDate(dt.getDate() + 1);
    } while (dt.getDay() === 0 || dt.getDay() === 6);
  } else if (recurrence === 'Weekend') {
    do {
      dt.setDate(dt.getDate() + 1);
    } while (dt.getDay() !== 0 && dt.getDay() !== 6);
  } else if (recurrence === 'Custom Days' && repeatDays.length > 0) {
    for (let i = 1; i <= 7; i++) {
      dt.setDate(dt.getDate() + 1);
      if (repeatDays.includes(JS_DAY_TO_SHORT[dt.getDay()])) break;
    }
  } else {
    dt.setDate(dt.getDate() + 1);
  }

  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
};

// ============================================================================
// MAIN TASKS PAGE COMPONENT
// ============================================================================

export default function TasksPage({
  tasks = [],
  setTasks,
  onRefresh,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  showToast = () => {}
}) {
  const todayISO = getTodayISO();

  // Filters & View State (Default: Today's Tasks)
  const [activeTab, setActiveTab] = useState('All');
  const [showTodayOnly, setShowTodayOnly] = useState(true);
  const [dateFilter, setDateFilter] = useState(todayISO);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('pinned_priority');

  // Modals State
  const [formOpen, setFormOpen] = useState(false);
  const [viewingTask, setViewingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Safe API helpers (works even if api.tasks methods differ)
  const createTaskApi = async (payload) => {
    if (api?.tasks?.create) return api.tasks.create(payload);
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const updateTaskApi = async (id, payload) => {
    if (api?.tasks?.update) return api.tasks.update(id, payload);
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const removeTaskApi = async (id) => {
    if (api?.tasks?.remove) return api.tasks.remove(id);
    if (api?.tasks?.delete) return api.tasks.delete(id);
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // Add / Edit Form State (Default time: whole day 00:00 to 23:59)
  const [editingId, setEditingId] = useState(null);
  const [status, setStatus] = useState('Plan');
  const [presetName, setPresetName] = useState('Study');
  const [customName, setCustomName] = useState('');
  const [date, setDate] = useState(todayISO);
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');
  const [spend, setSpend] = useState('0');
  const [syncToSpend, setSyncToSpend] = useState(true);
  const [priority, setPriority] = useState('Medium');
  const [recurrence, setRecurrence] = useState('None');
  const [repeatDays, setRepeatDays] = useState([]);
  const [isPinned, setIsPinned] = useState(false);
  const [note, setNote] = useState('');

  // Base scope: Today only vs specific date vs All dates
  const scopedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (showTodayOnly && t.date !== todayISO) return false;
      if (!showTodayOnly && dateFilter && t.date !== dateFilter) return false;
      if (q) {
        const matchName = (t.name || '').toLowerCase().includes(q);
        const matchNote = (t.note || '').toLowerCase().includes(q);
        if (!matchName && !matchNote) return false;
      }
      return true;
    });
  }, [tasks, showTodayOnly, dateFilter, todayISO, searchQuery]);

  // Tab counts based on current scope
  const tabCounts = useMemo(() => {
    return {
      All: scopedTasks.length,
      Planned: scopedTasks.filter((t) => t.status === 'Plan' && !isTaskExpired(t)).length,
      Completed: scopedTasks.filter((t) => t.status === 'Done').length,
      Expired: scopedTasks.filter((t) => isTaskExpired(t)).length,
      Repeating: scopedTasks.filter((t) => t.recurrence && t.recurrence !== 'None').length,
      'High Priority': scopedTasks.filter((t) => t.priority === 'High' || t.priority === 'Urgent').length
    };
  }, [scopedTasks]);

  // Filtered & sorted tasks for display
  const visibleTasks = useMemo(() => {
    const filtered = scopedTasks.filter((t) => {
      if (activeTab === 'Planned') return t.status === 'Plan' && !isTaskExpired(t);
      if (activeTab === 'Completed') return t.status === 'Done';
      if (activeTab === 'Expired') return isTaskExpired(t);
      if (activeTab === 'Repeating') return t.recurrence && t.recurrence !== 'None';
      if (activeTab === 'High Priority') return t.priority === 'High' || t.priority === 'Urgent';
      return true;
    });

    return [...filtered].sort((a, b) => {
      // Pinned tasks always stay on top
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      if (sortBy === 'pinned_priority') {
        const pDiff = (PRIORITY_RANK[b.priority] || 2) - (PRIORITY_RANK[a.priority] || 2);
        if (pDiff !== 0) return pDiff;
        return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
      }
      if (sortBy === 'time') {
        return b.date.localeCompare(a.date) || (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
      }
      if (sortBy === 'spend') {
        return (Number(b.spend) || 0) - (Number(a.spend) || 0);
      }
      return 0;
    });
  }, [scopedTasks, activeTab, sortBy]);

  // KPI Metrics for current scope
  const kpis = useMemo(() => {
    const done = scopedTasks.filter((t) => t.status === 'Done').length;
    const expired = scopedTasks.filter((t) => isTaskExpired(t)).length;
    const totalSpend = scopedTasks.reduce((sum, t) => sum + (Number(t.spend) || 0), 0);
    const highUrgent = scopedTasks.filter((t) => t.priority === 'High' || t.priority === 'Urgent').length;
    return { total: scopedTasks.length, done, expired, totalSpend, highUrgent };
  }, [scopedTasks]);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  const openAddModal = () => {
    setFormError('');
    setEditingId(null);
    setStatus('Plan');
    setPresetName('Study');
    setCustomName('');
    setDate(showTodayOnly ? todayISO : dateFilter || todayISO);
    setStartTime('00:00');
    setEndTime('23:59');
    setSpend('0');
    setSyncToSpend(true);
    setPriority('Medium');
    setRecurrence('None');
    setRepeatDays([]);
    setIsPinned(false);
    setNote('');
    setFormOpen(true);
  };

  const openEditModal = (task) => {
    setFormError('');
    setEditingId(task.id);
    setStatus(task.status || 'Plan');
    if (COMMON_TASK_NAMES.includes(task.name) && task.name !== 'Custom...') {
      setPresetName(task.name);
      setCustomName('');
    } else {
      setPresetName('Custom...');
      setCustomName(task.name);
    }
    setDate(task.date);
    setStartTime(task.startTime || '00:00');
    setEndTime(task.endTime || '23:59');
    setSpend(String(task.spend || 0));
    setSyncToSpend(true);
    setPriority(task.priority || 'Medium');
    setRecurrence(task.recurrence || 'None');
    setRepeatDays(Array.isArray(task.repeatDays) ? task.repeatDays : []);
    setIsPinned(Boolean(task.isPinned));
    setNote(task.note || '');
    setFormOpen(true);
  };

  const handleRecurrenceChange = (val) => {
    setRecurrence(val);
    if (val === 'Weekdays') setRepeatDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    else if (val === 'Weekend') setRepeatDays(['Sat', 'Sun']);
    else if (val !== 'Custom Days') setRepeatDays([]);
  };

  const toggleRepeatDay = (day) => {
    setRepeatDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    setFormError('');
    const finalName = presetName === 'Custom...' ? customName.trim() : presetName;
    if (!finalName) {
      setFormError('Please enter a task name.');
      return;
    }

    const payload = {
      name: finalName,
      status,
      date: date || todayISO,
      startTime: startTime || '00:00',
      endTime: endTime || '23:59',
      spend: Math.max(0, Number(spend) || 0),
      priority,
      recurrence,
      repeatDays: recurrence === 'Custom Days' || recurrence === 'Weekdays' || recurrence === 'Weekend' ? repeatDays : [],
      isPinned,
      note: note.trim(),
      syncToSpend: syncToSpend && Number(spend) > 0
    };

    try {
      setSaving(true);
      if (editingId) {
        const updated = await updateTaskApi(editingId, payload);
        if (setTasks) {
          setTasks((prev) => prev.map((t) => (t.id === editingId ? updated : t)));
        }
        showToast(
          payload.syncToSpend
            ? 'Task & Spend Analyzer updated.'
            : 'Task updated.'
        );
      } else {
        const created = await createTaskApi(payload);
        if (setTasks) {
          setTasks((prev) => [created, ...prev]);
        }
        showToast(`Task "${finalName}" created.`);
      }
      setFormOpen(false);
      if (onRefresh) await onRefresh();
    } catch (err) {
      console.error('Save task error:', err);
      setFormError(err.message || 'Failed to save task. Check that your backend server is running.');
      showToast(`Error saving task: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (task) => {
    const nextStatus = task.status === 'Done' ? 'Plan' : 'Done';
    try {
      const updated = await updateTaskApi(task.id, { status: nextStatus });
      if (setTasks) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      }

      // Auto-schedule next occurrence when a repeating task is completed
      if (nextStatus === 'Done' && task.recurrence && task.recurrence !== 'None') {
        const nextDate = getNextOccurrenceDate(task.date, task.recurrence, task.repeatDays);
        const createdNext = await createTaskApi({
          name: task.name,
          status: 'Plan',
          date: nextDate,
          startTime: task.startTime || '00:00',
          endTime: task.endTime || '23:59',
          spend: Number(task.spend) || 0,
          priority: task.priority || 'Medium',
          recurrence: task.recurrence,
          repeatDays: task.repeatDays || [],
          isPinned: Boolean(task.isPinned),
          note: task.note || '',
          syncToSpend: false
        });
        if (setTasks) {
          setTasks((prev) => [createdNext, ...prev]);
        }
        showToast(`Marked Done & scheduled next repeat for ${formatDateReadable(nextDate)}.`);
      } else {
        showToast(nextStatus === 'Done' ? 'Task marked Completed!' : 'Task moved back to Planned.');
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      showToast(`Failed to update status: ${err.message}`);
    }
  };

  const handleTogglePin = async (task) => {
    try {
      const updated = await updateTaskApi(task.id, { isPinned: !task.isPinned });
      if (setTasks) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      }
      showToast(!task.isPinned ? 'Task pinned to top.' : 'Task unpinned.');
      if (onRefresh) await onRefresh();
    } catch (err) {
      showToast(`Failed to toggle pin: ${err.message}`);
    }
  };

  const handleDuplicate = async (task) => {
    try {
      const targetDate =
        task.recurrence && task.recurrence !== 'None'
          ? getNextOccurrenceDate(task.date, task.recurrence, task.repeatDays)
          : task.date;
      const created = await createTaskApi({
        name: task.name,
        status: 'Plan',
        date: targetDate,
        startTime: task.startTime || '00:00',
        endTime: task.endTime || '23:59',
        spend: Number(task.spend) || 0,
        priority: task.priority || 'Medium',
        recurrence: task.recurrence || 'None',
        repeatDays: task.repeatDays || [],
        isPinned: false,
        note: task.note || '',
        syncToSpend: false
      });
      if (setTasks) {
        setTasks((prev) => [created, ...prev]);
      }
      showToast(`Duplicated "${task.name}" for ${formatDateReadable(targetDate)}.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showToast(`Failed to duplicate task: ${err.message}`);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await removeTaskApi(deleteTarget.id);
      if (setTasks) {
        setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      }
      showToast('Task deleted.');
      setDeleteTarget(null);
      if (viewingTask?.id === deleteTarget.id) setViewingTask(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      showToast(`Failed to delete task: ${err.message}`);
    }
  };

  // ============================================================================
  // UI BADGE HELPERS
  // ============================================================================

  const getPriorityBadge = (p) => {
    const styles = {
      Urgent: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      High: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300 border-orange-200 dark:border-orange-800',
      Medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      Low: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300 border-stone-200 dark:border-stone-700'
    };
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${styles[p] || styles.Medium}`}>
        <Flag className="w-3 h-3" /> {p || 'Medium'}
      </span>
    );
  };

  const formatRepeatLabel = (task) => {
    if (!task.recurrence || task.recurrence === 'None') return null;
    if (task.recurrence === 'Custom Days' && task.repeatDays?.length) {
      return `Every ${task.repeatDays.join(', ')}`;
    }
    return task.recurrence;
  };

  const TABS = ['All', 'Planned', 'Completed', 'Expired', 'Repeating', 'High Priority'];

  return (
    <div className="space-y-6">
      {/* ================= KPI SUMMARY BAR ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            {showTodayOnly ? "Today's Tasks" : 'Filtered Tasks'}
          </p>
          <p className="text-2xl font-bold mt-1">
            {kpis.done} <span className="text-sm font-normal text-stone-400">/ {kpis.total} Done</span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">High / Urgent</p>
          <p className="text-2xl font-bold mt-1 text-orange-600 dark:text-orange-400">{kpis.highUrgent}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Expired</p>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">{kpis.expired}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Planned Spend</p>
          <p className="text-2xl font-bold mt-1">{formatINR(kpis.totalSpend)}</p>
        </div>
      </div>

      {/* ================= CONTROLS & TABS ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs space-y-4">
        {/* Top Row: Scope Toggle, Date Picker, Search, Sort, Add Button */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Today vs All Dates Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
              <button
                onClick={() => {
                  setShowTodayOnly(true);
                  setDateFilter(todayISO);
                }}
                style={showTodayOnly ? { background: gradientCSS } : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  showTodayOnly ? 'text-white shadow-xs' : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                Today ({formatDateReadable(todayISO).split(',')[0]})
              </button>
              <button
                onClick={() => {
                  setShowTodayOnly(false);
                  setDateFilter('');
                }}
                style={!showTodayOnly ? { background: gradientCSS } : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  !showTodayOnly ? 'text-white shadow-xs' : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                All Dates
              </button>
            </div>

            {!showTodayOnly && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium"
                />
                {dateFilter && (
                  <button
                    onClick={() => setDateFilter('')}
                    className="text-xs text-stone-500 hover:underline px-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium"
            >
              <option value="pinned_priority">Sort: Priority</option>
              <option value="time">Sort: Time</option>
              <option value="spend">Sort: Spend</option>
            </select>

            <button
              onClick={openAddModal}
              style={{ background: gradientCSS }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: 6 Status Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
          {TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={isActive ? { background: gradientCSS } : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                <span>{tab}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                    isActive ? 'bg-white/25 text-white' : 'bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {tabCounts[tab] || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= TASKS LIST ================= */}
      <div className="space-y-3">
        {visibleTasks.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-10 text-center">
            <ListTodo className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
            <p className="font-semibold">
              {showTodayOnly ? 'No tasks for today in this tab' : 'No matching tasks found'}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Click &quot;Add Task&quot; or switch to &quot;All Dates&quot; to see other tasks.
            </p>
          </div>
        ) : (
          visibleTasks.map((task) => {
            const expired = isTaskExpired(task);
            const repeatLabel = formatRepeatLabel(task);

            return (
              <div
                key={task.id}
                className={`rounded-2xl bg-white dark:bg-stone-900 border p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${
                  task.isPinned
                    ? 'border-amber-300 dark:border-amber-700/70 ring-1 ring-amber-200/60 dark:ring-amber-800/40'
                    : 'border-stone-200 dark:border-stone-800'
                }`}
              >
                {/* Left: Status Checkbox & Info */}
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    onClick={() => handleToggleStatus(task)}
                    className="mt-0.5 shrink-0"
                    title="Toggle Planned / Completed"
                  >
                    {task.status === 'Done' ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : expired ? (
                      <AlertCircle className="w-6 h-6 text-rose-500" />
                    ) : (
                      <Circle className="w-6 h-6 text-stone-300 dark:text-stone-600 hover:text-amber-500" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {task.isPinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      )}
                      <h4
                        className={`font-bold text-base truncate ${
                          task.status === 'Done' ? 'line-through text-stone-400' : ''
                        }`}
                      >
                        {task.name}
                      </h4>

                      {/* Status Badge */}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          task.status === 'Done'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : expired
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {task.status === 'Done' ? 'Completed' : expired ? 'Expired' : 'Planned'}
                      </span>

                      {/* Priority Badge */}
                      {getPriorityBadge(task.priority)}

                      {/* Repeat Badge */}
                      {repeatLabel && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                          <Repeat className="w-3 h-3" /> {repeatLabel}
                        </span>
                      )}
                    </div>

                    {/* Metadata Row */}
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5" /> {formatDateReadable(task.date)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {task.startTime === '00:00' && task.endTime === '23:59'
                          ? 'Whole Day (00:00 – 23:59)'
                          : `${task.startTime} – ${task.endTime}`}
                      </span>
                      {Number(task.spend) > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-stone-800 dark:text-stone-200">
                          <Wallet className="w-3.5 h-3.5 text-emerald-600" /> {formatINR(task.spend)}
                        </span>
                      )}
                    </div>

                    {task.note && (
                      <p className="text-xs text-stone-600 dark:text-stone-400 mt-1.5 line-clamp-2">
                        {task.note}
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: 5 Task Actions (Pin, View, Edit, Duplicate, Delete) */}
                <div className="flex items-center gap-1.5 self-end md:self-center shrink-0">
                  <button
                    onClick={() => handleTogglePin(task)}
                    className={`p-2 rounded-xl border transition-colors ${
                      task.isPinned
                        ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500'
                    }`}
                    title={task.isPinned ? 'Unpin task' : 'Pin task'}
                  >
                    {task.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => setViewingTask(task)}
                    className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                    title="View details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => openEditModal(task)}
                    className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                    title="Edit task"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDuplicate(task)}
                    className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-stone-500 hover:text-indigo-600"
                    title="Duplicate task"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setDeleteTarget(task)}
                    className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-400 hover:text-rose-600"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ================= ADD / EDIT TASK MODAL ================= */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingId ? 'Edit Task' : 'Add New Task'}</h3>
              <button
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              )}

              {/* Plan vs Done + Pin Toggle */}
              <div className="flex items-center gap-2">
                <div className="flex-1 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
                  {['Plan', 'Done'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      style={status === st ? { background: gradientCSS } : undefined}
                      className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                        status === st ? 'text-white shadow-xs' : 'text-stone-500'
                      }`}
                    >
                      {st === 'Plan' ? '📋 Planned' : '✅ Completed'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setIsPinned(!isPinned)}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                    isPinned
                      ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                      : 'border-stone-200 dark:border-stone-700 text-stone-500'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                  {isPinned ? 'Pinned' : 'Pin'}
                </button>
              </div>

              {/* Common Task Name Dropdown */}
              <div>
                <label className="text-xs font-medium text-stone-500 block mb-1">Task Name</label>
                <select
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
                >
                  {COMMON_TASK_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {presetName === 'Custom...' && (
                <div>
                  <label className="text-xs font-medium text-stone-500 block mb-1">Custom Task Name</label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Enter custom task title..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>
              )}

              {/* Priority Selector */}
              <div>
                <label className="text-xs font-medium text-stone-500 block mb-1.5">Priority</label>
                <div className="grid grid-cols-4 gap-2">
                  {PRIORITIES.map((p) => {
                    const active = priority === p;
                    const activeCls =
                      p === 'Urgent'
                        ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                        : p === 'High'
                        ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300'
                        : p === 'Medium'
                        ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                        : 'border-stone-400 bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200';
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                          active ? activeCls : 'border-stone-200 dark:border-stone-700 text-stone-500'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date & Whole-Day / Custom Time */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-stone-500">Date &amp; Time</label>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Whole Day', s: '00:00', e: '23:59' },
                      { label: 'Morning', s: '07:00', e: '11:00' },
                      { label: 'Office', s: '09:00', e: '18:00' },
                      { label: 'Evening', s: '18:00', e: '21:00' }
                    ].map((slot) => (
                      <button
                        key={slot.label}
                        type="button"
                        onClick={() => {
                          setStartTime(slot.s);
                          setEndTime(slot.e);
                        }}
                        className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-[10px] font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700"
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Repeat Schedule */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-stone-500 block">Repeat Schedule</label>
                <select
                  value={recurrence}
                  onChange={(e) => handleRecurrenceChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                >
                  {RECURRENCE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === 'None'
                        ? 'Does not repeat'
                        : opt === 'Weekdays'
                        ? 'Weekdays (Mon – Fri)'
                        : opt === 'Weekend'
                        ? 'Weekend (Sat – Sun)'
                        : opt === 'Custom Days'
                        ? 'Custom Days (Pick Mon–Sun)'
                        : opt}
                    </option>
                  ))}
                </select>

                {/* Day Picker for Custom Days / Weekdays / Weekend */}
                {(recurrence === 'Custom Days' || recurrence === 'Weekdays' || recurrence === 'Weekend') && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {WEEKDAYS.map((day) => {
                      const selected = repeatDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => {
                            if (recurrence !== 'Custom Days') setRecurrence('Custom Days');
                            toggleRepeatDay(day);
                          }}
                          style={selected ? { background: gradientCSS } : undefined}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                            selected
                              ? 'text-white border-transparent shadow-xs'
                              : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Spend Amount & Sync */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-stone-500 block">Spend Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={spend}
                  onChange={(e) => setSpend(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-semibold"
                />
                {Number(spend) > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-stone-600 dark:text-stone-300">
                    <input
                      type="checkbox"
                      checked={syncToSpend}
                      onChange={(e) => setSyncToSpend(e.target.checked)}
                      className="rounded"
                    />
                    <span>
                      {editingId
                        ? `Sync ${formatINR(spend)} with Spend Analyzer`
                        : `Also log ${formatINR(spend)} in Spend Analyzer`}
                    </span>
                  </label>
                )}
              </div>

              {/* Note */}
              <div>
                <label className="text-xs font-medium text-stone-500 block mb-1">Note (Optional)</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add details, links, or checklist notes..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ background: gradientCSS }}
                  className="px-5 py-2 rounded-xl text-white text-sm font-semibold shadow-xs hover:opacity-95 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Task' : 'Save Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW TASK DETAIL MODAL ================= */}
      {viewingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {viewingTask.isPinned && <Pin className="w-4 h-4 text-amber-500 fill-amber-500" />}
                <h3 className="text-lg font-bold">{viewingTask.name}</h3>
              </div>
              <button
                onClick={() => setViewingTask(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                  viewingTask.status === 'Done'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : isTaskExpired(viewingTask)
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                }`}
              >
                {viewingTask.status === 'Done' ? 'Completed' : isTaskExpired(viewingTask) ? 'Expired' : 'Planned'}
              </span>
              {getPriorityBadge(viewingTask.priority)}
              {formatRepeatLabel(viewingTask) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                  <Repeat className="w-3 h-3" /> {formatRepeatLabel(viewingTask)}
                </span>
              )}
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-500">Date</span>
                <span className="font-semibold">{formatDateReadable(viewingTask.date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Time Window</span>
                <span className="font-semibold">
                  {viewingTask.startTime} – {viewingTask.endTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Spend</span>
                <span className="font-semibold">{formatINR(viewingTask.spend)}</span>
              </div>
              <div className="pt-2 border-t border-stone-200 dark:border-stone-700">
                <span className="text-xs text-stone-500 block mb-1">Notes</span>
                <p className="text-sm text-stone-700 dark:text-stone-300 whitespace-pre-line">
                  {viewingTask.note || 'No additional notes.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const t = viewingTask;
                  setViewingTask(null);
                  openEditModal(t);
                }}
                className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Edit
              </button>
              <button
                onClick={() => {
                  handleDuplicate(viewingTask);
                  setViewingTask(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Duplicate
              </button>
              <button
                onClick={() => setViewingTask(null)}
                style={{ background: gradientCSS }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold">Delete Task?</h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
              Are you sure you want to delete <strong>&quot;{deleteTarget.name}&quot;</strong>? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}