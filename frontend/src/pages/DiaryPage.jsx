import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  Clock,
  Lock,
  Unlock,
  Edit3,
  Trash2,
  Eye,
  Star,
  X,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Heading2,
  RemoveFormatting,
  AlertTriangle,
  CheckSquare,
  Tag,
  BookOpen,
  ShieldAlert,
  Sparkles,
  Palette,
  Highlighter,
  Smile
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

const MOODS = [
  { id: 'Great', emoji: '😄' },
  { id: 'Calm', emoji: '😌' },
  { id: 'Focused', emoji: '🎯' },
  { id: 'Grateful', emoji: '🙏' },
  { id: 'Tired', emoji: '😴' },
  { id: 'Stressed', emoji: '😣' }
];

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getCurrentTimeLabel = () => {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const getCurrentTime24 = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const formatDateReadable = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
};

const stripHtml = (html) => {
  if (!html) return '';
  return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
};

// ============================================================================
// RICH TEXT EDITOR SUB-COMPONENT (Zero External Dependencies)
// ============================================================================

const TEXT_COLORS = [
  { label: 'Default', value: 'inherit', swatch: '#57534e' },
  { label: 'Crimson Red', value: '#dc2626', swatch: '#dc2626' },
  { label: 'Royal Blue', value: '#2563eb', swatch: '#2563eb' },
  { label: 'Emerald Green', value: '#059669', swatch: '#059669' },
  { label: 'Amber Gold', value: '#d97706', swatch: '#d97706' },
  { label: 'Violet Purple', value: '#7c3aed', swatch: '#7c3aed' },
  { label: 'Pink Rose', value: '#db2777', swatch: '#db2777' }
];

const HIGHLIGHT_COLORS = [
  { label: 'Yellow Marker', value: '#fef08a' },
  { label: 'Mint Marker', value: '#bbf7d0' },
  { label: 'Sky Marker', value: '#bae6fd' },
  { label: 'Rose Marker', value: '#fbcfe8' },
  { label: 'Remove Highlight', value: 'transparent' }
];

const DIARY_SYMBOLS = [
  '•', '➤', '★', '☆', '✓', '✔', '✗', '⚡', '📌', '💡', '🔥', '🎯',
  '⚠', '❤', '₹', '→', '↔', '∞', '😄', '😌', '🙏', '😴', '😣', '🥳',
  '🤔', '💪', '🌿', '☕', '🌞', '🌙'
];

