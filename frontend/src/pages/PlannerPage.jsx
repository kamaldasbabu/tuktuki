import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Target,
  CheckCircle2,
  Circle,
  MessageSquare,
  Edit3,
  Trash2,
  X,
  Calendar as CalendarIcon,
  Layers,
  Send,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Check
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// CONSTANTS & LOCAL DATE HELPERS
// ============================================================================

const GOAL_CATEGORIES = [
  'Finance',
  'Career & Study',
  'Health & Fitness',
  'Personal Growth',
  'Family & Home',
  'Side Project',
  'Travel & Experience',
  'Other'
];

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4', 'Full Year'];

const CATEGORY_BADGES = {
  Finance: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'Career & Study': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'Health & Fitness': 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  'Personal Growth': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  'Family & Home': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'Side Project': 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'Travel & Experience': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  Other: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
};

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
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatTimestamp = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// ============================================================================
// MAIN YEAR PLANNER PAGE COMPONENT
// ============================================================================

export default function PlannerPage({
  goals = [],
  setGoals,
  diary = [],
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const currentYear = new Date().getFullYear();

  // Filter State
  const [yearFilter, setYearFilter] = useState('All');
  const [quarterFilter, setQuarterFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded Cards & Inline Input State
  const [expandedComments, setExpandedComments] = useState({});
  const [newStepDrafts, setNewStepDrafts] = useState({}); // { [goalId]: { title, comment } }
  const [editingStepComment, setEditingStepComment] = useState(null); // { goalId, stepId, text }
  const [newGoalCommentDrafts, setNewGoalCommentDrafts] = useState({}); // { [goalId]: string }

  // Add / Edit Planner Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  // Modal Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Personal Growth');
  const [quarter, setQuarter] = useState('Q4');
  const [targetYear, setTargetYear] = useState(currentYear);
  const [targetDate, setTargetDate] = useState('');
  const [manualProgress, setManualProgress] = useState(0);
  const [formSteps, setFormSteps] = useState([]);
  const [stepTitleInput, setStepTitleInput] = useState('');
  const [stepCommentInput, setStepCommentInput] = useState('');

  // ==========================================================================
  // SAFE API HELPERS
  // ==========================================================================

  const createGoalApi = async (payload) => {
    if (api?.createGoal) return api.createGoal(payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch('/api/goals', {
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

  const updateGoalApi = async (id, payload) => {
    if (api?.updateGoal) return api.updateGoal(id, payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/goals/${id}`, {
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

  const deleteGoalApi = async (id) => {
    if (api?.deleteGoal) return api.deleteGoal(id);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/goals/${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // ==========================================================================
  // KPI AGGREGATIONS & FILTERED GOALS
  // ==========================================================================

  const availableYears = useMemo(() => {
    const years = new Set([currentYear, currentYear + 1, ...goals.map((g) => Number(g.targetYear) || currentYear)]);
    return ['All', ...Array.from(years).sort((a, b) => b - a)];
  }, [goals, currentYear]);

  const kpis = useMemo(() => {
    const total = goals.length;
    const completed = goals.filter((g) => g.status === 'Completed' || Number(g.progress) === 100).length;
    const avgProgress =
      total > 0 ? Math.round(goals.reduce((sum, g) => sum + (Number(g.progress) || 0), 0) / total) : 0;
    const totalSteps = goals.reduce((sum, g) => sum + (Array.isArray(g.steps) ? g.steps.length : 0), 0);
    const doneSteps = goals.reduce(
      (sum, g) => sum + (Array.isArray(g.steps) ? g.steps.filter((s) => s.completed).length : 0),
      0
    );
    return { total, completed, avgProgress, totalSteps, doneSteps };
  }, [goals]);

  const visibleGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return goals.filter((g) => {
      if (yearFilter !== 'All' && Number(g.targetYear) !== Number(yearFilter)) return false;
      if (quarterFilter !== 'All' && g.quarter !== quarterFilter) return false;
      if (statusFilter !== 'All' && g.status !== statusFilter) return false;
      if (!q) return true;
      const inTitle = (g.title || '').toLowerCase().includes(q);
      const inDesc = (g.description || '').toLowerCase().includes(q);
      const inCat = (g.category || '').toLowerCase().includes(q);
      const inSteps = (g.steps || []).some(
        (s) =>
          (s.title || '').toLowerCase().includes(q) ||
          (s.comment || '').toLowerCase().includes(q)
      );
      return inTitle || inDesc || inCat || inSteps;
    });
  }, [goals, yearFilter, quarterFilter, statusFilter, searchQuery]);

  // ==========================================================================
  // MODAL HANDLERS (ADD & FULL EDIT PLANNER)
  // ==========================================================================

  const openAddModal = () => {
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setCategory('Personal Growth');
    setQuarter('Q4');
    setTargetYear(currentYear);
    setTargetDate('');
    setManualProgress(0);
    setFormSteps([]);
    setStepTitleInput('');
    setStepCommentInput('');
    setModalOpen(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    setTitle(goal.title || '');
    setDescription(goal.description || '');
    setCategory(goal.category || 'Personal Growth');
    setQuarter(goal.quarter || 'Q4');
    setTargetYear(Number(goal.targetYear) || currentYear);
    setTargetDate(goal.targetDate || '');
    setManualProgress(Number(goal.progress) || 0);
    setFormSteps(Array.isArray(goal.steps) ? goal.steps.map((s) => ({ ...s })) : []);
    setStepTitleInput('');
    setStepCommentInput('');
    setModalOpen(true);
  };

  const handleAddFormStep = () => {
    if (!stepTitleInput.trim()) return;
    setFormSteps((prev) => [
      ...prev,
      {
        id: `step-${Date.now()}-${prev.length}`,
        title: stepTitleInput.trim(),
        completed: false,
        targetDate: '',
        comment: stepCommentInput.trim()
      }
    ]);
    setStepTitleInput('');
    setStepCommentInput('');
  };

  const handleRemoveFormStep = (stepId) => {
    setFormSteps((prev) => prev.filter((s) => s.id !== stepId));
  };

  const handleFormStepChange = (stepId, field, value) => {
    setFormSteps((prev) =>
      prev.map((s) => (s.id === stepId ? { ...s, [field]: value } : s))
    );
  };

  const handleSavePlanner = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast('Planner goal title is required.');
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      category,
      quarter,
      targetYear: Number(targetYear) || currentYear,
      targetDate: targetDate || '',
      progress: formSteps.length > 0 ? undefined : Number(manualProgress) || 0,
      steps: formSteps
    };

    try {
      setSaving(true);
      if (editingGoal) {
        const updated = await updateGoalApi(editingGoal.id, payload);
        setGoals((prev) => prev.map((g) => (g.id === editingGoal.id ? updated : g)));
        toast('Year planner updated.');
      } else {
        const created = await createGoalApi(payload);
        setGoals((prev) => [created, ...prev]);
        toast(`Added "${created.title}" to Year Planner.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast(`Failed to save planner: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================================
  // INLINE PROGRESSIVE STEPS & COMMENTS HANDLERS
  // ==========================================================================

  const handleToggleStep = async (goal, stepId) => {
    const nextSteps = (goal.steps || []).map((s) =>
      s.id === stepId
        ? {
            ...s,
            completed: !s.completed,
            completedAt: !s.completed ? getLocalTodayISO() : null
          }
        : s
    );

    try {
      const updated = await updateGoalApi(goal.id, { steps: nextSteps });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      const toggled = nextSteps.find((s) => s.id === stepId);
      toast(
        toggled?.completed
          ? `Step completed (${updated.progress}% overall)`
          : `Step reopened (${updated.progress}% overall)`
      );
    } catch (err) {
      toast(`Failed to update step: ${err.message}`);
    }
  };

  const handleAddInlineStep = async (goal) => {
    const draft = newStepDrafts[goal.id] || { title: '', comment: '' };
    if (!draft.title?.trim()) return;

    const nextSteps = [
      ...(goal.steps || []),
      {
        id: `step-${Date.now()}`,
        title: draft.title.trim(),
        completed: false,
        targetDate: '',
        comment: (draft.comment || '').trim()
      }
    ];

    try {
      const updated = await updateGoalApi(goal.id, { steps: nextSteps });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      setNewStepDrafts((prev) => ({ ...prev, [goal.id]: { title: '', comment: '' } }));
      toast('Progressive step added.');
    } catch (err) {
      toast(`Failed to add step: ${err.message}`);
    }
  };

  const handleDeleteInlineStep = async (goal, stepId) => {
    const nextSteps = (goal.steps || []).filter((s) => s.id !== stepId);
    try {
      const updated = await updateGoalApi(goal.id, { steps: nextSteps });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      toast('Step removed.');
    } catch (err) {
      toast(`Failed to remove step: ${err.message}`);
    }
  };

  const handleSaveStepComment = async (goal) => {
    if (!editingStepComment || editingStepComment.goalId !== goal.id) return;
    const nextSteps = (goal.steps || []).map((s) =>
      s.id === editingStepComment.stepId
        ? { ...s, comment: editingStepComment.text.trim() }
        : s
    );
    try {
      const updated = await updateGoalApi(goal.id, { steps: nextSteps });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      setEditingStepComment(null);
      toast('Step comment saved.');
    } catch (err) {
      toast(`Failed to save step comment: ${err.message}`);
    }
  };

  const handleManualSliderChange = async (goal, nextVal) => {
    const val = Number(nextVal);
    try {
      const updated = await updateGoalApi(goal.id, { progress: val });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    } catch (err) {
      toast(`Failed to update progress: ${err.message}`);
    }
  };

  const handleAddGoalComment = async (goal) => {
    const text = (newGoalCommentDrafts[goal.id] || '').trim();
    if (!text) return;

    const nextComments = [
      {
        id: `cmt-${Date.now()}`,
        text,
        createdAt: new Date().toISOString()
      },
      ...(goal.comments || [])
    ];

    try {
      const updated = await updateGoalApi(goal.id, { comments: nextComments });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      setNewGoalCommentDrafts((prev) => ({ ...prev, [goal.id]: '' }));
      setExpandedComments((prev) => ({ ...prev, [goal.id]: true }));
      toast('Progress comment added.');
    } catch (err) {
      toast(`Failed to post comment: ${err.message}`);
    }
  };

  const handleDeleteGoalComment = async (goal, commentId) => {
    const nextComments = (goal.comments || []).filter((c) => c.id !== commentId);
    try {
      const updated = await updateGoalApi(goal.id, { comments: nextComments });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
      toast('Comment removed.');
    } catch (err) {
      toast(`Failed to delete comment: ${err.message}`);
    }
  };

  const confirmDeletePlanner = async () => {
    if (!deleteTarget) return;
    try {
      await deleteGoalApi(deleteTarget.id);
      setGoals((prev) => prev.filter((g) => g.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast('Planner goal deleted.');
    } catch (err) {
      toast(`Delete failed: ${err.message}`);
    }
  };

  // ==========================================================================
  // CONSISTENCY HEATMAP (16 Weeks)
  // ==========================================================================

  const heatmapCells = useMemo(() => {
    const diaryDates = new Set(diary.map((d) => d.date));
    const cells = [];
    const today = new Date();
    for (let i = 111; i >= 0; i--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      const hasDiary = diaryDates.has(iso);
      const level = hasDiary ? 3 : 0;
      cells.push({ iso, level });
    }
    return cells;
  }, [diary]);

  const getHeatColor = (lvl) => {
    if (lvl === 0) return 'bg-stone-200/80 dark:bg-stone-800';
    if (lvl === 1) return 'bg-emerald-200 dark:bg-emerald-900/50';
    if (lvl === 2) return 'bg-emerald-400 dark:bg-emerald-700';
    return 'bg-emerald-600 dark:bg-emerald-500';
  };

  return (
    <div className="space-y-6">
      {/* ================= 4 KPI CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Total Goals</p>
          <p className="text-2xl font-bold mt-1">{kpis.total}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Completed</p>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {kpis.completed}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Overall Progress
          </p>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {kpis.avgProgress}%
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Progressive Steps
          </p>
          <p className="text-2xl font-bold mt-1">
            {kpis.doneSteps}{' '}
            <span className="text-sm font-normal text-stone-400">/ {kpis.totalSteps} Done</span>
          </p>
        </div>
      </div>

      {/* ================= FILTER & ACTION BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search goals, progressive steps, or step comments..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr === 'All' ? 'All Years' : `Year ${yr}`}
              </option>
            ))}
          </select>

          <select
            value={quarterFilter}
            onChange={(e) => setQuarterFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
          >
            <option value="All">All Quarters</option>
            {QUARTERS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
          >
            <option value="All">All Statuses</option>
            <option value="Not Started">Not Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>

          <button
            onClick={openAddModal}
            style={{ background: gradientCSS }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Planner Goal</span>
          </button>
        </div>
      </div>

      {/* ================= PLANNER GOALS GRID ================= */}
      {visibleGoals.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-12 text-center">
          <Target className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
          <p className="font-semibold">No year planner goals found</p>
          <p className="text-xs text-stone-500 mt-1">
            Click &quot;Add Planner Goal&quot; to create a milestone with progressive steps and comments.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleGoals.map((goal) => {
            const steps = Array.isArray(goal.steps) ? goal.steps : [];
            const comments = Array.isArray(goal.comments) ? goal.comments : [];
            const stepDraft = newStepDrafts[goal.id] || { title: '', comment: '' };
            const isCommentsOpen = Boolean(expandedComments[goal.id]);

            return (
              <div
                key={goal.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                {/* Top Header & Actions */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-stone-900 text-white dark:bg-white dark:text-stone-900 text-[11px] font-bold">
                          {goal.quarter} {goal.targetYear}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            CATEGORY_BADGES[goal.category] || CATEGORY_BADGES.Other
                          }`}
                        >
                          {goal.category || 'Personal Growth'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            goal.status === 'Completed'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : goal.status === 'In Progress'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                          }`}
                        >
                          {goal.status}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold leading-snug">{goal.title}</h3>

                      {goal.description && (
                        <p className="text-xs text-stone-600 dark:text-stone-400">
                          {goal.description}
                        </p>
                      )}

                      {goal.targetDate && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500">
                          <CalendarIcon className="w-3 h-3 text-amber-600" />
                          Target Date: {formatDateReadable(goal.targetDate)}
                        </p>
                      )}
                    </div>

                    {/* Edit & Delete Planner Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => openEditModal(goal)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                        title="Update planner goal & steps"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(goal)}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete planner goal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar (Auto-calculated from steps or manual slider if 0 steps) */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-stone-500">
                        {steps.length > 0
                          ? `Progress (${steps.filter((s) => s.completed).length}/${steps.length} steps completed)`
                          : 'Overall Progress'}
                      </span>
                      <span className="font-bold">{goal.progress}%</span>
                    </div>

                    <div className="h-2.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        style={{ width: `${goal.progress}%`, background: gradientCSS }}
                        className="h-full rounded-full transition-all duration-300"
                      />
                    </div>

                    {steps.length === 0 && (
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={goal.progress}
                        onChange={(e) => handleManualSliderChange(goal, e.target.value)}
                        className="w-full accent-amber-500 cursor-pointer mt-1"
                        title="Drag to update progress or add progressive steps below"
                      />
                    )}
                  </div>

                  {/* ================= PROGRESSIVE STEPS WITH COMMENTS ================= */}
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/80 dark:border-stone-700/70 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-amber-600" />
                        Progressive Steps ({steps.length})
                      </span>
                    </div>

                    {steps.length === 0 ? (
                      <p className="text-xs text-stone-400 italic">
                        No progressive steps yet. Break this goal into actionable steps below.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {steps.map((step, idx) => {
                          const isEditingThisComment =
                            editingStepComment?.goalId === goal.id &&
                            editingStepComment?.stepId === step.id;

                          return (
                            <div
                              key={step.id}
                              className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700/80 space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStep(goal, step.id)}
                                  className="flex items-start gap-2 text-left min-w-0 flex-1"
                                >
                                  {step.completed ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                                  ) : (
                                    <Circle className="w-4 h-4 text-stone-300 dark:text-stone-600 hover:text-amber-500 shrink-0 mt-0.5" />
                                  )}
                                  <span
                                    className={`text-xs sm:text-sm font-medium ${
                                      step.completed ? 'line-through text-stone-400' : ''
                                    }`}
                                  >
                                    <span className="text-[11px] font-bold text-stone-400 mr-1.5">
                                      #{idx + 1}
                                    </span>
                                    {step.title}
                                  </span>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingStepComment(
                                        isEditingThisComment
                                          ? null
                                          : {
                                              goalId: goal.id,
                                              stepId: step.id,
                                              text: step.comment || ''
                                            }
                                      )
                                    }
                                    className="p-1 rounded-lg text-stone-400 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800"
                                    title={step.comment ? 'Edit step comment' : 'Add step comment'}
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteInlineStep(goal, step.id)}
                                    className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                    title="Remove step"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Step Comment Display */}
                              {step.comment && !isEditingThisComment && (
                                <p className="text-xs text-stone-600 dark:text-stone-300 bg-amber-50/70 dark:bg-amber-950/25 border-l-2 border-amber-400 pl-2.5 py-1 rounded-r-lg ml-6">
                                  {step.comment}
                                </p>
                              )}

                              {/* Inline Step Comment Editor */}
                              {isEditingThisComment && (
                                <div className="ml-6 flex items-center gap-1.5 pt-1">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingStepComment.text}
                                    onChange={(e) =>
                                      setEditingStepComment({
                                        ...editingStepComment,
                                        text: e.target.value
                                      })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveStepComment(goal);
                                      }
                                    }}
                                    placeholder="Add comment or note for this step..."
                                    className="flex-1 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-stone-50 dark:bg-stone-800 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveStepComment(goal)}
                                    className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                    title="Save step comment"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Quick Inline Add Progressive Step + Comment */}
                    <div className="pt-1.5 space-y-1.5">
                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={stepDraft.title}
                          onChange={(e) =>
                            setNewStepDrafts((prev) => ({
                              ...prev,
                              [goal.id]: { ...stepDraft, title: e.target.value }
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddInlineStep(goal);
                            }
                          }}
                          placeholder="+ Add next progressive step..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                        />
                        <input
                          type="text"
                          value={stepDraft.comment}
                          onChange={(e) =>
                            setNewStepDrafts((prev) => ({
                              ...prev,
                              [goal.id]: { ...stepDraft, comment: e.target.value }
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddInlineStep(goal);
                            }
                          }}
                          placeholder="Step comment (optional)"
                          className="sm:w-44 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddInlineStep(goal)}
                          className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ================= PLANNER COMMENTS & UPDATES LOG ================= */}
                <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedComments((prev) => ({
                        ...prev,
                        [goal.id]: !prev[goal.id]
                      }))
                    }
                    className="w-full flex items-center justify-between text-xs font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                      Progress Comments ({comments.length})
                    </span>
                    {isCommentsOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {isCommentsOpen && (
                    <div className="space-y-2">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newGoalCommentDrafts[goal.id] || ''}
                          onChange={(e) =>
                            setNewGoalCommentDrafts((prev) => ({
                              ...prev,
                              [goal.id]: e.target.value
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddGoalComment(goal);
                            }
                          }}
                          placeholder="Write a progress reflection or update comment..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddGoalComment(goal)}
                          style={{ background: gradientCSS }}
                          className="px-3 py-1.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {comments.length === 0 ? (
                        <p className="text-xs text-stone-400 italic">No progress comments yet.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {comments.map((cmt) => (
                            <div
                              key={cmt.id}
                              className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="text-stone-700 dark:text-stone-200">{cmt.text}</p>
                                <span className="text-[10px] text-stone-400 mt-0.5 block">
                                  {formatTimestamp(cmt.createdAt)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteGoalComment(goal, cmt.id)}
                                className="text-stone-400 hover:text-rose-600 shrink-0"
                                title="Delete comment"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= CONSISTENCY HEATMAP ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-500" />
            <span>16-Week Journaling &amp; Consistency Heatmap</span>
          </h3>
        </div>
        <p className="text-xs text-stone-500 mb-4">
          Highlights days where you recorded diary reflections toward your annual milestones.
        </p>
        <div className="overflow-x-auto pb-2">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
            {heatmapCells.map((cell) => (
              <div
                key={cell.iso}
                title={`${cell.iso}${cell.level > 0 ? ' • Diary Logged' : ''}`}
                className={`w-3.5 h-3.5 rounded-xs transition-transform hover:scale-125 ${getHeatColor(
                  cell.level
                )}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* ================= ADD / UPDATE PLANNER MODAL ================= */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-xl w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingGoal ? 'Update Year Planner Goal' : 'Create Year Planner Goal'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlanner} className="space-y-4">
              {/* Goal Title */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Goal / Milestone Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Build 6-Month Emergency Fund (₹3,00,000)"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
                />
              </div>

              {/* Description / Motivation */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Vision / Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Why this goal matters and key success criteria..."
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              {/* Category, Quarter, Year, Target Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  >
                    {GOAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-stone-500 block mb-1">Quarter</label>
                    <select
                      value={quarter}
                      onChange={(e) => setQuarter(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                    >
                      {QUARTERS.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-stone-500 block mb-1">Year</label>
                    <input
                      type="number"
                      min="2020"
                      max="2050"
                      value={targetYear}
                      onChange={(e) => setTargetYear(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">
                    Target Deadline (Optional)
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>

                {formSteps.length === 0 && (
                  <div>
                    <label className="text-xs font-semibold text-stone-500 block mb-1">
                      Manual Progress: <strong>{manualProgress}%</strong>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={manualProgress}
                      onChange={(e) => setManualProgress(Number(e.target.value))}
                      className="w-full accent-amber-500 mt-2 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Progressive Steps Builder inside Modal */}
              <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-600" />
                    Progressive Steps &amp; Step Comments ({formSteps.length})
                  </label>
                  {formSteps.length > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-600">
                      Auto-calculates %
                    </span>
                  )}
                </div>

                {formSteps.map((st, idx) => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(st.completed)}
                        onChange={(e) =>
                          handleFormStepChange(st.id, 'completed', e.target.checked)
                        }
                        className="rounded"
                      />
                      <span className="text-xs font-bold text-stone-400">#{idx + 1}</span>
                      <input
                        type="text"
                        value={st.title}
                        onChange={(e) => handleFormStepChange(st.id, 'title', e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFormStep(st.id)}
                        className="p-1 text-stone-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={st.comment || ''}
                      onChange={(e) => handleFormStepChange(st.id, 'comment', e.target.value)}
                      placeholder="Step comment / progress note..."
                      className="w-full px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                    />
                  </div>
                ))}

                {/* Add Step Row */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={stepTitleInput}
                      onChange={(e) => setStepTitleInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFormStep();
                        }
                      }}
                      placeholder="Step title (e.g. Save first ₹1,00,000)"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                    />
                    <input
                      type="text"
                      value={stepCommentInput}
                      onChange={(e) => setStepCommentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFormStep();
                        }
                      }}
                      placeholder="Step comment (optional)"
                      className="sm:w-44 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddFormStep}
                      className="px-3 py-1.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0"
                    >
                      + Step
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
                  {saving ? 'Saving...' : editingGoal ? 'Update Planner' : 'Create Planner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold">Delete Year Planner Goal?</h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
              Permanently remove <strong>&quot;{deleteTarget.title}&quot;</strong> along with all its
              progressive steps and comments?
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeletePlanner}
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