import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  UserCheck,
  UserX,
  Ban,
  Check,
  X,
  Search,
  Users,
  MessageCircle,
  Video,
  RefreshCw,
  Loader2,
  ShieldAlert
} from 'lucide-react';
import { api } from '../api.js';
import { getSocket } from '../socket.js';

export default function ConnectionsPage({
  onlineUserIds = [],
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify = () => {}
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState('accepted'); // 'accepted' | 'incoming' | 'outgoing' | 'discover' | 'blocked'
  const [data, setData] = useState({
    accepted: [],
    incoming: [],
    outgoing: [],
    blocked: [],
    discover: [],
    counts: { accepted: 0, incoming: 0, outgoing: 0, blocked: 0, discover: 0 }
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');

  const onlineSet = useMemo(() => new Set(onlineUserIds.map(Number)), [onlineUserIds]);

  const loadData = useCallback(
    async (force = false) => {
      try {
        setLoading(true);
        const res = await api.getConnections({ force });
        if (res) setData(res);
      } catch (err) {
        notify(`Failed to load connections: ${err.message}`);
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadData();
    const socket = getSocket();
    if (!socket) return;
    const onUpdated = () => loadData(true);
    socket.on('connections:updated', onUpdated);
    return () => socket.off('connections:updated', onUpdated);
  }, [loadData]);

  const runAction = async (peerId, fn, successMsg) => {
    try {
      setBusyId(peerId);
      await fn();
      notify(successMsg);
      await loadData(true);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const tabs = [
    { id: 'accepted', label: 'Connections', count: data.counts?.accepted || 0 },
    { id: 'incoming', label: 'Requests Received', count: data.counts?.incoming || 0 },
    { id: 'outgoing', label: 'Requests Sent', count: data.counts?.outgoing || 0 },
    { id: 'discover', label: 'All Users', count: data.counts?.discover || 0 },
    { id: 'blocked', label: 'Blocked', count: data.counts?.blocked || 0 }
  ];

  const list = useMemo(() => {
    const raw = data[tab] || [];
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (u) =>
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.city || '').toLowerCase().includes(q)
    );
  }, [data, tab, search]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-600" />
            <span>Connections &amp; Access Control</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Send and approve connection requests before chatting or starting video calls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              style={active ? { background: gradientCSS } : undefined}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'text-white shadow-xs'
                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                  active ? 'bg-white/25 text-white' : 'bg-stone-100 dark:bg-stone-800'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users by name, email, or city..."
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs sm:text-sm focus:outline-none"
        />
      </div>

      {/* Cards */}
      {loading && list.length === 0 ? (
        <div className="py-10 flex items-center justify-center text-xs text-stone-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          Loading users...
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-10 text-center text-sm text-stone-500">
          No users in this section right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((u) => {
            const isOnline = onlineSet.has(Number(u.id));
            const busy = busyId === u.id;
            return (
              <div
                key={u.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="relative w-11 h-11 rounded-2xl bg-stone-200 dark:bg-stone-800 flex items-center justify-center font-bold text-sm shrink-0">
                    {(u.firstName?.[0] || u.email?.[0] || 'U').toUpperCase()}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-stone-900 ${
                        isOnline ? 'bg-emerald-500' : 'bg-stone-400'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm truncate">{u.fullName}</h3>
                    <p className="text-xs text-stone-500 truncate">{u.email}</p>
                    {(u.occupation || u.city) && (
                      <p className="text-[11px] text-stone-400 truncate mt-0.5">
                        {[u.occupation, u.city].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Contextual Actions */}
                <div className="flex flex-wrap gap-2">
                  {tab === 'accepted' && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate('/chat')}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/video')}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" /> Call
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            u.id,
                            () => api.removeConnection(u.id),
                            `Removed ${u.fullName} from connections.`
                          )
                        }
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-rose-600 cursor-pointer"
                        title="Remove connection"
                      >
                        <UserX className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(u.id, () => api.blockUser(u.id), `Blocked ${u.fullName}.`)
                        }
                        className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Block user"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    </>
                  )}

                  {tab === 'incoming' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            u.id,
                            () => api.respondConnectionRequest(u.id, 'accept'),
                            `Connected with ${u.fullName}!`
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            u.id,
                            () => api.respondConnectionRequest(u.id, 'decline'),
                            `Declined request from ${u.fullName}.`
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-semibold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(u.id, () => api.blockUser(u.id), `Blocked ${u.fullName}.`)
                        }
                        className="p-2 rounded-xl border border-rose-200 text-rose-600 cursor-pointer"
                        title="Block user"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    </>
                  )}

                  {tab === 'outgoing' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          u.id,
                          () => api.removeConnection(u.id),
                          `Cancelled request to ${u.fullName}.`
                        )
                      }
                      className="w-full py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  )}

                  {tab === 'discover' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            u.id,
                            () => api.sendConnectionRequest(u.id),
                            `Connection request sent to ${u.fullName}!`
                          )
                        }
                        style={{ background: gradientCSS }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Connect
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(u.id, () => api.blockUser(u.id), `Blocked ${u.fullName}.`)
                        }
                        className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Block user"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    </>
                  )}

                  {tab === 'blocked' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(u.id, () => api.unblockUser(u.id), `Unblocked ${u.fullName}.`)
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> Unblock User
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}