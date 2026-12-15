import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Palette,
  Type,
  Wallet,
  Calendar,
  Heart,
  Phone,
  MapPin,
  Briefcase,
  Mail,
  ShieldCheck,
  Check,
  Sliders,
  Sun,
  Moon,
  Sparkles,
  CalendarPlus,
  Save
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// THEME, FONT STYLE & FONT SIZE PRESETS
// ============================================================================

export const GRADIENT_PRESETS = [
  { id: 'warm-amber', name: 'Warm Amber', c1: '#f59e0b', c2: '#ea580c', c3: '#e11d48', useThird: false, angle: 135 },
  { id: 'indigo-violet', name: 'Indigo Violet', c1: '#6366f1', c2: '#a855f7', c3: '#ec4899', useThird: false, angle: 135 },
  { id: 'ocean-breeze', name: 'Ocean Breeze', c1: '#0284c7', c2: '#06b6d4', c3: '#10b981', useThird: false, angle: 135 },
  { id: 'sunset-glow', name: 'Sunset Glow', c1: '#f97316', c2: '#f43f5e', c3: '#a855f7', useThird: false, angle: 135 },
  { id: 'emerald-mint', name: 'Emerald Mint', c1: '#059669', c2: '#14b8a6', c3: '#06b6d4', useThird: false, angle: 135 },
  { id: 'royal-berry', name: 'Royal Berry', c1: '#9333ea', c2: '#e11d48', c3: '#f59e0b', useThird: false, angle: 135 },
  { id: 'midnight-aurora', name: 'Midnight Aurora', c1: '#312e81', c2: '#0f766e', c3: '#4f46e5', useThird: true, angle: 135 },
  { id: 'rose-quartz', name: 'Rose Quartz', c1: '#ec4899', c2: '#f43f5e', c3: '#fb923c', useThird: false, angle: 135 }
];

export const FONT_FAMILIES = [
  {
    id: 'inter',
    name: 'Inter (Clean Sans)',
    category: 'Modern UI',
    stack: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    sample: 'Balanced, crisp readability for daily tasks, notes, and numbers.'
  },
  {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    category: 'Geometric Sans',
    stack: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
    sample: 'Friendly geometric curves with a modern personal-dashboard feel.'
  },
  {
    id: 'poppins',
    name: 'Poppins',
    category: 'Rounded Modern',
    stack: "'Poppins', 'Inter', system-ui, sans-serif",
    sample: 'Rounded, expressive letterforms for clean cards and headings.'
  },
  {
    id: 'playfair',
    name: 'Playfair Display',
    category: 'Editorial Serif',
    stack: "'Playfair Display', Georgia, 'Times New Roman', serif",
    sample: 'Classic journal and book-inspired elegance for reflective writing.'
  },
  {
    id: 'lora',
    name: 'Lora Serif',
    category: 'Literary Diary',
    stack: "'Lora', Georgia, Cambria, serif",
    sample: 'Warm, contemporary literary serif ideal for long-form diary pages.'
  },
  {
    id: 'jetbrains',
    name: 'JetBrains Mono',
    category: 'Developer Mono',
    stack: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    sample: 'Precision monospaced alignment for planners, logs, and budgets.'
  }
];

export const FONT_SIZES = [
  { id: 'sm', label: 'Compact', px: '14px', desc: 'Dense view — fits more cards & rows on screen' },
  { id: 'base', label: 'Default', px: '16px', desc: 'Standard comfortable reading size' },
  { id: 'lg', label: 'Comfortable', px: '17px', desc: 'Slightly larger text for relaxed reading' },
  { id: 'xl', label: 'Large', px: '18px', desc: 'High-legibility typography across all pages' }
];

const buildGradientCSS = (cfg) => {
  if (!cfg) return 'linear-gradient(135deg, #f59e0b, #ea580c)';
  const stops = cfg.useThird ? `${cfg.c1}, ${cfg.c3}, ${cfg.c2}` : `${cfg.c1}, ${cfg.c2}`;
  return `linear-gradient(${cfg.angle || 135}deg, ${stops})`;
};

// ============================================================================
// DATE & MILESTONE COUNTDOWN HELPERS
// ============================================================================

const formatDateReadable = (iso) => {
  if (!iso) return 'Not set';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 'Not set';
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
};

