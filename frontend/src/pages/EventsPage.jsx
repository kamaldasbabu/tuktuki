import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Repeat,
  Bell,
  BellOff,
  Edit3,
  Eye,
  Copy,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Flag,
  Sparkles,
  ListTodo
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// CONSTANTS & HELPERS (Aligned with Task Repeater Model)
// ============================================================================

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

const PRIORITIES = ['Normal', 'Important', 'Critical'];

const RECURRENCE_OPTIONS = [
  'None',
  'Daily',
  'Weekdays',
  'Weekend',
  'Weekly',
  'Monthly',
  'Yearly',
  'Custom Days'
];

const REMINDER_OPTIONS = [
  { value: 0, label: 'At time of event' },
  { value: 15, label: '15 mins before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: 10080, label: '1 week before' }
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_TO_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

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

/**
 * Computes day difference from local today (0 = Today, 1 = Tomorrow, < 0 = Past)
 */
const getDaysFromToday = (isoDate) => {
  const todayStr = getLocalTodayISO();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = String(isoDate).slice(0, 10).split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const eventUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eventUtc - todayUtc) / 86400000);
};

/**
 * Computes the next occurrence date (YYYY-MM-DD) for a repeating event
 * (Matches the Task repeater engine)
 */
const getNextOccurrenceDate = (baseDateISO, recurrence, repeatDays = []) => {
  const [y, m, d] = String(baseDateISO).slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1, d);

  if (recurrence === 'Daily') {
    dt.setDate(dt.getDate() + 1);
  } else if (recurrence === 'Weekly') {
    dt.setDate(dt.getDate() + 7);
  } else if (recurrence === 'Monthly') {
    dt.setMonth(dt.getMonth() + 1);
  } else if (recurrence === 'Yearly') {
    dt.setFullYear(dt.getFullYear() + 1);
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
// MAIN EVENTS STORE PAGE COMPONENT
// ============================================================================

export default function EventsPage({
  events = [],
  setEvents,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  gradientConfig,
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const todayISO = getLocalTodayISO();
  const [initY, initM] = todayISO.split('-').map(Number);

  // Calendar Navigation & Filter State
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM - 1); // 0-indexed
  const [selectedDateFilter, setSelectedDateFilter] = useState('');
  const [activeTab, setActiveTab] = useState('Upcoming');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewingEvent, setViewingEvent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  // Event Form Fields
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO);
  const [time, setTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [category, setCategory] = useState('Personal');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [recurrence, setRecurrence] = useState('None');
  const [repeatDays, setRepeatDays] = useState([]);
  const [reminder, setReminder] = useState(true);
  const [reminderMinutes, setReminderMinutes] = useState(60);
  const [note, setNote] = useState('');
  const [syncToTask, setSyncToTask] = useState(false);

  // ==========================================================================
  // SAFE API HELPERS
  // ==========================================================================

  const createEventApi = async (payload) => {
    if (api?.createEvent) return api.createEvent(payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const updateEventApi = async (id, payload) => {
    if (api?.updateEvent) return api.updateEvent(id, payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/events/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const deleteEventApi = async (id) => {
    if (api?.deleteEvent) return api.deleteEvent(id);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/events/${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // ==========================================================================
  // CALENDAR GRID & AGGREGATIONS
  // ==========================================================================

  const viewMonthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });

  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      const dayEvents = events.filter((ev) => ev.date === iso);
      cells.push({ day: d, iso, dayEvents });
    }
    return cells;
  }, [viewYear, viewMonth, events]);

  const changeMonth = (delta) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  const jumpToToday = () => {
    setViewYear(initY);
    setViewMonth(initM - 1);
    setSelectedDateFilter('');
  };

  // KPIs & Tab Counts
  const kpis = useMemo(() => {
    const upcoming = events.filter((e) => e.status !== 'Completed' && e.date >= todayISO).length;
    const next7Days = events.filter((e) => {
      if (e.status === 'Completed') return false;
      const diff = getDaysFromToday(e.date);
      return diff >= 0 && diff <= 7;
    }).length;
    const repeating = events.filter((e) => e.recurrence && e.recurrence !== 'None').length;
    const remindersOn = events.filter((e) => e.reminder && e.status !== 'Completed').length;
    return { upcoming, next7Days, repeating, remindersOn };
  }, [events, todayISO]);

  const tabCounts = useMemo(() => {
    return {
      Upcoming: events.filter((e) => e.status !== 'Completed' && e.date >= todayISO).length,
      Today: events.filter((e) => e.date === todayISO).length,
      'This Month': events.filter((e) => String(e.date).startsWith(viewMonthPrefix)).length,
      Repeating: events.filter((e) => e.recurrence && e.recurrence !== 'None').length,
      Completed: events.filter((e) => e.status === 'Completed').length,
      All: events.length
    };
  }, [events, todayISO, viewMonthPrefix]);

  // Visible Filtered Events
  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...events]
      .filter((ev) => {
        if (selectedDateFilter && ev.date !== selectedDateFilter) return false;
        if (!selectedDateFilter) {
          if (activeTab === 'Upcoming' && (ev.status === 'Completed' || ev.date < todayISO))
            return false;
          if (activeTab === 'Today' && ev.date !== todayISO) return false;
          if (activeTab === 'This Month' && !String(ev.date).startsWith(viewMonthPrefix))
            return false;
          if (activeTab === 'Repeating' && (!ev.recurrence || ev.recurrence === 'None'))
            return false;
          if (activeTab === 'Completed' && ev.status !== 'Completed') return false;
        }
        if (categoryFilter !== 'All' && ev.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          (ev.title || '').toLowerCase().includes(q) ||
          (ev.location || '').toLowerCase().includes(q) ||
          (ev.note || '').toLowerCase().includes(q) ||
          (ev.category || '').toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          String(a.date).localeCompare(String(b.date)) ||
          String(a.time || '').localeCompare(String(b.time || ''))
      );
  }, [
    events,
    selectedDateFilter,
    activeTab,
    todayISO,
    viewMonthPrefix,
    categoryFilter,
    searchQuery
  ]);

  // ==========================================================================
  // FORM & ACTION HANDLERS
  // ==========================================================================

  const openNewModal = (prefillDate) => {
    setEditingId(null);
    setTitle('');
    setDate(prefillDate || selectedDateFilter || todayISO);
    setTime('10:00');
    setEndTime('11:00');
    setCategory('Personal');
    setLocation('');
    setPriority('Normal');
    setRecurrence('None');
    setRepeatDays([]);
    setReminder(true);
    setReminderMinutes(60);
    setNote('');
    setSyncToTask(false);
    setFormOpen(true);
  };

  const openEditModal = (ev) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDate(ev.date || todayISO);
    setTime(ev.time || '10:00');
    setEndTime(ev.endTime || '11:00');
    setCategory(ev.category || 'Personal');
    setLocation(ev.location || '');
    setPriority(ev.priority || 'Normal');
    setRecurrence(ev.recurrence || 'None');
    setRepeatDays(Array.isArray(ev.repeatDays) ? ev.repeatDays : []);
    setReminder(Boolean(ev.reminder));
    setReminderMinutes(Number(ev.reminderMinutes ?? 60));
    setNote(ev.note || '');
    setSyncToTask(false);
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

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast('Event title is required.');
      return;
    }

    const payload = {
      title: title.trim(),
      date: date || todayISO,
      time: time || '10:00',
      endTime: endTime || '11:00',
      category,
      location: location.trim(),
      priority,
      recurrence,
      repeatDays:
        recurrence === 'Custom Days' || recurrence === 'Weekdays' || recurrence === 'Weekend'
          ? repeatDays
          : [],
      reminder,
      reminderMinutes: Number(reminderMinutes),
      note: note.trim(),
      syncToTask: !editingId && syncToTask
    };

    try {
      setSaving(true);
      if (editingId) {
        const updated = await updateEventApi(editingId, payload);
        setEvents((prev) => prev.map((ev) => (ev.id === editingId ? updated : ev)));
        toast('Event updated.');
      } else {
        const created = await createEventApi(payload);
        setEvents((prev) => [...prev, created]);
        toast(
          payload.syncToTask
            ? `Scheduled "${created.title}" & added to Tasks!`
            : `Scheduled "${created.title}".`
        );
      }
      setFormOpen(false);
    } catch (err) {
      toast(`Failed to save event: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCompleted = async (ev) => {
    const nextStatus = ev.status === 'Completed' ? 'Upcoming' : 'Completed';
    try {
      const updated = await updateEventApi(ev.id, { status: nextStatus });
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));

      // Auto-schedule next occurrence for repeating events (same as Task model!)
      if (nextStatus === 'Completed' && ev.recurrence && ev.recurrence !== 'None') {
        const nextDate = getNextOccurrenceDate(ev.date, ev.recurrence, ev.repeatDays);
        const createdNext = await createEventApi({
          title: ev.title,
          date: nextDate,
          time: ev.time || '10:00',
          endTime: ev.endTime || '11:00',
          category: ev.category || 'Personal',
          location: ev.location || '',
          priority: ev.priority || 'Normal',
          recurrence: ev.recurrence,
          repeatDays: ev.repeatDays || [],
          reminder: Boolean(ev.reminder),
          reminderMinutes: Number(ev.reminderMinutes ?? 60),
          status: 'Upcoming',
          note: ev.note || ''
        });
        setEvents((prev) => [...prev, createdNext]);
        toast(`Completed & scheduled next repeat for ${formatDateReadable(nextDate)}.`);
      } else {
        toast(nextStatus === 'Completed' ? 'Event marked Completed.' : 'Event reopened.');
      }
    } catch (err) {
      toast(`Status update failed: ${err.message}`);
    }
  };

  const handleToggleReminder = async (ev) => {
    try {
      const updated = await updateEventApi(ev.id, { reminder: !ev.reminder });
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
      toast(!ev.reminder ? 'Reminder enabled.' : 'Reminder muted.');
    } catch (err) {
      toast(`Failed to update reminder: ${err.message}`);
    }
  };

  const handleDuplicate = async (ev) => {
    try {
      const nextDate =
        ev.recurrence && ev.recurrence !== 'None'
          ? getNextOccurrenceDate(ev.date, ev.recurrence, ev.repeatDays)
          : ev.date;
      const created = await createEventApi({
        title: ev.title,
        date: nextDate,
        time: ev.time || '10:00',
        endTime: ev.endTime || '11:00',
        category: ev.category || 'Personal',
        location: ev.location || '',
        priority: ev.priority || 'Normal',
        recurrence: ev.recurrence || 'None',
        repeatDays: ev.repeatDays || [],
        reminder: Boolean(ev.reminder),
        reminderMinutes: Number(ev.reminderMinutes ?? 60),
        status: 'Upcoming',
        note: ev.note || ''
      });
      setEvents((prev) => [...prev, created]);
      toast(`Duplicated "${ev.title}" for ${formatDateReadable(nextDate)}.`);
    } catch (err) {
      toast(`Duplicate failed: ${err.message}`);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteEventApi(deleteTarget.id);
      setEvents((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      if (viewingEvent?.id === deleteTarget.id) setViewingEvent(null);
      setDeleteTarget(null);
      toast('Event deleted.');
    } catch (err) {
      toast(`Delete failed: ${err.message}`);
    }
  };

  // ==========================================================================
  // BADGE HELPERS
  // ==========================================================================

  const getCountdownBadge = (ev) => {
    if (ev.status === 'Completed') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          Completed
        </span>
      );
    }
    const diff = getDaysFromToday(ev.date);
    if (diff === 0) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
          Today!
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
    if (diff > 1) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300">
          In {diff} days
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
        {Math.abs(diff)}d ago
      </span>
    );
  };

  const formatRepeatLabel = (ev) => {
    if (!ev.recurrence || ev.recurrence === 'None') return null;
    if (ev.recurrence === 'Custom Days' && ev.repeatDays?.length) {
      return `Every ${ev.repeatDays.join(', ')}`;
    }
    return ev.recurrence;
  };

  const TABS = ['Upcoming', 'Today', 'This Month', 'Repeating', 'Completed', 'All'];

  return (
    <div className="space-y-6">
      {/* ================= 4 KPI CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Upcoming</p>
          <p className="text-2xl font-bold mt-1">{kpis.upcoming}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Next 7 Days</p>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">{kpis.next7Days}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Repeating</p>
          <p className="text-2xl font-bold mt-1 text-indigo-600 dark:text-indigo-400">
            {kpis.repeating}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Active Reminders
          </p>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {kpis.remindersOn}
          </p>
        </div>
      </div>

      {/* ================= MAIN CALENDAR + EVENT STREAM GRID ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: INTERACTIVE CALENDAR (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base">{monthLabel}</h3>
              <div className="flex items-center gap-1">
                <button
                  onClick={jumpToToday}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-semibold hover:bg-stone-200 dark:hover:bg-stone-700 mr-1"
                >
                  Today
                </button>
                <button
                  onClick={() => changeMonth(-1)}
                  className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => changeMonth(1)}
                  className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-stone-400 mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} />;
                const isToday = cell.iso === todayISO;
                const isSelected = selectedDateFilter === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    onClick={() =>
                      setSelectedDateFilter((prev) => (prev === cell.iso ? '' : cell.iso))
                    }
                    style={isToday ? { background: gradientCSS } : undefined}
                    className={`h-12 rounded-xl flex flex-col items-center justify-center text-xs font-semibold relative transition-all ${
                      isToday
                        ? 'text-white shadow-xs'
                        : isSelected
                        ? 'ring-2 ring-amber-500 bg-amber-50 dark:bg-amber-950/30'
                        : 'hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span>{cell.day}</span>
                    {cell.dayEvents.length > 0 && (
                      <div className="flex items-center gap-0.5 mt-1">
                        {cell.dayEvents.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor: isToday
                                ? '#ffffff'
                                : CATEGORY_COLORS[ev.category] || gradientConfig?.c1 || '#f59e0b'
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedDateFilter && (
              <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                <span className="text-stone-500">
                  Filtered by: <strong>{formatDateReadable(selectedDateFilter)}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openNewModal(selectedDateFilter)}
                    className="font-semibold text-amber-600 hover:underline"
                  >
                    + Add on Date
                  </button>
                  <button
                    onClick={() => setSelectedDateFilter('')}
                    className="text-stone-400 hover:text-stone-600"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: FILTER TABS & EVENT TIMELINE (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Controls & Tabs */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events, locations, or notes..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
                >
                  <option value="All">All Categories</option>
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => openNewModal()}
                  style={{ background: gradientCSS }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Event</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
              {TABS.map((tab) => {
                const isActive = !selectedDateFilter && activeTab === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => {
                      setSelectedDateFilter('');
                      setActiveTab(tab);
                    }}
                    style={isActive ? { background: gradientCSS } : undefined}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'text-white shadow-xs'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                    }`}
                  >
                    <span>{tab}</span>
                    <span
                      className={`px-1.5 rounded-md text-[10px] ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {tabCounts[tab] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Events List */}
          <div className="space-y-3">
            {visibleEvents.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-10 text-center">
                <CalendarIcon className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
                <p className="font-semibold">No events match this view</p>
                <p className="text-xs text-stone-500 mt-1">
                  Click &quot;New Event&quot; to schedule an occasion, deadline, or recurring reminder.
                </p>
              </div>
            ) : (
              visibleEvents.map((ev) => {
                const repeatLabel = formatRepeatLabel(ev);
                const catColor = CATEGORY_COLORS[ev.category] || '#64748b';
                const isCompleted = ev.status === 'Completed';

                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        onClick={() => handleToggleCompleted(ev)}
                        className="mt-0.5 shrink-0"
                        title={isCompleted ? 'Mark Upcoming' : 'Mark Completed'}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                        ) : (
                          <Circle className="w-6 h-6 text-stone-300 dark:text-stone-600 hover:text-amber-500" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: catColor }}
                          />
                          <h4
                            className={`font-bold text-base truncate ${
                              isCompleted ? 'line-through text-stone-400' : ''
                            }`}
                          >
                            {ev.title}
                          </h4>

                          {getCountdownBadge(ev)}

                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                            {ev.category}
                          </span>

                          {ev.priority && ev.priority !== 'Normal' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                ev.priority === 'Critical'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                  : 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                              }`}
                            >
                              <Flag className="w-3 h-3" /> {ev.priority}
                            </span>
                          )}

                          {repeatLabel && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                              <Repeat className="w-3 h-3" /> {repeatLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                          <span className="inline-flex items-center gap-1 font-medium text-stone-700 dark:text-stone-300">
                            <CalendarIcon className="w-3.5 h-3.5" /> {formatDateReadable(ev.date)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {ev.time}
                            {ev.endTime ? ` – ${ev.endTime}` : ''}
                          </span>
                          {ev.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-rose-500" /> {ev.location}
                            </span>
                          )}
                        </div>

                        {ev.note && (
                          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1.5 line-clamp-2">
                            {ev.note}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions: Reminder, View, Edit, Duplicate, Delete */}
                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => handleToggleReminder(ev)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                        title={ev.reminder ? 'Mute reminder' : 'Enable reminder'}
                      >
                        {ev.reminder ? (
                          <Bell className="w-4 h-4 text-amber-500" />
                        ) : (
                          <BellOff className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        onClick={() => setViewingEvent(ev)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                        title="View details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => openEditModal(ev)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                        title="Edit event"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDuplicate(ev)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-stone-500 hover:text-indigo-600"
                        title="Duplicate event"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => setDeleteTarget(ev)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-400 hover:text-rose-600"
                        title="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ================= ADD / EDIT EVENT MODAL ================= */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingId ? 'Edit Event' : 'Schedule New Event'}</h3>
              <button
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4">
              {/* Title */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Event Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Health Insurance Renewal, Mom's Birthday"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
                />
              </div>

              {/* Category & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Importance</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PRIORITIES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        style={priority === p ? { background: gradientCSS } : undefined}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                          priority === p
                            ? 'text-white border-transparent shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 text-stone-500'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Date & Time Window */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Start Time</label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">End Time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Location / Venue / Link (Optional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. City Hospital, Home, Google Meet link"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              {/* Repeat Schedule (Same as Task Model) */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-500 block">Repeat Schedule</label>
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

                {(recurrence === 'Custom Days' ||
                  recurrence === 'Weekdays' ||
                  recurrence === 'Weekend') && (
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

              {/* Reminder Toggle & Lead Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={reminder}
                    onChange={(e) => setReminder(e.target.checked)}
                    className="rounded"
                  />
                  <span>Enable Reminder Alert</span>
                </label>

                {reminder && (
                  <select
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  >
                    {REMINDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Policy number, gift ideas, agenda..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              {/* Sync to Tasks Checklist */}
              {!editingId && (
                <label className="flex items-center gap-2 cursor-pointer text-xs text-stone-600 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={syncToTask}
                    onChange={(e) => setSyncToTask(e.target.checked)}
                    className="rounded"
                  />
                  <ListTodo className="w-3.5 h-3.5 text-amber-600" />
                  <span>Also add to Tasks checklist</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ background: gradientCSS }}
                  className="px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Event' : 'Save Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW EVENT DETAIL MODAL ================= */}
      {viewingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-amber-600">{viewingEvent.category}</span>
                <h3 className="text-lg font-bold mt-0.5">{viewingEvent.title}</h3>
              </div>
              <button
                onClick={() => setViewingEvent(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {getCountdownBadge(viewingEvent)}
              {formatRepeatLabel(viewingEvent) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                  <Repeat className="w-3 h-3" /> {formatRepeatLabel(viewingEvent)}
                </span>
              )}
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-500">Date</span>
                <span className="font-semibold">{formatDateReadable(viewingEvent.date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Time</span>
                <span className="font-semibold">
                  {viewingEvent.time} – {viewingEvent.endTime || '11:00'}
                </span>
              </div>
              {viewingEvent.location && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Location</span>
                  <span className="font-semibold">{viewingEvent.location}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-stone-500">Reminder</span>
                <span className="font-semibold">
                  {viewingEvent.reminder
                    ? REMINDER_OPTIONS.find((r) => r.value === Number(viewingEvent.reminderMinutes))
                        ?.label || 'Enabled'
                    : 'Muted'}
                </span>
              </div>
              <div className="pt-2 border-t border-stone-200 dark:border-stone-700">
                <span className="text-xs text-stone-500 block mb-1">Notes</span>
                <p className="text-sm text-stone-700 dark:text-stone-300 whitespace-pre-line">
                  {viewingEvent.note || 'No additional notes.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  const target = viewingEvent;
                  setViewingEvent(null);
                  openEditModal(target);
                }}
                className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Edit
              </button>
              <button
                onClick={() => setViewingEvent(null)}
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
            <h3 className="text-base font-bold">Delete Event?</h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
              Remove <strong>&quot;{deleteTarget.title}&quot;</strong> ({formatDateReadable(deleteTarget.date)})?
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