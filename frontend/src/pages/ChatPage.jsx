import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  MessageCircle,
  Send,
  Search,
  Users,
  Check,
  CheckCheck,
  Clock,
  Wifi,
  WifiOff,
  Loader2,
  ArrowLeft,
  MapPin,
  Briefcase,
  Smile,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { api, clearApiCache } from '../api.js';
import { getSocket } from '../socket.js';

// ============================================================================
// CONSTANTS & TIME HELPERS
// ============================================================================

const QUICK_EMOJIS = ['👍', '❤️', '😄', '🎉', '🙏', '🔥', '✅', '💡'];

const formatMessageTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatDateDivider = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const msgKey = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;

  if (msgKey === todayKey) return 'Today';
  if (msgKey === yestKey) return 'Yesterday';
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatContactPreviewTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const now = new Date();
  const isSameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  if (isSameDay) {
    return dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const getInitials = (name, email) => {
  const clean = String(name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    return `${parts[0]?.[0] || ''}${parts[1]?.[0] || ''}`.toUpperCase();
  }
  return String(email || 'U')[0].toUpperCase();
};

// ============================================================================
// MAIN CHAT PAGE COMPONENT
// ============================================================================

export default function ChatPage({
  currentUser,
  onlineUserIds = [],
  onUnreadChange,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const myId = Number(currentUser?.id);

  // Contacts & Selection State
  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [selectedPeerId, setSelectedPeerId] = useState(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [contactFilter, setContactFilter] = useState('all'); // 'all' | 'online' | 'unread'

  // Active Thread Messages State
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);

  // Real-time Socket State
  const [socketStatus, setSocketStatus] = useState('connecting'); // 'connected' | 'connecting' | 'disconnected'
  const [typingPeers, setTypingPeers] = useState({}); // { [userId]: boolean }

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingSentRef = useRef(false);
  const selectedPeerRef = useRef(selectedPeerId);

  useEffect(() => {
    selectedPeerRef.current = selectedPeerId;
  }, [selectedPeerId]);

  const onlineSet = useMemo(() => new Set(onlineUserIds.map(Number)), [onlineUserIds]);

  const selectedPeer = useMemo(
    () => contacts.find((c) => Number(c.id) === Number(selectedPeerId)) || null,
    [contacts, selectedPeerId]
  );

  // Sync total unread count back up to AppShell sidebar badge
  useEffect(() => {
    if (typeof onUnreadChange === 'function') {
      const total = contacts.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
      onUnreadChange(total);
    }
  }, [contacts, onUnreadChange]);

  // ==========================================================================
  // LOAD CONTACTS & CONVERSATION HISTORY
  // ==========================================================================

  const loadContacts = useCallback(async (force = true) => {
    try {
      setLoadingContacts(true);
      const data = await api.getChatContacts({ force });
      const list = Array.isArray(data) ? data : [];
      setContacts(list);
      // Auto-select the first contact on desktop if none selected yet
      setSelectedPeerId((prev) => {
        if (prev && list.some((c) => Number(c.id) === Number(prev))) return prev;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err) {
      toast(`Failed to load contacts: ${err.message}`);
    } finally {
      setLoadingContacts(false);
    }
  }, [toast]);

  useEffect(() => {
    loadContacts(true);
  }, [loadContacts]);

  // Load messages whenever selectedPeerId changes
  useEffect(() => {
    if (!selectedPeerId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);

    api
      .getChatMessages(selectedPeerId)
      .then((rows) => {
        if (cancelled) return;
        setMessages(Array.isArray(rows) ? rows : []);

        // Mark unread messages from this peer as read
        const socket = getSocket();
        if (socket?.connected) {
          socket.emit('chat:read', { peerId: selectedPeerId });
        }
        api.markChatRead(selectedPeerId).catch(() => {});

        setContacts((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(selectedPeerId) ? { ...c, unreadCount: 0 } : c
          )
        );
      })
      .catch((err) => {
        if (!cancelled) toast(`Failed to load messages: ${err.message}`);
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPeerId, toast]);

  // Auto-scroll to bottom when messages or typing state change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingPeers, selectedPeerId]);

  // ==========================================================================
  // SOCKET.IO REAL-TIME LISTENERS
  // ==========================================================================

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    setSocketStatus(socket.connected ? 'connected' : 'connecting');

    const handleConnect = () => setSocketStatus('connected');
    const handleDisconnect = () => setSocketStatus('disconnected');
    const handleConnectError = () => setSocketStatus('connecting');

    const handleIncomingMessage = (msg) => {
      if (!msg || !msg.id) return;
      const senderId = Number(msg.senderId);
      const receiverId = Number(msg.receiverId);
      const peerId = senderId === myId ? receiverId : senderId;
      const activePeer = Number(selectedPeerRef.current);

      clearApiCache();

      // Update active thread if this message belongs to the currently open conversation
      if (peerId === activePeer) {
        setMessages((prev) => {
          // Replace optimistic temp message or deduplicate by real DB id
          const existsById = prev.some((m) => Number(m.id) === Number(msg.id));
          if (existsById) {
            return prev.map((m) => (Number(m.id) === Number(msg.id) ? msg : m));
          }
          if (msg.tempId && prev.some((m) => m.tempId === msg.tempId)) {
            return prev.map((m) => (m.tempId === msg.tempId ? msg : m));
          }
          return [...prev, msg];
        });

        // If the peer sent us a message while we have their chat open, immediately mark it read
        if (senderId === activePeer) {
          socket.emit('chat:read', { peerId: activePeer });
          api.markChatRead(activePeer).catch(() => {});
        }
      }

      // Update contact list preview, sorting, and unread badge
      setContacts((prev) => {
        const updated = prev.map((c) => {
          if (Number(c.id) !== peerId) return c;
          const isIncomingUnread = senderId === peerId && peerId !== activePeer;
          return {
            ...c,
            lastMessage: msg,
            unreadCount: isIncomingUnread ? (Number(c.unreadCount) || 0) + 1 : 0
          };
        });

        return updated.sort((a, b) => {
          const aTime = a.lastMessage?.createdAt || '';
          const bTime = b.lastMessage?.createdAt || '';
          if (aTime !== bTime) return bTime.localeCompare(aTime);
          return (a.fullName || '').localeCompare(b.fullName || '');
        });
      });
    };

    const handleTyping = ({ senderId, isTyping }) => {
      const sid = Number(senderId);
      setTypingPeers((prev) => ({ ...prev, [sid]: Boolean(isTyping) }));
    };

    const handleReadReceipt = ({ readerId, readAt }) => {
      const rid = Number(readerId);
      if (rid === Number(selectedPeerRef.current)) {
        setMessages((prev) =>
          prev.map((m) =>
            Number(m.senderId) === myId && !m.readAt
              ? { ...m, readAt: readAt || new Date().toISOString() }
              : m
          )
        );
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:read_receipt', handleReadReceipt);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:read_receipt', handleReadReceipt);
    };
  }, [myId]);

  // ==========================================================================
  // TYPING INDICATOR & SEND MESSAGE HANDLERS
  // ==========================================================================

  const emitTypingState = (isTyping) => {
    const socket = getSocket();
    if (!socket?.connected || !selectedPeerId) return;
    if (isTypingSentRef.current === isTyping) return;
    isTypingSentRef.current = isTyping;
    socket.emit('chat:typing', { receiverId: selectedPeerId, isTyping });
  };

  const handleDraftChange = (val) => {
    setDraftText(val);
    if (!selectedPeerId) return;

    if (val.trim()) {
      emitTypingState(true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        emitTypingState(false);
      }, 1800);
    } else {
      clearTimeout(typingTimeoutRef.current);
      emitTypingState(false);
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    const content = draftText.trim();
    if (!content || !selectedPeerId || sending) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg = {
      id: tempId,
      tempId,
      senderId: myId,
      receiverId: Number(selectedPeerId),
      content,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: true
    };

    setDraftText('');
    setShowEmojiBar(false);
    clearTimeout(typingTimeoutRef.current);
    emitTypingState(false);
    setMessages((prev) => [...prev, optimisticMsg]);

    const socket = getSocket();

    // Primary path: Real-time WebSocket emit with acknowledgement
    if (socket?.connected) {
      socket.emit(
        'chat:send',
        { receiverId: selectedPeerId, content, tempId },
        (ack) => {
          if (ack?.ok && ack.message) {
            setMessages((prev) =>
              prev.map((m) => (m.tempId === tempId ? ack.message : m))
            );
          } else {
            setMessages((prev) => prev.filter((m) => m.tempId !== tempId));
            toast(ack?.error || 'Failed to send message.');
          }
        }
      );
      return;
    }

    // Fallback path: HTTP POST (wakes up Render Free server if sleeping)
    try {
      setSending(true);
      const saved = await api.sendChatMessage(selectedPeerId, content);
      setMessages((prev) => prev.map((m) => (m.tempId === tempId ? saved : m)));
      setContacts((prev) =>
        prev.map((c) =>
          Number(c.id) === Number(selectedPeerId) ? { ...c, lastMessage: saved } : c
        )
      );
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.tempId !== tempId));
      toast(`Failed to send message: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleSelectContact = (peerId) => {
    setSelectedPeerId(peerId);
    setMobileShowThread(true);
  };

  // ==========================================================================
  // FILTERED CONTACTS & GROUPED MESSAGES WITH DATE DIVIDERS
  // ==========================================================================

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactFilter === 'online' && !onlineSet.has(Number(c.id))) return false;
      if (contactFilter === 'unread' && !(Number(c.unreadCount) > 0)) return false;
      if (!q) return true;
      return (
        (c.fullName || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.occupation || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch, contactFilter, onlineSet]);

  const messagesWithDividers = useMemo(() => {
    const out = [];
    let lastDateLabel = '';
    for (const msg of messages) {
      const label = formatDateDivider(msg.createdAt);
      if (label && label !== lastDateLabel) {
        out.push({ type: 'divider', id: `div-${msg.id}-${label}`, label });
        lastDateLabel = label;
      }
      out.push({ type: 'message', data: msg });
    }
    return out;
  }, [messages]);

  const onlineContactsCount = useMemo(
    () => contacts.filter((c) => onlineSet.has(Number(c.id))).length,
    [contacts, onlineSet]
  );

  const isPeerOnline = selectedPeer ? onlineSet.has(Number(selectedPeer.id)) : false;
  const isPeerTyping = selectedPeer ? Boolean(typingPeers[Number(selectedPeer.id)]) : false;

  return (
    <div className="space-y-4">
      {/* ================= CONNECTION STATUS BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {socketStatus === 'connected' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <Wifi className="w-3.5 h-3.5" />
              <span>Real-Time WebSocket Connected</span>
            </span>
          ) : socketStatus === 'connecting' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Connecting to WebSocket server... (Render Free tier may take ~45s to wake)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Reconnecting... Messages still send via REST fallback</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {onlineContactsCount} online
          </span>
          <button
            type="button"
            onClick={() => loadContacts(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-stone-600 dark:text-stone-300"
            title="Refresh contacts"
          >
            <RefreshCw className={`w-3 h-3 ${loadingContacts ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ================= MAIN SPLIT CHAT WORKSPACE ================= */}
      <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-14.5rem)] min-h-[520px]">
        {/* ================= LEFT SIDEBAR: CONTACTS LIST (4 Cols) ================= */}
        <div
          className={`lg:col-span-4 border-r border-stone-200 dark:border-stone-800 flex flex-col min-h-0 ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Search & Filter Pills */}
          <div className="p-4 border-b border-stone-100 dark:border-stone-800 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="Search people by name, city, role..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5">
              {[
                { id: 'all', label: `All (${contacts.length})` },
                { id: 'online', label: `Online (${onlineContactsCount})` },
                {
                  id: 'unread',
                  label: `Unread (${contacts.filter((c) => c.unreadCount > 0).length})`
                }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setContactFilter(tab.id)}
                  style={contactFilter === tab.id ? { background: gradientCSS } : undefined}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    contactFilter === tab.id
                      ? 'text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Contacts Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800/70">
            {loadingContacts ? (
              <div className="p-8 text-center text-xs text-stone-500">Loading directory...</div>
            ) : filteredContacts.length === 0 ? (
              <div className="p-8 text-center space-y-1">
                <Users className="w-8 h-8 text-stone-300 dark:text-stone-700 mx-auto" />
                <p className="text-sm font-semibold">No contacts found</p>
                <p className="text-xs text-stone-500">
                  Register another user account to test live 1-to-1 messaging.
                </p>
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = Number(contact.id) === Number(selectedPeerId);
                const isOnline = onlineSet.has(Number(contact.id));
                const isTyping = Boolean(typingPeers[Number(contact.id)]);
                const unread = Number(contact.unreadCount) || 0;

                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handleSelectContact(contact.id)}
                    className={`w-full p-3.5 text-left flex items-center gap-3 transition-colors ${
                      isSelected
                        ? 'bg-amber-50/80 dark:bg-amber-950/25'
                        : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                    }`}
                  >
                    {/* Avatar + Online Presence Dot */}
                    <div className="relative shrink-0">
                      <div
                        style={isSelected ? { background: gradientCSS } : undefined}
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm ${
                          isSelected
                            ? 'text-white shadow-xs'
                            : 'bg-stone-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        {getInitials(contact.fullName, contact.email)}
                      </div>
                      <span
                        title={isOnline ? 'Online' : 'Offline'}
                        className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-stone-900 ${
                          isOnline ? 'bg-emerald-500' : 'bg-stone-400'
                        }`}
                      />
                    </div>

                    {/* Name & Last Message Snippet */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold truncate">{contact.fullName}</p>
                        {contact.lastMessage?.createdAt && (
                          <span className="text-[11px] text-stone-400 shrink-0">
                            {formatContactPreviewTime(contact.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        {isTyping ? (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                            typing...
                          </span>
                        ) : contact.lastMessage ? (
                          <p
                            className={`text-xs truncate ${
                              unread > 0
                                ? 'font-semibold text-stone-900 dark:text-stone-100'
                                : 'text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            {Number(contact.lastMessage.senderId) === myId ? 'You: ' : ''}
                            {contact.lastMessage.content}
                          </p>
                        ) : (
                          <p className="text-xs text-stone-400 truncate">
                            {contact.occupation || contact.city || 'Start a conversation'}
                          </p>
                        )}

                        {unread > 0 && (
                          <span
                            style={{ background: gradientCSS }}
                            className="px-2 py-0.5 rounded-full text-white text-[10px] font-bold shrink-0"
                          >
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ================= RIGHT PANE: ACTIVE CONVERSATION THREAD (8 Cols) ================= */}
        <div
          className={`lg:col-span-8 flex flex-col min-h-0 bg-stone-50/50 dark:bg-stone-950/40 ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!selectedPeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div
                style={{ background: gradientCSS }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md mb-3"
              >
                <MessageCircle className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold">LifeLog Real-Time Messenger</h3>
              <p className="text-xs sm:text-sm text-stone-500 max-w-sm mt-1">
                Select a contact from the left directory to send instant WebSocket messages with read receipts.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                    title="Back to contacts"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="relative shrink-0">
                    <div
                      style={{ background: gradientCSS }}
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-sm"
                    >
                      {getInitials(selectedPeer.fullName, selectedPeer.email)}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-stone-900 ${
                        isPeerOnline ? 'bg-emerald-500' : 'bg-stone-400'
                      }`}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm sm:text-base truncate">
                        {selectedPeer.fullName}
                      </h3>
                      {selectedPeer.role === 'admin' && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase">
                          Admin
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      {isPeerTyping ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          typing...
                        </span>
                      ) : (
                        <span
                          className={`font-semibold ${
                            isPeerOnline ? 'text-emerald-600 dark:text-emerald-400' : ''
                          }`}
                        >
                          {isPeerOnline ? 'Online' : 'Offline'}
                        </span>
                      )}
                      {selectedPeer.city && (
                        <span className="inline-flex items-center gap-0.5">
                          • <MapPin className="w-3 h-3" /> {selectedPeer.city}
                        </span>
                      )}
                      {selectedPeer.occupation && (
                        <span className="hidden sm:inline-flex items-center gap-0.5">
                          • <Briefcase className="w-3 h-3" /> {selectedPeer.occupation}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
                {loadingMessages ? (
                  <div className="h-full flex items-center justify-center text-xs text-stone-500">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Loading conversation...
                  </div>
                ) : messagesWithDividers.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6">
                    <Sparkles className="w-8 h-8 text-amber-500 mb-2" />
                    <p className="text-sm font-semibold">
                      Say hello to {selectedPeer.firstName || selectedPeer.fullName}!
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      Messages are delivered instantly over WebSockets and saved in PostgreSQL.
                    </p>
                  </div>
                ) : (
                  messagesWithDividers.map((item) => {
                    if (item.type === 'divider') {
                      return (
                        <div key={item.id} className="flex justify-center my-3">
                          <span className="px-3 py-1 rounded-full bg-stone-200/80 dark:bg-stone-800 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                            {item.label}
                          </span>
                        </div>
                      );
                    }

                    const msg = item.data;
                    const isMine = Number(msg.senderId) === myId;

                    return (
                      <div
                        key={msg.id || msg.tempId}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          style={isMine ? { background: gradientCSS } : undefined}
                          className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-xs ${
                            isMine
                              ? 'text-white rounded-br-sm'
                              : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 rounded-bl-sm'
                          }`}
                        >
                          <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.content}
                          </p>

                          <div
                            className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                              isMine ? 'text-white/80' : 'text-stone-400'
                            }`}
                          >
                            <span>{formatMessageTime(msg.createdAt)}</span>
                            {isMine && (
                              <span title={msg.readAt ? 'Read' : msg.pending ? 'Sending' : 'Delivered'}>
                                {msg.pending ? (
                                  <Clock className="w-3 h-3" />
                                ) : msg.readAt ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Emoji Bar (Expandable) */}
              {showEmojiBar && (
                <div className="px-4 py-2 bg-white dark:bg-stone-900 border-t border-stone-100 dark:border-stone-800 flex items-center gap-1.5 overflow-x-auto">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleDraftChange(`${draftText}${em}`)}
                      className="px-2.5 py-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-base transition-transform hover:scale-110"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {/* Message Input Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-end gap-2"
              >
                <button
                  type="button"
                  onClick={() => setShowEmojiBar((prev) => !prev)}
                  className={`p-2.5 rounded-xl border transition-colors shrink-0 ${
                    showEmojiBar
                      ? 'border-amber-400 bg-amber-50 text-amber-600 dark:bg-amber-950/40'
                      : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                  title="Quick emojis"
                >
                  <Smile className="w-4 h-4" />
                </button>

                <textarea
                  rows={1}
                  value={draftText}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message ${selectedPeer.firstName || selectedPeer.fullName}... (Enter to send)`}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none resize-none max-h-28"
                />

                <button
                  type="submit"
                  disabled={!draftText.trim() || sending}
                  style={{ background: gradientCSS }}
                  className="px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-xs hover:opacity-95 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}