const getNextMilestoneInfo = (isoDate) => {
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
  const yearsCount = nextYear - y;
  return { daysAway, yearsCount, nextDateISO: `${nextYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
};

// ============================================================================
// MAIN SETTINGS & PROFILE PAGE COMPONENT
// ============================================================================

export default function SettingsPage({
  user,
  setUser,
  gradientConfig,
  setGradientConfig,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  fontFamily = 'inter',
  setFontFamily,
  fontSize = 'base',
  setFontSize,
  darkMode = false,
  setDarkMode,
  monthlyBudget = 45000,
  setMonthlyBudget,
  setEvents,
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const [activeSection, setActiveSection] = useState('profile');

  // Profile Form State
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [dob, setDob] = useState(user?.dob || '');
  const [anniversaryDate, setAnniversaryDate] = useState(user?.anniversaryDate || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [gender, setGender] = useState(user?.gender || 'Prefer not to say');
  const [city, setCity] = useState(user?.city || '');
  const [occupation, setOccupation] = useState(user?.occupation || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingEvents, setSyncingEvents] = useState(false);

  // Sync local form if user prop updates asynchronously
  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName || '');
    setLastName(user.lastName || '');
    setDob(user.dob || '');
    setAnniversaryDate(user.anniversaryDate || '');
    setPhone(user.phone || '');
    setGender(user.gender || 'Prefer not to say');
    setCity(user.city || '');
    setOccupation(user.occupation || '');
    setBio(user.bio || '');
  }, [user]);

  const birthdayInfo = useMemo(() => getNextMilestoneInfo(dob), [dob]);
  const anniversaryInfo = useMemo(() => getNextMilestoneInfo(anniversaryDate), [anniversaryDate]);

  // ==========================================================================
  // HANDLERS
  // ==========================================================================

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !dob) {
      toast('First name, last name, and date of birth are required.');
      return;
    }

    try {
      setSavingProfile(true);
      const res = await api.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dob,
        anniversaryDate: anniversaryDate || null,
        phone: phone.trim(),
        gender,
        city: city.trim(),
        occupation: occupation.trim(),
        bio: bio.trim()
      });

      if (res?.user) {
        localStorage.setItem('lifelog_user', JSON.stringify(res.user));
        if (setUser) setUser(res.user);
      }
      toast('Profile & personal milestones updated!');
    } catch (err) {
      toast(`Failed to update profile: ${err.message}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSyncDatesToEventStore = async () => {
    if (!dob && !anniversaryDate) {
      toast('Please set your Date of Birth or Anniversary Date first.');
      return;
    }

    try {
      setSyncingEvents(true);
      const createdList = [];

      if (birthdayInfo) {
        const ev = await api.createEvent({
          title: `${firstName || 'My'}'s Birthday 🎂`,
          date: birthdayInfo.nextDateISO,
          time: '09:00',
          endTime: '22:00',
          category: 'Birthday',
          priority: 'Important',
          recurrence: 'Yearly',
          reminder: true,
          reminderMinutes: 1440,
          note: `Auto-synced from Profile (DOB: ${formatDateReadable(dob)})`
        });
        createdList.push(ev);
      }

      if (anniversaryInfo) {
        const ev = await api.createEvent({
          title: `${firstName || 'Our'}'s Anniversary 💍`,
          date: anniversaryInfo.nextDateISO,
          time: '19:00',
          endTime: '22:30',
          category: 'Anniversary',
          priority: 'Important',
          recurrence: 'Yearly',
          reminder: true,
          reminderMinutes: 1440,
          note: `Auto-synced from Profile (Anniversary: ${formatDateReadable(anniversaryDate)})`
        });
        createdList.push(ev);
      }

      if (setEvents && createdList.length > 0) {
        setEvents((prev) => [...prev, ...createdList]);
      }
      toast(
        `Added ${createdList.length} yearly reminder${createdList.length > 1 ? 's' : ''} to Event Store!`
      );
    } catch (err) {
      toast(`Failed to sync dates: ${err.message}`);
    } finally {
      setSyncingEvents(false);
    }
  };

  const handleSaveGradientSetting = async (nextConfig, toastLabel) => {
    setGradientConfig(nextConfig);
    try {
      await api.updateSetting('gradient_theme', nextConfig);
      if (toastLabel) toast(toastLabel);
    } catch {
      // Saved locally even if offline
    }
  };

  const handleFontFamilyChange = async (nextFontId) => {
    if (setFontFamily) setFontFamily(nextFontId);
    const chosen = FONT_FAMILIES.find((f) => f.id === nextFontId);
    try {
      await api.updateSetting('font_family', nextFontId);
      toast(`Font style set to ${chosen?.name || nextFontId}.`);
    } catch {
      toast(`Font style updated locally.`);
    }
  };

  const handleFontSizeChange = async (nextSizeId) => {
    if (setFontSize) setFontSize(nextSizeId);
    const chosen = FONT_SIZES.find((s) => s.id === nextSizeId);
    try {
      await api.updateSetting('font_size', nextSizeId);
      toast(`Font size set to ${chosen?.label || nextSizeId} (${chosen?.px || ''}).`);
    } catch {
      toast(`Font size updated locally.`);
    }
  };

  const handleSaveBudget = async () => {
    try {
      await api.updateSetting('monthly_budget', Number(monthlyBudget) || 0);
      toast('Monthly spend budget saved.');
    } catch (err) {
      toast(`Failed to save budget: ${err.message}`);
    }
  };

  const SECTIONS = [
    { id: 'profile', label: 'Profile & Milestones', icon: User },
    { id: 'theme', label: 'Gradient & Colors', icon: Palette },
    { id: 'typography', label: 'Font Style & Size', icon: Type },
    { id: 'workspace', label: 'Budget & Display', icon: Wallet }
  ];

  return (
    <div className="space-y-6">
      {/* ================= TOP PROFILE OVERVIEW BANNER ================= */}
      <div
        style={{ background: gradientCSS }}
        className="rounded-3xl p-6 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-xl font-bold shrink-0 ring-2 ring-white/40">
            {(firstName?.[0] || user?.email?.[0] || 'U').toUpperCase()}
            {(lastName?.[0] || '').toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                {firstName} {lastName}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase">
                {user?.role || 'user'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-white/85 truncate mt-0.5">
              {user?.email} {city ? `• ${city}` : ''} {occupation ? `• ${occupation}` : ''}
            </p>
          </div>
        </div>

        {/* Birthday & Anniversary Countdown Pills */}
        <div className="flex flex-wrap gap-2">
          {birthdayInfo && (
            <div className="px-3.5 py-2 rounded-2xl bg-white/15 backdrop-blur-xs text-xs">
              <span className="opacity-80 block">Next Birthday</span>
              <span className="font-bold">
                {birthdayInfo.daysAway === 0
                  ? 'Today! 🎂'
                  : `In ${birthdayInfo.daysAway} days (Turning ${birthdayInfo.yearsCount})`}
              </span>
            </div>
          )}
          {anniversaryInfo && (
            <div className="px-3.5 py-2 rounded-2xl bg-white/15 backdrop-blur-xs text-xs">
              <span className="opacity-80 block">Next Anniversary</span>
              <span className="font-bold">
                {anniversaryInfo.daysAway === 0
                  ? 'Today! 💍'
                  : `In ${anniversaryInfo.daysAway} days (${anniversaryInfo.yearsCount} yrs)`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ================= SECTION NAVIGATION TABS ================= */}
      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => setActiveSection(sec.id)}
              style={active ? { background: gradientCSS } : undefined}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all ${
                active
                  ? 'text-white shadow-sm'
                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= SECTION 1: USER PROFILE & ANNIVERSARY ================= */}
      {activeSection === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Profile Summary Card (4 Cols) */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4 h-fit">
            <h3 className="font-bold text-base flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Profile Summary</span>
            </h3>

            <div className="space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-2 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Email
                </span>
                <span className="font-semibold truncate max-w-[180px]">{user?.email}</span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" /> Date of Birth
                </span>
                <span className="font-semibold">{formatDateReadable(dob)}</span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500" /> Anniversary
                </span>
                <span className="font-semibold">{formatDateReadable(anniversaryDate)}</span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> Phone
                </span>
                <span className="font-semibold">{phone || 'Not set'}</span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-stone-100 dark:border-stone-800">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> City
                </span>
                <span className="font-semibold">{city || 'Not set'}</span>
              </div>

              <div className="flex items-center justify-between py-2">
                <span className="text-stone-500 inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" /> Occupation
                </span>
                <span className="font-semibold">{occupation || 'Not set'}</span>
              </div>
            </div>

            {bio && (
              <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 text-xs text-stone-600 dark:text-stone-300 italic">
                &quot;{bio}&quot;
              </div>
            )}

            <button
              type="button"
              onClick={handleSyncDatesToEventStore}
              disabled={syncingEvents || (!dob && !anniversaryDate)}
              className="w-full py-2.5 px-3 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CalendarPlus className="w-4 h-4 text-amber-600" />
              <span>
                {syncingEvents
                  ? 'Syncing to Calendar...'
                  : 'Add Birthday & Anniversary to Event Store'}
              </span>
            </button>
          </div>

          {/* Edit Profile Form (8 Cols) */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-5"
          >
            <div>
              <h3 className="font-bold text-base">Edit Personal Profile &amp; Special Dates</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Update your personal information, birthday, anniversary date, and bio.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  First Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Last Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Date of Birth <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 flex items-center gap-1.5 mb-1">
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  <span>Anniversary Date (Optional)</span>
                </label>
                <input
                  type="date"
                  value={anniversaryDate}
                  onChange={(e) => setAnniversaryDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  City / Location
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Kolkata"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">Occupation</label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-500 block mb-1">
                Personal Motto / Bio (Optional)
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Write a short note about your life vision or personal mantra..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                style={{ background: gradientCSS }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-xs hover:opacity-95 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingProfile ? 'Saving Profile...' : 'Save Profile Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= SECTION 2: GRADIENT THEME & CUSTOM COLORS ================= */}
      {activeSection === 'theme' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Curated Presets (7 Cols) */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="font-bold text-base">Curated Gradient Themes</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Pick a preset or fine-tune your own custom gradient colors on the right.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GRADIENT_PRESETS.map((preset) => {
                const isSelected = gradientConfig?.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleSaveGradientSetting(
                        {
                          ...gradientConfig,
                          presetId: preset.id,
                          c1: preset.c1,
                          c2: preset.c2,
                          c3: preset.c3,
                          useThird: preset.useThird,
                          angle: preset.angle
                        },
                        `Applied "${preset.name}" gradient theme.`
                      )
                    }
                    className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-stone-900 dark:border-white bg-stone-50 dark:bg-stone-800 ring-1 ring-stone-900/20 dark:ring-white/30'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        style={{ background: buildGradientCSS(preset) }}
                        className="w-10 h-10 rounded-xl shrink-0 shadow-xs"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{preset.name}</p>
                        <p className="text-[11px] font-mono text-stone-400 uppercase">
                          {preset.c1} → {preset.c2}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Picker Builder (5 Cols) */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-base">Custom Gradient Color Builder</h3>
            </div>

            {/* Live Preview Box */}
            <div
              style={{ background: gradientCSS }}
              className="h-24 rounded-2xl p-4 text-white flex flex-col justify-end shadow-md"
            >
              <span className="text-xs opacity-85">Live Theme Preview</span>
              <span className="font-bold text-base">Buttons, Highlights &amp; Active Tabs</span>
            </div>

            {/* Color Pickers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  Start Color (Color 1)
                </label>
                <div className="flex items-center gap-2 p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800">
                  <input
                    type="color"
                    value={gradientConfig?.c1 || '#f59e0b'}
                    onChange={(e) =>
                      handleSaveGradientSetting({
                        ...gradientConfig,
                        presetId: 'custom',
                        c1: e.target.value
                      })
                    }
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent"
                  />
                  <span className="text-xs font-mono uppercase">{gradientConfig?.c1}</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">
                  End Color (Color 2)
                </label>
                <div className="flex items-center gap-2 p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800">
                  <input
                    type="color"
                    value={gradientConfig?.c2 || '#ea580c'}
                    onChange={(e) =>
                      handleSaveGradientSetting({
                        ...gradientConfig,
                        presetId: 'custom',
                        c2: e.target.value
                      })
                    }
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent"
                  />
                  <span className="text-xs font-mono uppercase">{gradientConfig?.c2}</span>
                </div>
              </div>
            </div>

            {/* Optional 3rd Color */}
            <div className="space-y-2">
              <label className="flex items-center justify-between cursor-pointer text-xs font-semibold">
                <span>Enable 3rd Midpoint Color</span>
                <input
                  type="checkbox"
                  checked={Boolean(gradientConfig?.useThird)}
                  onChange={(e) =>
                    handleSaveGradientSetting({
                      ...gradientConfig,
                      presetId: 'custom',
                      useThird: e.target.checked
                    })
                  }
                  className="rounded"
                />
              </label>

              {gradientConfig?.useThird && (
                <div className="flex items-center gap-2 p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800">
                  <input
                    type="color"
                    value={gradientConfig?.c3 || '#e11d48'}
                    onChange={(e) =>
                      handleSaveGradientSetting({
                        ...gradientConfig,
                        presetId: 'custom',
                        c3: e.target.value
                      })
                    }
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent"
                  />
                  <span className="text-xs font-mono uppercase">{gradientConfig?.c3}</span>
                </div>
              )}
            </div>

            {/* Gradient Angle */}
            <div>
              <label className="text-xs font-semibold text-stone-500 block mb-1.5">
                Gradient Angle
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[45, 90, 135, 180].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => handleSaveGradientSetting({ ...gradientConfig, angle: deg })}
                    className={`py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      (gradientConfig?.angle || 135) === deg
                        ? 'border-stone-900 dark:border-white bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                        : 'border-stone-200 dark:border-stone-700 text-stone-500'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SECTION 3: FONT STYLE & FONT SIZE ================= */}
      {activeSection === 'typography' && (
        <div className="space-y-6">
          {/* Font Size Scale Selector */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="font-bold text-base">Application Font Size</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Adjusts text scale across all pages, diary entries, tasks, and tables.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {FONT_SIZES.map((sz) => {
                const selected = fontSize === sz.id;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => handleFontSizeChange(sz.id)}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      selected
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-400'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{sz.label}</span>
                      <span className="px-2 py-0.5 rounded-md bg-stone-200/80 dark:bg-stone-800 text-[11px] font-mono font-bold">
                        {sz.px}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">{sz.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Family Selector */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="font-bold text-base">Application Font Style</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Choose the typeface used throughout your personal workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {FONT_FAMILIES.map((font) => {
                const selected = fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => handleFontFamilyChange(font.id)}
                    style={{ fontFamily: font.stack }}
                    className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between space-y-3 ${
                      selected
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-400'
                        : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          {font.category}
                        </span>
                        <h4 className="text-base font-bold mt-0.5">{font.name}</h4>
                      </div>
                      {selected && <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-1" />}
                    </div>

                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {font.sample}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= SECTION 4: BUDGET & DISPLAY PREFERENCES ================= */}
      {activeSection === 'workspace' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Appearance Mode */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Color Mode</span>
            </h3>
            <p className="text-xs text-stone-500">
              Switch between crisp daylight mode and low-glare dark mode.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDarkMode && setDarkMode(false)}
                className={`p-3.5 rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
                  !darkMode
                    ? 'border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-400'
                    : 'border-stone-200 dark:border-stone-700 text-stone-500'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-500" />
                <span>Light Mode</span>
              </button>

              <button
                type="button"
                onClick={() => setDarkMode && setDarkMode(true)}
                className={`p-3.5 rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
                  darkMode
                    ? 'border-amber-500 bg-stone-800 text-white ring-1 ring-amber-400'
                    : 'border-stone-200 dark:border-stone-700 text-stone-500'
                }`}
              >
                <Moon className="w-4 h-4 text-amber-400" />
                <span>Dark Mode</span>
              </button>
            </div>
          </div>

          {/* Monthly Spend Budget */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-600" />
              <span>Monthly Spend Budget (₹)</span>
            </h3>
            <p className="text-xs text-stone-500">
              Used by Spend Analyzer and Today Dashboard to track monthly expense limits.
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="500"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget && setMonthlyBudget(Number(e.target.value) || 0)}
                className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold"
              />
              <button
                type="button"
                onClick={handleSaveBudget}
                style={{ background: gradientCSS }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-xs hover:opacity-95"
              >
                Save Budget
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}