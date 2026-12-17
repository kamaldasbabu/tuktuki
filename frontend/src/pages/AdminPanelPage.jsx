import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldCheck,
  Crown,
  Flame,
  Users,
  UserCheck,
  UserX,
  Search,
  RefreshCw,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Calendar,
  Clock,
  AlertCircle,
  Sliders,
  Layers,
  Power,
  Check,
  X,
  CreditCard,
  Activity
} from 'lucide-react';
import { api } from '../api.js';

// ============================================================================
// ROLE METADATA & HELPERS
// ============================================================================

const ROLE_LEVELS = {
  user: 1,
  admin: 2,
  super_admin: 3,
  god: 4
};

const ROLE_BADGE_STYLES = {
  god: {
    label: 'GOD',
    cls: 'bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 text-white shadow-xs',
    icon: Flame
  },
  super_admin: {
    label: 'SUPER ADMIN',
    cls: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300 dark:border-purple-700',
    icon: Crown
  },
  admin: {
    label: 'ADMIN',
    cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    icon: ShieldCheck
  },
  user: {
    label: 'USER',
    cls: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
    icon: Users
  }
};

const formatDateShort = (val) => {
  if (!val) return '—';
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return String(val).slice(0, 10);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatDateTime = (val) => {
  if (!val) return 'Never';
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// ============================================================================
// MULTI-TIER GOVERNANCE DASHBOARD (ADMIN / SUPER ADMIN / GOD)
// ============================================================================

export default function AdminPanelPage({
  currentUser,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const myRole = currentUser?.role || 'user';
  const myLevel = ROLE_LEVELS[myRole] || 1;
  const isSuperAdminOrGod = myLevel >= ROLE_LEVELS.super_admin;
  const isGod = myRole === 'god';

  // Active Dashboard Tab: 'users' | 'plans' | 'god_console'
  const [activeTab, setActiveTab] = useState('users');

  // Directory & Governance Data State
  const [users, setUsers] = useState([]);
  const [overview, setOverview] = useState(null);
  const [plans, setPlans] = useState([]);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [globalServices, setGlobalServices] = useState({});

  // UI & Filter State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);

  // Per-User Custom Service Overrides Modal State
  const [customServiceUser, setCustomServiceUser] = useState(null);
  const [customServiceDraft, setCustomServiceDraft] = useState({});

  // ==========================================================================
  // LOAD DIRECTORY, PLANS & GOVERNANCE OVERVIEW
  // ==========================================================================

  const loadGovernanceData = useCallback(
    async (force = false) => {
      setError('');
      try {
        setLoading(true);
        const [usersList, plansRes, govRes] = await Promise.all([
          api.getAdminUsers({ force }),
          api.getSubscriptionPlans({ force }),
          isSuperAdminOrGod ? api.getGovernanceOverview({ force }).catch(() => null) : null
        ]);

        setUsers(Array.isArray(usersList) ? usersList : []);
        setPlans(Array.isArray(plansRes?.plans) ? plansRes.plans : []);
        setServiceCatalog(Array.isArray(plansRes?.serviceCatalog) ? plansRes.serviceCatalog : []);

        if (govRes) {
          setOverview(govRes);
          setGlobalServices(govRes.globalServices || {});
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [isSuperAdminOrGod]
  );

  useEffect(() => {
    loadGovernanceData();
  }, [loadGovernanceData]);

  // ==========================================================================
  // USER GOVERNANCE ACTIONS
  // ==========================================================================

  const canModifyUser = (targetUser) => {
    if (!targetUser || targetUser.id === currentUser?.id) return false;
    const targetLevel = ROLE_LEVELS[targetUser.role] || 1;
    if (isGod) return true;
    if (myRole === 'super_admin') return targetLevel < ROLE_LEVELS.god;
    if (myRole === 'admin') return targetLevel === ROLE_LEVELS.user;
    return false;
  };

  const assignableRoles = useMemo(() => {
    if (isGod) return ['user', 'admin', 'super_admin', 'god'];
    if (myRole === 'super_admin') return ['user', 'admin', 'super_admin'];
    return ['user'];
  }, [isGod, myRole]);

  const handleUpdateUser = async (userId, updates) => {
    try {
      setUpdatingId(userId);
      const updated = await api.updateAdminUser(userId, updates);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      toast(`Updated ${updated.fullName || updated.email}.`);
    } catch (err) {
      toast(`Governance update failed: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const openCustomServicesModal = (u) => {
    setCustomServiceUser(u);
    setCustomServiceDraft({ ...(u.customServices || {}) });
  };

  const cycleCustomServiceState = (serviceId) => {
    setCustomServiceDraft((prev) => {
      const current = prev[serviceId];
      const next = { ...prev };
      // Cycle: Inherit from Plan (undefined) -> Force Enable (true) -> Force Disable (false) -> Inherit
      if (current === undefined) next[serviceId] = true;
      else if (current === true) next[serviceId] = false;
      else delete next[serviceId];
      return next;
    });
  };

  const handleSaveCustomServices = async () => {
    if (!customServiceUser) return;
    await handleUpdateUser(customServiceUser.id, { customServices: customServiceDraft });
    setCustomServiceUser(null);
  };

  // ==========================================================================
  // SUBSCRIPTION PLAN & GOD-TIER GLOBAL SERVICE CONTROLS
  // ==========================================================================

  const handleTogglePlanService = async (plan, serviceId) => {
    const nextServices = {
      ...(plan.services || {}),
      [serviceId]: !plan.services?.[serviceId]
    };
    try {
      const updated = await api.updatePlanConfig(plan.id, { services: nextServices });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? updated : p)));
      toast(`Updated ${plan.name} entitlements.`);
    } catch (err) {
      toast(`Failed to update plan: ${err.message}`);
    }
  };

  const handleToggleGlobalService = async (key) => {
    const nextFlags = {
      ...globalServices,
      [key]: !globalServices[key]
    };
    try {
      const updated = await api.updateGlobalServices(nextFlags);
      setGlobalServices(updated);
      toast(`Global flag "${key}" set to ${updated[key] ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err) {
      toast(`God console update failed: ${err.message}`);
    }
  };

  // ==========================================================================
  // KPI METRICS & FILTERED USERS
  // ==========================================================================

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'active').length;
    const paidSubscribers = users.filter(
      (u) => u.subscriptionPlan && u.subscriptionPlan !== 'free'
    ).length;
    const elevatedCount = users.filter((u) => (ROLE_LEVELS[u.role] || 1) >= 2).length;
    return { total, active, paidSubscribers, elevatedCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (planFilter !== 'all' && (u.subscriptionPlan || 'free') !== planFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.city || '').toLowerCase().includes(q) ||
        (u.occupation || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, planFilter, statusFilter]);

  const MyRoleMeta = ROLE_BADGE_STYLES[myRole] || ROLE_BADGE_STYLES.admin;
  const MyRoleIcon = MyRoleMeta.icon;

  return (
    <div className="space-y-6">
      {/* ================= ROLE-AWARE COMMAND BANNER ================= */}
      <div
        style={{ background: gradientCSS }}
        className="rounded-3xl p-6 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider mb-2">
            <MyRoleIcon className="w-3.5 h-3.5" />
            <span>{MyRoleMeta.label} Command Center</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            {isGod
              ? 'God Role — Root Platform & Service Architecture'
              : isSuperAdminOrGod
              ? 'Super Admin — Platform Governance & Subscriptions'
              : 'Admin Panel — User & Subscription Directory'}
          </h2>
          <p className="text-xs sm:text-sm text-white/85 mt-1 max-w-2xl">
            {isGod
              ? 'Full authority over User, Admin, Super Admin, and God roles, subscription tiers, custom per-user service overrides, and global kill-switches.'
              : isSuperAdminOrGod
              ? 'Manage Admin promotions, configure subscription plan entitlements, and inspect system-wide telemetry.'
              : 'Manage standard workspace users, account status, and subscription assignments.'}
          </p>
        </div>

        <button
          onClick={() => loadGovernanceData(true)}
          disabled={loading}
          className="self-start lg:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Telemetry</span>
        </button>
      </div>

      {/* ================= KPI SUMMARY CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Total Accounts</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl font-bold mt-1">{stats.total}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Active Users</span>
            <UserCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {stats.active}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Pro / Enterprise</span>
            <CreditCard className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {stats.paidSubscribers}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Admin / Super / God</span>
            <Crown className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-purple-600 dark:text-purple-400">
            {stats.elevatedCount}
          </p>
        </div>
      </div>

      {/* ================= ROLE-BASED NAVIGATION TABS ================= */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          style={activeTab === 'users' ? { background: gradientCSS } : undefined}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'users'
              ? 'text-white shadow-xs'
              : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Users, Roles &amp; Custom Services</span>
        </button>

        {isSuperAdminOrGod && (
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            style={activeTab === 'plans' ? { background: gradientCSS } : undefined}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'plans'
                ? 'text-white shadow-xs'
                : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Subscription Plans &amp; Telemetry (Super Admin)</span>
          </button>
        )}

        {isGod && (
          <button
            type="button"
            onClick={() => setActiveTab('god_console')}
            style={activeTab === 'god_console' ? { background: gradientCSS } : undefined}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'god_console'
                ? 'text-white shadow-xs'
                : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>God Console &amp; Global Kill-Switches</span>
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: USERS, ROLES, SUBSCRIPTIONS & CUSTOM SERVICE OVERRIDES        */}
      {/* ==================================================================== */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, city, or occupation..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
              >
                <option value="all">All Roles</option>
                <option value="user">User</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
                <option value="god">God</option>
              </select>

              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
              >
                <option value="all">All Plans</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>

          {/* Users List */}
          <div className="space-y-3">
            {filteredUsers.map((u) => {
              const isSelf = currentUser?.id === u.id;
              const editable = canModifyUser(u);
              const isBusy = updatingId === u.id;
              const roleMeta = ROLE_BADGE_STYLES[u.role] || ROLE_BADGE_STYLES.user;
              const customOverrideCount = Object.keys(u.customServices || {}).length;

              return (
                <div
                  key={u.id}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                >
                  {/* User Info */}
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-base">
                        {u.fullName || `${u.firstName} ${u.lastName}`}
                      </h3>

                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold uppercase">
                          You
                        </span>
                      )}

                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold ${roleMeta.cls}`}>
                        {roleMeta.label}
                      </span>

                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800 capitalize">
                        Plan: {u.subscriptionPlan || 'free'}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                          u.status === 'active'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                        }`}
                      >
                        {u.status}
                      </span>

                      {customOverrideCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                          {customOverrideCount} Custom Service Override{customOverrideCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5" /> {u.email}
                      </span>
                      {u.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" /> {u.phone}
                        </span>
                      )}
                      {u.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" /> {u.city}
                        </span>
                      )}
                      {u.occupation && (
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5" /> {u.occupation}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Last login: {formatDateTime(u.lastLoginAt)}
                      </span>
                    </div>
                  </div>

                  {/* Governance Controls */}
                  <div className="flex flex-wrap items-end gap-2.5 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-stone-100 dark:border-stone-800">
                    {/* Role Dropdown */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">
                        Role
                      </label>
                      <select
                        value={u.role}
                        disabled={!editable || isBusy}
                        onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                        className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold disabled:opacity-50"
                      >
                        {Array.from(new Set([u.role, ...assignableRoles])).map((r) => (
                          <option key={r} value={r}>
                            {r.replace('_', ' ').toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Subscription Plan Dropdown */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">
                        Subscription
                      </label>
                      <select
                        value={u.subscriptionPlan || 'free'}
                        disabled={!editable || isBusy}
                        onChange={(e) =>
                          handleUpdateUser(u.id, { subscriptionPlan: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold disabled:opacity-50"
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Account Status */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">
                        Status
                      </label>
                      <select
                        value={u.status}
                        disabled={!editable || isBusy}
                        onChange={(e) => handleUpdateUser(u.id, { status: e.target.value })}
                        className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold disabled:opacity-50"
                      >
                        <option value="active">Active</option>
                        <option value="pending">Pending</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </div>

                    {/* Custom Per-User Services Button */}
                    <button
                      type="button"
                      disabled={!editable || isBusy}
                      onClick={() => openCustomServicesModal(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      title="Grant or revoke individual services for this user"
                    >
                      <Sliders className="w-3.5 h-3.5 text-amber-600" />
                      <span>Custom Services</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: SUPER ADMIN — SUBSCRIPTION PLANS & SYSTEM TELEMETRY           */}
      {/* ==================================================================== */}
      {activeTab === 'plans' && isSuperAdminOrGod && (
        <div className="space-y-6">
          {/* System-Wide Record Telemetry */}
          {overview?.counts && (
            <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-purple-600" />
                <span>Platform Database Telemetry</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {Object.entries(overview.counts).map(([key, val]) => (
                  <div
                    key={key}
                    className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/70"
                  >
                    <p className="text-[11px] uppercase font-bold text-stone-400">{key}</p>
                    <p className="text-xl font-bold mt-0.5">{val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Plan Entitlements Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-lg">{plan.name}</h4>
                    <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                      ₹{plan.priceMonthly}/mo
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">{plan.description}</p>

                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                      Included Services (Click to Toggle)
                    </p>
                    {serviceCatalog.map((svc) => {
                      const enabled = Boolean(plan.services?.[svc.id]);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => handleTogglePlanService(plan, svc.id)}
                          className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            enabled
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-stone-200 dark:border-stone-800 text-stone-400'
                          }`}
                        >
                          <span>{svc.label}</span>
                          {enabled ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: GOD ROLE CONSOLE — GLOBAL SERVICE KILL-SWITCHES               */}
      {/* ==================================================================== */}
      {activeTab === 'god_console' && isGod && (
        <div className="rounded-3xl bg-white dark:bg-stone-900 border border-amber-400/50 p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold uppercase">
                God-Tier Exclusive Controls
              </span>
              <h3 className="text-xl font-bold mt-1.5">Global Service Kill-Switches &amp; Maintenance Mode</h3>
              <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
                Instantly enable or disable any microservice across the entire platform for all users and subscription tiers.
              </p>
            </div>
          </div>

          {/* Global Maintenance Mode Banner Toggle */}
          <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 flex items-center justify-between gap-4">
            <div>
              <h4 className="font-bold text-sm text-rose-800 dark:text-rose-300">
                Platform Maintenance Mode
              </h4>
              <p className="text-xs text-rose-700/80 dark:text-rose-400 mt-0.5">
                Blocks standard users and admins from non-essential services while keeping Super Admin &amp; God accounts active.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleToggleGlobalService('maintenance_mode')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                globalServices.maintenance_mode
                  ? 'bg-rose-600 text-white'
                  : 'bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{globalServices.maintenance_mode ? 'MAINTENANCE ON' : 'NORMAL OPERATION'}</span>
            </button>
          </div>

          {/* Per-Service Global Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {serviceCatalog.map((svc) => {
              const isEnabled = globalServices[svc.id] !== false;
              return (
                <div
                  key={svc.id}
                  className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      {svc.category}
                    </span>
                    <h4 className="font-bold text-sm">{svc.label}</h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleGlobalService(svc.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      isEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {isEnabled ? 'ACTIVE' : 'KILLED'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* CUSTOM PER-USER SERVICE OVERRIDES MODAL                              */}
      {/* ==================================================================== */}
      {customServiceUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Custom Service Overrides</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {customServiceUser.fullName} (Plan: {customServiceUser.subscriptionPlan || 'free'})
                </p>
              </div>
              <button
                onClick={() => setCustomServiceUser(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-stone-500">
              Click any service to cycle between <strong>Inherit from Plan</strong>,{' '}
              <strong className="text-emerald-600">Force Grant</strong>, and{' '}
              <strong className="text-rose-600">Force Revoke</strong>.
            </p>

            <div className="space-y-2">
              {serviceCatalog.map((svc) => {
                const state = customServiceDraft[svc.id];
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => cycleCustomServiceState(svc.id)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-between text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"
                  >
                    <span>{svc.label}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-md font-bold ${
                        state === true
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : state === false
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                      }`}
                    >
                      {state === true
                        ? 'Force Granted'
                        : state === false
                        ? 'Force Revoked'
                        : 'Plan Default'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomServiceUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomServices}
                style={{ background: gradientCSS }}
                className="px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              >
                Save Overrides
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}