function RichTextEditor({ value, onChange, placeholder }) {
  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const isInternalChange = useRef(false);

  const [openMenu, setOpenMenu] = useState(null); // 'color' | 'highlight' | 'symbol' | null
  const [customColor, setCustomColor] = useState('#e11d48');

  useEffect(() => {
    if (!editorRef.current) return;
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    if (editorRef.current.innerHTML !== (value || '')) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  // Save the current cursor/text selection inside the editor
  const saveSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  // Restore saved cursor/text selection before running formatting commands
  const restoreSelection = () => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const handleInput = () => {
    if (!editorRef.current) return;
    isInternalChange.current = true;
    onChange(editorRef.current.innerHTML);
    saveSelection();
  };

  const exec = (command, arg = null) => {
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, true);
    } catch {
      // Ignore if unsupported
    }
    document.execCommand(command, false, arg);
    handleInput();
  };

  const applyTextColor = (colorVal) => {
    restoreSelection();
    if (colorVal === 'inherit') {
      document.execCommand('removeFormat', false, null);
    } else {
      try {
        document.execCommand('styleWithCSS', false, true);
      } catch {
        // Ignore
      }
      document.execCommand('foreColor', false, colorVal);
    }
    handleInput();
    setOpenMenu(null);
  };

  const applyHighlightColor = (bgVal) => {
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, true);
    } catch {
      // Ignore
    }
    const ok = document.execCommand('hiliteColor', false, bgVal);
    if (!ok) {
      document.execCommand('backColor', false, bgVal);
    }
    handleInput();
    setOpenMenu(null);
  };

  const insertHtmlAtCursor = (html) => {
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    handleInput();
  };

  const insertTimestamp = () => {
    const stamp = `<span style="font-weight:700;color:#d97706;">[${getCurrentTimeLabel()}]</span>&nbsp;`;
    insertHtmlAtCursor(stamp);
  };

  const insertSymbol = (sym) => {
    insertHtmlAtCursor(`${sym}&nbsp;`);
    setOpenMenu(null);
  };

  const toggleMenu = (menuName) => {
    saveSelection();
    setOpenMenu((prev) => (prev === menuName ? null : menuName));
  };

  const toolbarButtons = [
    { icon: Bold, label: 'Bold', action: () => exec('bold') },
    { icon: Italic, label: 'Italic', action: () => exec('italic') },
    { icon: Underline, label: 'Underline', action: () => exec('underline') },
    { icon: Strikethrough, label: 'Strikethrough', action: () => exec('strikeThrough') },
    { icon: Heading2, label: 'Heading', action: () => exec('formatBlock', 'H3') },
    { icon: List, label: 'Bullet List', action: () => exec('insertUnorderedList') },
    { icon: ListOrdered, label: 'Numbered List', action: () => exec('insertOrderedList') },
    { icon: Quote, label: 'Quote', action: () => exec('formatBlock', 'BLOCKQUOTE') },
    { icon: RemoveFormatting, label: 'Clear Formatting', action: () => exec('removeFormat') }
  ];

  return (
    <div className="rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 relative">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 bg-stone-50 dark:bg-stone-800/80 border-b border-stone-200 dark:border-stone-700 rounded-t-xl">
        <div className="flex flex-wrap items-center gap-0.5">
          {toolbarButtons.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  btn.action();
                }}
                title={btn.label}
                className="p-1.5 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}

          <span className="h-4 w-px bg-stone-300 dark:bg-stone-700 mx-1" />

          {/* Text Color Picker Button */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                toggleMenu('color');
              }}
              title="Text Color"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                openMenu === 'color'
                  ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <Palette className="w-4 h-4 text-rose-500" />
              <span className="hidden sm:inline">Color</span>
            </button>

            {openMenu === 'color' && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-0 mt-1.5 z-30 p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-xl w-52 space-y-2.5"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">Text Color</p>
                <div className="flex flex-wrap gap-1.5">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyTextColor(c.value);
                      }}
                      title={c.label}
                      style={{ backgroundColor: c.swatch }}
                      className="w-6 h-6 rounded-full border border-white dark:border-stone-800 ring-1 ring-stone-300 dark:ring-stone-600 hover:scale-110 transition-transform"
                    />
                  ))}
                </div>
                <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
                  <span className="text-xs text-stone-500">Custom:</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyTextColor(customColor);
                      }}
                      className="px-2 py-1 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-[11px] font-semibold"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Highlight Marker Button */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                toggleMenu('highlight');
              }}
              title="Highlight Text"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                openMenu === 'highlight'
                  ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <Highlighter className="w-4 h-4 text-amber-500" />
              <span className="hidden sm:inline">Highlight</span>
            </button>

            {openMenu === 'highlight' && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-0 mt-1.5 z-30 p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-xl w-48 space-y-2"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">Marker Highlight</p>
                <div className="flex flex-wrap gap-2">
                  {HIGHLIGHT_COLORS.map((h) => (
                    <button
                      key={h.label}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyHighlightColor(h.value);
                      }}
                      title={h.label}
                      style={{ backgroundColor: h.value === 'transparent' ? '#f5f5f4' : h.value }}
                      className="w-6 h-6 rounded-md border border-stone-300 dark:border-stone-600 flex items-center justify-center text-[10px] font-bold text-stone-600 hover:scale-110 transition-transform"
                    >
                      {h.value === 'transparent' ? '✕' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Symbols & Emojis Picker Button */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                toggleMenu('symbol');
              }}
              title="Insert Symbol or Emoji"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                openMenu === 'symbol'
                  ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <Smile className="w-4 h-4 text-emerald-600" />
              <span className="hidden sm:inline">Symbols</span>
            </button>

            {openMenu === 'symbol' && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 z-30 p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-xl w-64 space-y-2"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Insert Symbol / Icon
                </p>
                <div className="grid grid-cols-6 gap-1">
                  {DIARY_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertSymbol(sym);
                      }}
                      className="h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-base transition-colors"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            insertTimestamp();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-200 dark:hover:bg-amber-900/60 transition-colors"
          title="Insert current time into your diary"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>+ Time Stamp</span>
        </button>
      </div>

      {/* Ruled-Paper Editable Area */}
      <div className="relative overflow-hidden rounded-b-xl">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={handleInput}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onBlur={saveSelection}
          onFocus={() => setOpenMenu(null)}
          data-placeholder={placeholder}
          style={{
            backgroundImage:
              'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 162, 158, 0.22) 28px)',
            lineHeight: '28px'
          }}
          className="diary-rich-content min-h-[168px] max-h-[340px] overflow-y-auto px-5 py-3 pl-8 text-sm focus:outline-none border-l-2 border-rose-300/60 dark:border-rose-700/40 ml-4 max-w-none empty:before:content-[attr(data-placeholder)] empty:before:text-stone-400"
        />
      </div>
    </div>
  );
}

