import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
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
  AlertCircle
} from 'lucide-react';

// ============================================================================
// HELPERS
// ============================================================================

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
// ADMIN PANEL PAGE COMPONENT
// ============================================================================

export default function AdminPanelPage({
  currentUser,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);

  // Fetch all registered users from the admin API
  const fetchUsers = async () => {
    setError('');
    try {
      setLoading(true);
      const token = localStorage.getItem('lifelog_token');
      const res = await fetch('/api/auth/admin/users', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load users (HTTP ${res.status})`);
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Update a user's role or account status
  const handleUpdateUser = async (userId, updates) => {
    try {
      setUpdatingId(userId);
      const token = localStorage.getItem('lifelog_token');
      const res = await fetch(`/api/auth/admin/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(updates)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update user.');
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? data : u)));
      toast(`Updated ${data.fullName || data.email}.`);
    } catch (err) {
      toast(`Update failed: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  // Directory KPI counts
  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'active').length;
    const suspended = users.filter((u) => u.status === 'suspended').length;
    const admins = users.filter((u) => u.role === 'admin').length;
    return { total, active, suspended, admins };
  }, [users]);

  // Filtered directory list
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.city || '').toLowerCase().includes(q) ||
        (u.occupation || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* ================= HEADER BANNER ================= */}
      <div
        style={{ background: gradientCSS }}
        className="rounded-3xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/20 text-xs font-semibold mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Administrator Directory</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Admin Panel &amp; User Management</h2>
          <p className="text-xs sm:text-sm text-white/85 mt-1">
            Monitor registered accounts, profile metadata, roles, and account status in real time.
          </p>
        </div>

        <button
          onClick={fetchUsers}
          disabled={loading}
          className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white text-xs font-semibold transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Directory</span>
        </button>
      </div>

      {/* ================= KPI CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl font-bold mt-1">{stats.total}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Active Accounts</span>
            <UserCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">{stats.active}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Suspended</span>
            <UserX className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">{stats.suspended}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Admins</span>
            <ShieldCheck className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">{stats.admins}</p>
        </div>
      </div>

      {/* ================= SEARCH & FILTER BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, city, occupation, or phone..."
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
            <option value="admin">Admins</option>
            <option value="user">Standard Users</option>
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

      {/* ================= ERROR ALERT ================= */}
      {error && (
        <div className="flex items-start gap-2 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* ================= USERS LIST ================= */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-10 text-center text-sm text-stone-500">
            Loading user directory...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-10 text-center">
            <Users className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
            <p className="font-semibold">No matching users found</p>
            <p className="text-xs text-stone-500 mt-1">Try adjusting your search or filters.</p>
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isSelf = currentUser?.id === u.id;
            const isBusy = updatingId === u.id;

            return (
              <div
                key={u.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                {/* Left: User Details */}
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
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                        u.role === 'admin'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                          : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                      }`}
                    >
                      {u.role}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                        u.status === 'active'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : u.status === 'suspended'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>

                  {/* Contact & Profile Metadata */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-500 dark:text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> {u.email}
                    </span>
                    {u.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> {u.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> DOB: {formatDateShort(u.dob)}
                    </span>
                    {u.gender && <span>Gender: {u.gender}</span>}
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
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Last login: {formatDateTime(u.lastLoginAt)}
                    </span>
                    <span>Joined: {formatDateShort(u.createdAt)}</span>
                  </div>
                </div>

                {/* Right: Role & Status Controls */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-100 dark:border-stone-800">
                  <div>
                    <label className="text-[10px] uppercase font-semibold text-stone-400 block mb-0.5">
                      Role
                    </label>
                    <select
                      value={u.role}
                      disabled={isSelf || isBusy}
                      onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold disabled:opacity-50"
                      title={isSelf ? 'You cannot change your own role' : 'Change user role'}
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-semibold text-stone-400 block mb-0.5">
                      Status
                    </label>
                    <select
                      value={u.status}
                      disabled={isSelf || isBusy}
                      onChange={(e) => handleUpdateUser(u.id, { status: e.target.value })}
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold disabled:opacity-50"
                      title={isSelf ? 'You cannot suspend your own account' : 'Change account status'}
                    >
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}