// ============================================================================
// MAIN DIARY PAGE COMPONENT
// ============================================================================

export default function DiaryPage({
  diary = [],
  setDiary,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const todayISO = getLocalTodayISO();

  // Filter & Search State
  const [search, setSearch] = useState('');
  const [moodFilter, setMoodFilter] = useState('All');
  const [starredOnly, setStarredOnly] = useState(false);
  const [monthFilter, setMonthFilter] = useState('');

  // Form Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [specialEditReason, setSpecialEditReason] = useState('');

  // Special-Case Unlock Modal State
  const [unlockTarget, setUnlockTarget] = useState(null);
  const [unlockReasonInput, setUnlockReasonInput] = useState('');

  // Reading View & Delete Confirm Modal State
  const [readingEntry, setReadingEntry] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Diary Entry Form Fields
  const [entryDate, setEntryDate] = useState(todayISO);
  const [subject, setSubject] = useState('');
  const [mood, setMood] = useState('Calm');
  const [tagsInput, setTagsInput] = useState('');
  const [content, setContent] = useState('');
  const [shouldNotDone, setShouldNotDone] = useState('');
  const [missedTodo, setMissedTodo] = useState('');
  const [timeLogs, setTimeLogs] = useState([]);
  const [newLogTime, setNewLogTime] = useState(getCurrentTime24());
  const [newLogText, setNewLogText] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // ==========================================================================
  // SAFE API WRAPPERS (Works with or without api.updateDiary)
  // ==========================================================================

  const createDiaryApi = async (payload) => {
    if (api?.createDiary) return api.createDiary(payload);
    if (api?.diary?.create) return api.diary.create(payload);
    const res = await fetch('/api/diary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const updateDiaryApi = async (id, payload) => {
    if (api?.updateDiary) return api.updateDiary(id, payload);
    if (api?.diary?.update) return api.diary.update(id, payload);
    const res = await fetch(`/api/diary/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const deleteDiaryApi = async (id) => {
    if (api?.deleteDiary) return api.deleteDiary(id);
    if (api?.diary?.remove) return api.diary.remove(id);
    const res = await fetch(`/api/diary/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // ==========================================================================
  // FILTERED ENTRIES & STATS
  // ==========================================================================

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...diary]
      .filter((d) => {
        if (moodFilter !== 'All' && d.mood !== moodFilter) return false;
        if (starredOnly && !d.isStarred) return false;
        if (monthFilter && !String(d.date).startsWith(monthFilter)) return false;
        if (!q) return true;
        const plain = stripHtml(d.content).toLowerCase();
        const subj = (d.subject || d.title || '').toLowerCase();
        const notDone = (d.shouldNotDone || '').toLowerCase();
        const missed = (d.missedTodo || '').toLowerCase();
        const tags = (d.tags || []).join(' ').toLowerCase();
        const logs = (d.timeLogs || []).map((l) => l.text).join(' ').toLowerCase();
        return (
          subj.includes(q) ||
          plain.includes(q) ||
          notDone.includes(q) ||
          missed.includes(q) ||
          tags.includes(q) ||
          logs.includes(q)
        );
      })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [diary, search, moodFilter, starredOnly, monthFilter]);

  const stats = useMemo(() => {
    const thisMonthPrefix = todayISO.slice(0, 7);
    const thisMonthCount = diary.filter((d) => String(d.date).startsWith(thisMonthPrefix)).length;
    const starredCount = diary.filter((d) => d.isStarred).length;
    const editedCount = diary.filter((d) => Boolean(d.editReason)).length;
    return { total: diary.length, thisMonthCount, starredCount, editedCount };
  }, [diary, todayISO]);

  // ==========================================================================
  // FORM & ACTION HANDLERS
  // ==========================================================================

  const openNewDiary = () => {
    setFormError('');
    setEditingEntry(null);
    setSpecialEditReason('');
    setEntryDate(todayISO);
    setSubject('');
    setMood('Calm');
    setTagsInput('');
    setContent('');
    setShouldNotDone('');
    setMissedTodo('');
    setTimeLogs([]);
    setNewLogTime(getCurrentTime24());
    setNewLogText('');
    setEditorOpen(true);
  };

  const requestSpecialEdit = (entry) => {
    setUnlockTarget(entry);
    setUnlockReasonInput('');
  };

  const confirmSpecialUnlock = (e) => {
    e.preventDefault();
    if (!unlockReasonInput.trim()) return;
    const entry = unlockTarget;
    setUnlockTarget(null);

    setFormError('');
    setEditingEntry(entry);
    setSpecialEditReason(unlockReasonInput.trim());
    setEntryDate(entry.date || todayISO);
    setSubject(entry.subject || entry.title || '');
    setMood(entry.mood || 'Calm');
    setTagsInput((entry.tags || []).join(', '));
    setContent(entry.content || '');
    setShouldNotDone(entry.shouldNotDone || '');
    setMissedTodo(entry.missedTodo || '');
    setTimeLogs(Array.isArray(entry.timeLogs) ? entry.timeLogs : []);
    setNewLogTime(getCurrentTime24());
    setNewLogText('');
    setEditorOpen(true);
  };

  const addTimeLogRow = () => {
    if (!newLogText.trim()) return;
    const updated = [...timeLogs, { time: newLogTime || getCurrentTime24(), text: newLogText.trim() }].sort((a, b) =>
      a.time.localeCompare(b.time)
    );
    setTimeLogs(updated);
    setNewLogText('');
  };

  const removeTimeLogRow = (index) => {
    setTimeLogs(timeLogs.filter((_, idx) => idx !== index));
  };

  const handleSaveDiary = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!entryDate) {
      setFormError('Please select a date.');
      return;
    }
    if (!subject.trim()) {
      setFormError('Subject is required.');
      return;
    }
    if (!stripHtml(content)) {
      setFormError('Please write your diary content.');
      return;
    }
    if (!shouldNotDone.trim()) {
      setFormError('Please fill out "Which I should not do, but it was done" (mandatory).');
      return;
    }
    if (!missedTodo.trim()) {
      setFormError('Please fill out "Which needs to be done, but not done" (mandatory).');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      date: entryDate,
      title: subject.trim(),
      subject: subject.trim(),
      mood,
      tags,
      content,
      shouldNotDone: shouldNotDone.trim(),
      missedTodo: missedTodo.trim(),
      timeLogs,
      isLocked: true,
      editReason: editingEntry ? specialEditReason : null
    };

    try {
      setSaving(true);
      if (editingEntry) {
        const updated = await updateDiaryApi(editingEntry.id, payload);
        setDiary((prev) => prev.map((d) => (d.id === editingEntry.id ? updated : d)));
        toast('Diary updated (Special Case) and re-locked.');
      } else {
        const created = await createDiaryApi(payload);
        setDiary((prev) => [created, ...prev]);
        toast('Diary entry saved & locked!');
      }
      setEditorOpen(false);
    } catch (err) {
      console.error('Save diary failed:', err);
      setFormError(err.message || 'Failed to save diary entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStar = async (entry) => {
    try {
      const updated = await updateDiaryApi(entry.id, { isStarred: !entry.isStarred });
      setDiary((prev) => prev.map((d) => (d.id === entry.id ? updated : d)));
      if (readingEntry?.id === entry.id) setReadingEntry(updated);
      toast(!entry.isStarred ? 'Bookmarked as favorite memory.' : 'Removed bookmark.');
    } catch (err) {
      toast(`Failed to update bookmark: ${err.message}`);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDiaryApi(deleteTarget.id);
      setDiary((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      if (readingEntry?.id === deleteTarget.id) setReadingEntry(null);
      setDeleteTarget(null);
      toast('Diary entry deleted.');
    } catch (err) {
      toast(`Delete failed: ${err.message}`);
    }
  };

  const getMoodEmoji = (m) => MOODS.find((item) => item.id === m)?.emoji || '📝';

  return (
    <div className="space-y-6">
      {/* Explicit Rich Text Formatting Styles (overrides Tailwind Preflight list/heading resets) */}
      <style>{`
        .diary-rich-content ul {
          list-style-type: disc !important;
          padding-left: 1.5rem !important;
          margin: 0.25rem 0 !important;
        }
        .diary-rich-content ol {
          list-style-type: decimal !important;
          padding-left: 1.5rem !important;
          margin: 0.25rem 0 !important;
        }
        .diary-rich-content li {
          display: list-item !important;
        }
        .diary-rich-content h3 {
          font-size: 1.125rem !important;
          font-weight: 700 !important;
          margin: 0.25rem 0 !important;
        }
        .diary-rich-content blockquote {
          border-left: 3px solid #f59e0b !important;
          padding-left: 0.75rem !important;
          font-style: italic !important;
          opacity: 0.9;
          margin: 0.25rem 0 !important;
        }
      `}</style>

      {/* ================= KPI SUMMARY BAR ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Total Pages</p>
          <p className="text-2xl font-bold mt-1">{stats.total}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">This Month</p>
          <p className="text-2xl font-bold mt-1">{stats.thisMonthCount}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Starred Memories</p>
          <p className="text-2xl font-bold mt-1 text-amber-500">{stats.starredCount}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Special Edits</p>
          <p className="text-2xl font-bold mt-1 text-stone-600 dark:text-stone-300">{stats.editedCount}</p>
        </div>
      </div>

      {/* ================= FILTER & ACTION BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col lg:flex-row gap-3 justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, journal text, reflections, or time logs..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium"
          />
          {monthFilter && (
            <button onClick={() => setMonthFilter('')} className="text-xs text-stone-500 hover:underline">
              Clear
            </button>
          )}

          <select
            value={moodFilter}
            onChange={(e) => setMoodFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium"
          >
            <option value="All">All Moods</option>
            {MOODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.emoji} {m.id}
              </option>
            ))}
          </select>

          <button
            onClick={() => setStarredOnly(!starredOnly)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
              starredOnly
                ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${starredOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
            <span>Starred</span>
          </button>

          <button
            onClick={openNewDiary}
            style={{ background: gradientCSS }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            <span>Write Diary</span>
          </button>
        </div>
      </div>

      {/* ================= DIARY PAGES LIST (RULED NOTEBOOK STYLE) ================= */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-12 text-center">
          <BookOpen className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
          <p className="font-semibold">No diary pages found</p>
          <p className="text-xs text-stone-500 mt-1">Click &quot;Write Diary&quot; to record today&apos;s page.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {filteredEntries.map((entry) => {
            const subj = entry.subject || entry.title;
            return (
              <article
                key={entry.id}
                className="rounded-2xl bg-amber-50/30 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs overflow-hidden"
              >
                {/* Notebook Page Header */}
                <div className="px-5 py-3.5 bg-white dark:bg-stone-900/90 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1 font-semibold text-stone-700 dark:text-stone-200">
                        <CalendarIcon className="w-3.5 h-3.5 text-amber-600" />
                        {formatDateReadable(entry.date)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 font-medium">
                        {getMoodEmoji(entry.mood)} {entry.mood}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-medium"
                        title="Diary pages are immutable by default. Unlock only for special cases."
                      >
                        <Lock className="w-3 h-3 text-emerald-600" /> Locked
                      </span>
                      {entry.editReason && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium"
                          title={`Special Edit Reason: ${entry.editReason}`}
                        >
                          Edited (Special Case)
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold mt-1 tracking-tight">{subj}</h3>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleToggleStar(entry)}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                      title={entry.isStarred ? 'Unstar' : 'Bookmark memory'}
                    >
                      <Star
                        className={`w-4 h-4 ${
                          entry.isStarred ? 'fill-amber-500 text-amber-500' : 'text-stone-400'
                        }`}
                      />
                    </button>
                    <button
                      onClick={() => setReadingEntry(entry)}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
                      title="Open full diary page"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => requestSpecialEdit(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-amber-700"
                      title="Unlock for special-case edit"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Special Edit</span>
                    </button>
                    <button
                      onClick={() => setDeleteTarget(entry)}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-400 hover:text-rose-600"
                      title="Delete entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Ruled Diary Body */}
                <div className="p-5 space-y-4">
                  {/* Time-wise Activity Log (if present) */}
                  {Array.isArray(entry.timeLogs) && entry.timeLogs.length > 0 && (
                    <div className="rounded-xl bg-white/80 dark:bg-stone-800/50 border border-stone-200/80 dark:border-stone-700/70 p-3.5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> Time-wise Day Log
                      </p>
                      <div className="space-y-1.5 border-l-2 border-amber-400/70 pl-3">
                        {entry.timeLogs.map((log, i) => (
                          <div key={i} className="flex items-baseline gap-2.5 text-xs sm:text-sm">
                            <span className="font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0">
                              {log.time}
                            </span>
                            <span className="text-stone-700 dark:text-stone-200">{log.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rich Text Content on Ruled Lines */}
                  <div
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 162, 158, 0.18) 28px)',
                      lineHeight: '28px'
                    }}
                    className="diary-rich-content pl-5 border-l-2 border-rose-300/60 dark:border-rose-700/40 text-sm text-stone-700 dark:text-stone-200 max-w-none"
                    dangerouslySetInnerHTML={{ __html: entry.content }}
                  />

                  {/* Mandatory 2-Column Daily Self-Reflection */}
                  {(entry.shouldNotDone || entry.missedTodo) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                      <div className="rounded-xl p-3.5 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Should NOT Have Done (But Done)
                        </p>
                        <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 whitespace-pre-line">
                          {entry.shouldNotDone || '—'}
                        </p>
                      </div>

                      <div className="rounded-xl p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-1">
                          <CheckSquare className="w-3.5 h-3.5" />
                          Needed To Be Done (Not Completed)
                        </p>
                        <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 whitespace-pre-line">
                          {entry.missedTodo || '—'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Tags & Edit Audit Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/70 dark:border-stone-800">
                    <div className="flex flex-wrap gap-1.5">
                      {(entry.tags || []).map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-600 dark:text-stone-300"
                        >
                          <Tag className="w-3 h-3" /> {t}
                        </span>
                      ))}
                    </div>
                    {entry.editReason && (
                      <p className="text-[11px] text-stone-500 italic">
                        Special edit note: &quot;{entry.editReason}&quot;
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ================= WRITE / SPECIAL-EDIT DIARY MODAL ================= */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl max-h-[94vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-amber-600" />
                  {editingEntry ? 'Special-Case Edit Diary Page' : 'Write Daily Diary Page'}
                </h3>
                {editingEntry && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    Unlocked reason: &quot;{specialEditReason}&quot; — Will re-lock automatically after saving.
                  </p>
                )}
              </div>
              <button
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDiary} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              )}

              {/* Row 1: Date, Mood, Tags */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">
                    Diary Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Mood</label>
                  <select
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  >
                    {MOODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.emoji} {m.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="work, family, reflection"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>
              </div>

              {/* Row 2: Subject */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Subject <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Headline or subject of today's diary page..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
                />
              </div>

              {/* Row 3: Time-wise Diary Log Builder */}
              <div className="rounded-xl border border-stone-200 dark:border-stone-700 p-3.5 bg-stone-50/70 dark:bg-stone-800/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    Time-wise Line Log (Optional — Chronological Diary Lines)
                  </label>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="time"
                    value={newLogTime}
                    onChange={(e) => setNewLogTime(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={newLogText}
                    onChange={(e) => setNewLogText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTimeLogRow();
                      }
                    }}
                    placeholder="e.g. Morning workout completed, Office standup..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={addTimeLogRow}
                    className="px-3.5 py-1.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0"
                  >
                    + Add Line
                  </button>
                </div>

                {timeLogs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {timeLogs.map((log, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-amber-600 shrink-0">{log.time}</span>
                          <span className="truncate">{log.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTimeLogRow(idx)}
                          className="text-stone-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Row 4: Rich Text Editor */}
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Diary Entry (Rich Text) <span className="text-rose-500">*</span>
                </label>
                <RichTextEditor
                  value={content}
                  onChange={setContent}
                  placeholder="Write your day's story, feelings, lessons learned..."
                />
              </div>

              {/* Row 5: Mandatory 2-Column Reflection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl p-3.5 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60">
                  <label className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5 mb-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Which I should NOT do, but it was done <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={shouldNotDone}
                    onChange={(e) => setShouldNotDone(e.target.value)}
                    placeholder="e.g. Scrolled social media late at night, ate junk food..."
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-stone-900 text-xs sm:text-sm focus:outline-none"
                  />
                </div>

                <div className="rounded-xl p-3.5 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60">
                  <label className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-1.5">
                    <CheckSquare className="w-3.5 h-3.5" />
                    Which needs to be done, but NOT done <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={missedTodo}
                    onChange={(e) => setMissedTodo(e.target.value)}
                    placeholder="e.g. Didn't finish chapter 5 revision, missed evening walk..."
                    className="w-full px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-stone-900 text-xs sm:text-sm focus:outline-none"
                  />
                </div>
              </div>

              {/* Submit Row */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <span className="text-[11px] text-stone-500 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  Entry will be locked after saving.
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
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
                    {saving ? 'Saving...' : editingEntry ? 'Save Special Edit' : 'Save & Lock Diary'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= SPECIAL-CASE UNLOCK MODAL ================= */}
      {unlockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-600 mb-2">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="text-base font-bold">Unlock Diary for Special Case?</h3>
            </div>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Diary pages are locked to preserve authentic daily records. Enter a short reason to unlock{' '}
              <strong>&quot;{unlockTarget.subject || unlockTarget.title}&quot;</strong> for editing:
            </p>
            <form onSubmit={confirmSpecialUnlock} className="mt-4 space-y-4">
              <input
                type="text"
                required
                autoFocus
                value={unlockReasonInput}
                onChange={(e) => setUnlockReasonInput(e.target.value)}
                placeholder="e.g. Forgot to add late-night reflection / typo fix"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ background: gradientCSS }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                >
                  Unlock &amp; Edit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= FULL READING VIEW MODAL ================= */}
      {readingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-amber-50/95 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {formatDateReadable(readingEntry.date)} • {getMoodEmoji(readingEntry.mood)} {readingEntry.mood}
                </p>
                <h3 className="text-xl font-bold mt-0.5">{readingEntry.subject || readingEntry.title}</h3>
              </div>
              <button
                onClick={() => setReadingEntry(null)}
                className="p-1.5 rounded-lg hover:bg-stone-200/70 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {Array.isArray(readingEntry.timeLogs) && readingEntry.timeLogs.length > 0 && (
              <div className="rounded-xl bg-white/80 dark:bg-stone-800/60 p-3.5 space-y-1.5 border border-stone-200 dark:border-stone-700">
                <p className="text-xs font-bold text-stone-500 uppercase">Time-wise Log</p>
                {readingEntry.timeLogs.map((l, idx) => (
                  <div key={idx} className="flex gap-3 text-sm">
                    <span className="font-mono font-bold text-amber-600">{l.time}</span>
                    <span>{l.text}</span>
                  </div>
                ))}
              </div>
            )}

            <div
              style={{
                backgroundImage:
                  'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 162, 158, 0.25) 28px)',
                lineHeight: '28px'
              }}
              className="diary-rich-content pl-5 border-l-2 border-rose-400/70 text-sm text-stone-800 dark:text-stone-200 max-w-none"
              dangerouslySetInnerHTML={{ __html: readingEntry.content }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                <p className="text-[11px] font-bold uppercase text-rose-700 dark:text-rose-300 mb-1">
                  Should NOT Have Done (But Done)
                </p>
                <p className="text-sm whitespace-pre-line">{readingEntry.shouldNotDone || '—'}</p>
              </div>
              <div className="rounded-xl p-3.5 bg-amber-100/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                <p className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300 mb-1">
                  Needed To Be Done (Not Completed)
                </p>
                <p className="text-sm whitespace-pre-line">{readingEntry.missedTodo || '—'}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setReadingEntry(null)}
                style={{ background: gradientCSS }}
                className="px-5 py-2 rounded-xl text-white text-xs font-semibold"
              >
                Close Page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold">Delete Diary Page?</h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
              Permanently delete <strong>&quot;{deleteTarget.subject || deleteTarget.title}&quot;</strong>? This cannot be undone.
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