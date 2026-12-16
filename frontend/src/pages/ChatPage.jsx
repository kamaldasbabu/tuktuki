import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Send,
  Search,
  MessageCircle,
  Check,
  CheckCheck,
  Clock,
  Wifi,
  WifiOff,
  Loader2,
  ArrowLeft,
  Smile,
  RefreshCw,
  Sparkles,
  ChevronUp,
  EyeOff
} from 'lucide-react';
import { api, clearApiCache } from '../api.js';
import { getSocket } from '../socket.js';

// ============================================================================
// CONSTANTS & FORMATTING HELPERS
// ============================================================================

const CHAT_PAGE_SIZE = 50;
const MANUAL_OFFLINE_STORAGE_KEY = 'lifelog_chat_manual_offline';

const QUICK_EMOJIS = [
  '👋', '😊', '😂', '❤️', '👍', '🙏', '🎉', '🔥',
  '✨', '✅', '🚀', '💡', '📅', '💰', '☕', '🤝'
];

/**
 * Formats an ISO timestamp into a short HH:MM local time string.
 */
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

/**
 * Formats a relative timestamp for the contacts sidebar preview.
 */
const formatSidebarTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';

  const now = new Date();
  const isToday =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  if (isToday) {
    return dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short'
  });
};

/**
 * Returns a human-friendly date divider label ('Today', 'Yesterday', or '16 Dec 2026').
 */
const getDateDividerLabel = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diffDays = Math.round((todayStart - msgStart) / 86400000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

/**
 * Extracts 1-2 uppercase initials from a contact's name or email.
 */
const getInitials = (person) => {
  if (!person) return 'U';
  const f = (person.firstName || '').trim()[0] || '';
  const l = (person.lastName || '').trim()[0] || '';
  if (f || l) return `${f}${l}`.toUpperCase();
  return (person.email || 'U').trim()[0].toUpperCase();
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
  const myId = Number(currentUser?.id || 0);

  // Contacts & Active Conversation State
  const [contacts, setContacts] = useState([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPeerId, setSelectedPeerId] = useState(null);

  // Messages & Pagination State (Last 50 + Load Older)
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);

  // Composer & Presence State
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [socketStatus, setSocketStatus] = useState('connecting'); // 'connected' | 'connecting' | 'disconnected'
  const [typingPeers, setTypingPeers] = useState({}); // { [userId]: boolean }
  const [manualOffline, setManualOffline] = useState(
    () => localStorage.getItem(MANUAL_OFFLINE_STORAGE_KEY) === 'true'
  );

  // Refs for Scroll Anchoring, Typing Debounce & Fresh Socket Closures
  const selectedPeerRef = useRef(selectedPeerId);
  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const shouldScrollToBottomRef = useRef(true);
  const typingTimeoutRef = useRef(null);
  const isTypingSentRef = useRef(false);

  useEffect(() => {
    selectedPeerRef.current = selectedPeerId;
  }, [selectedPeerId]);

  // Keep global sidebar unread badge synchronized with contacts state
  useEffect(() => {
    if (!contactsLoaded || !onUnreadChange) return;
    const totalUnread = contacts.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
    onUnreadChange(totalUnread);
  }, [contacts, contactsLoaded, onUnreadChange]);

  // ==========================================================================
  // LOAD CONTACTS DIRECTORY
  // ==========================================================================

  const loadContacts = useCallback(
    async (force = false) => {
      try {
        setLoadingContacts(true);
        const list = await api.getChatContacts({ force });
        const safeList = Array.isArray(list) ? list : [];
        setContacts(safeList);
        setContactsLoaded(true);

        // On desktop screens, auto-select the first contact if none is selected yet
        if (!selectedPeerRef.current && safeList.length > 0 && window.innerWidth >= 768) {
          setSelectedPeerId(safeList[0].id);
        }
      } catch (err) {
        toast(`Failed to load contacts: ${err.message}`);
      } finally {
        setLoadingContacts(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  // ==========================================================================
  // LOAD LAST 50 MESSAGES FOR ACTIVE CONVERSATION
  // ==========================================================================

  useEffect(() => {
    if (!selectedPeerId) {
      setMessages([]);
      setHasMoreMessages(false);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    setHasMoreMessages(false);
    shouldScrollToBottomRef.current = true;

    api
      .getChatMessages(selectedPeerId, { limit: CHAT_PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res)
          ? res
          : Array.isArray(res?.messages)
          ? res.messages
          : [];
        setMessages(rows);
        setHasMoreMessages(Boolean(res?.hasMore));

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

  // Auto-scroll to bottom when initial thread loads, new messages arrive, or peer is typing
  useEffect(() => {
    if (!shouldScrollToBottomRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingPeers, selectedPeerId]);

  // ==========================================================================
  // LOAD OLDER MESSAGES PAGINATION (50 PER CLICK)
  // ==========================================================================

  const handleLoadOlderMessages = async () => {
    if (!selectedPeerId || loadingOlder || !hasMoreMessages || messages.length === 0) return;

    const oldestNumericMsg = messages.find((m) => Number.isFinite(Number(m.id)));
    if (!oldestNumericMsg) return;

    const container = messagesContainerRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    const prevScrollTop = container ? container.scrollTop : 0;

    try {
      setLoadingOlder(true);
      shouldScrollToBottomRef.current = false;

      const res = await api.getChatMessages(selectedPeerId, {
        limit: CHAT_PAGE_SIZE,
        beforeId: oldestNumericMsg.id
      });

      const olderRows = Array.isArray(res)
        ? res
        : Array.isArray(res?.messages)
        ? res.messages
        : [];

      setHasMoreMessages(Boolean(res?.hasMore));

      if (olderRows.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => Number(m.id)));
          const uniqueOlder = olderRows.filter((m) => !existingIds.has(Number(m.id)));
          return [...uniqueOlder, ...prev];
        });

        // Keep user's visual viewport anchored at the same message after prepending
        requestAnimationFrame(() => {
          if (messagesContainerRef.current) {
            const newScrollHeight = messagesContainerRef.current.scrollHeight;
            messagesContainerRef.current.scrollTop =
              prevScrollTop + (newScrollHeight - prevScrollHeight);
          }
          shouldScrollToBottomRef.current = true;
        });
      } else {
        shouldScrollToBottomRef.current = true;
      }
    } catch (err) {
      shouldScrollToBottomRef.current = true;
      toast(`Failed to load older messages: ${err.message}`);
    } finally {
      setLoadingOlder(false);
    }
  };

  // ==========================================================================
  // SOCKET.IO REAL-TIME LISTENERS
  // ==========================================================================

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    setSocketStatus(socket.connected ? 'connected' : 'connecting');

    const handleConnect = () => {
      setSocketStatus('connected');
      const isManualOff = localStorage.getItem(MANUAL_OFFLINE_STORAGE_KEY) === 'true';
      socket.emit('chat:set_presence', { appearOffline: isManualOff });
    };

    const handleDisconnect = () => setSocketStatus('disconnected');
    const handleConnectError = () => setSocketStatus('connecting');

    if (socket.connected) {
      handleConnect();
    }

    const handleIncomingMessage = (msg) => {
      if (!msg || !msg.id) return;
      const senderId = Number(msg.senderId);
      const receiverId = Number(msg.receiverId);
      const peerId = senderId === myId ? receiverId : senderId;
      const activePeer = Number(selectedPeerRef.current);

      clearApiCache();

      // Update active conversation thread if this message belongs to the open peer
      if (peerId === activePeer) {
        shouldScrollToBottomRef.current = true;
        setMessages((prev) => {
          // Replace optimistic pending message if tempId matches
          if (msg.tempId && prev.some((m) => m.tempId === msg.tempId)) {
            return prev.map((m) => (m.tempId === msg.tempId ? { ...msg, pending: false } : m));
          }
          // Avoid duplicates if already inserted
          if (prev.some((m) => Number(m.id) === Number(msg.id))) {
            return prev;
          }
          return [...prev, msg];
        });

        // Acknowledge read receipt immediately if incoming from the active peer
        if (senderId === activePeer) {
          socket.emit('chat:read', { peerId: activePeer });
          api.markChatRead(activePeer).catch(() => {});
        }
      }

      // Update contacts preview & unread badge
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

        // Sort contacts so latest active conversation floats to top
        return [...updated].sort((a, b) => {
          const aTime = a.lastMessage?.createdAt || '';
          const bTime = b.lastMessage?.createdAt || '';
          if (aTime !== bTime) return bTime.localeCompare(aTime);
          return (a.fullName || '').localeCompare(b.fullName || '');
        });
      });
    };

    const handleTyping = ({ senderId, isTyping }) => {
      setTypingPeers((prev) => ({
        ...prev,
        [Number(senderId)]: Boolean(isTyping)
      }));
    };

    const handleReadReceipt = ({ readerId, readAt }) => {
      if (Number(readerId) === Number(selectedPeerRef.current)) {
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
  // MANUAL OFFLINE CHECKBOX, TYPING INDICATOR & SEND MESSAGE HANDLERS
  // ==========================================================================

  const handleToggleManualOffline = (checked) => {
    setManualOffline(checked);
    localStorage.setItem(MANUAL_OFFLINE_STORAGE_KEY, String(checked));

    const socket = getSocket();
    if (socket?.connected) {
      if (checked && isTypingSentRef.current && selectedPeerId) {
        isTypingSentRef.current = false;
        socket.emit('chat:typing', { receiverId: selectedPeerId, isTyping: false });
      }
      socket.emit('chat:set_presence', { appearOffline: checked });
    }

    toast(
      checked
        ? 'You now appear Offline to other users.'
        : 'You are back Online and visible to contacts.'
    );
  };

  const emitTypingState = (isTyping) => {
    const socket = getSocket();
    if (!socket?.connected || !selectedPeerId) return;
    // Suppress outgoing typing indicator while appearing manually offline
    if (manualOffline && isTyping) return;
    if (isTypingSentRef.current === isTyping) return;
    isTypingSentRef.current = isTyping;
    socket.emit('chat:typing', { receiverId: selectedPeerId, isTyping });
  };

  const handleDraftChange = (val) => {
    setDraftText(val);
    if (!selectedPeerId) return;

    if (val.trim().length > 0) {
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

    const peerId = Number(selectedPeerId);
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const optimisticMsg = {
      id: tempId,
      tempId,
      senderId: myId,
      receiverId: peerId,
      content,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: true
    };

    setDraftText('');
    setShowEmojiBar(false);
    clearTimeout(typingTimeoutRef.current);
    emitTypingState(false);
    shouldScrollToBottomRef.current = true;
    setMessages((prev) => [...prev, optimisticMsg]);

    const socket = getSocket();

    // Primary transport: real-time Socket.IO with acknowledgement
    if (socket?.connected) {
      socket.emit('chat:send', { receiverId: peerId, content, tempId }, async (ack) => {
        if (ack?.ok && ack?.message) {
          setMessages((prev) =>
            prev.map((m) => (m.tempId === tempId ? { ...ack.message, pending: false } : m))
          );
        } else {
          // Fallback to REST API if socket ack reported an error
          try {
            const saved = await api.sendChatMessage(peerId, content);
            setMessages((prev) =>
              prev.map((m) => (m.tempId === tempId ? { ...saved, pending: false } : m))
            );
          } catch (err) {
            setMessages((prev) => prev.filter((m) => m.tempId !== tempId));
            toast(`Failed to send message: ${err.message}`);
          }
        }
      });
      return;
    }

    // Fallback transport: REST POST (e.g., while Render cold-starts WebSocket)
    try {
      setSending(true);
      const saved = await api.sendChatMessage(peerId, content);
      setMessages((prev) =>
        prev.map((m) => (m.tempId === tempId ? { ...saved, pending: false } : m))
      );
      setContacts((prev) =>
        prev.map((c) => (Number(c.id) === peerId ? { ...c, lastMessage: saved } : c))
      );
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.tempId !== tempId));
      toast(`Failed to send message: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // ==========================================================================
  // DERIVED VIEW DATA (FILTERED CONTACTS & MESSAGE DATE DIVIDERS)
  // ==========================================================================

  const onlineSet = useMemo(() => new Set(onlineUserIds.map(Number)), [onlineUserIds]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        (c.fullName || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.occupation || '').toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  const selectedPeer = useMemo(
    () => contacts.find((c) => Number(c.id) === Number(selectedPeerId)) || null,
    [contacts, selectedPeerId]
  );

  const isPeerOnline = selectedPeer ? onlineSet.has(Number(selectedPeer.id)) : false;
  const isPeerTyping = selectedPeer ? Boolean(typingPeers[Number(selectedPeer.id)]) : false;

  // Group messages with date dividers
  const messagesWithDividers = useMemo(() => {
    const items = [];
    let lastLabel = '';
    for (const msg of messages) {
      const label = getDateDividerLabel(msg.createdAt);
      if (label && label !== lastLabel) {
        items.push({ type: 'divider', id: `div-${label}-${msg.id}`, label });
        lastLabel = label;
      }
      items.push({ type: 'message', data: msg });
    }
    return items;
  }, [messages]);

  const onlineContactsCount = useMemo(
    () => contacts.filter((c) => onlineSet.has(Number(c.id))).length,
    [contacts, onlineSet]
  );

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <div className="space-y-4">
      {/* ================= CONNECTION STATUS & MANUAL OFFLINE BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {manualOffline ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-semibold">
              <EyeOff className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
              <span>Appearing Offline (Manual Stealth Mode)</span>
            </span>
          ) : socketStatus === 'connected' ? (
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

        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
          {/* Manual Offline Checkbox */}
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 cursor-pointer select-none font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors">
            <input
              type="checkbox"
              checked={manualOffline}
              onChange={(e) => handleToggleManualOffline(e.target.checked)}
              className="rounded accent-amber-600 cursor-pointer"
            />
            <span>Appear Offline</span>
          </label>

          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {onlineContactsCount} online
          </span>

          <button
            type="button"
            onClick={() => loadContacts(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-stone-600 dark:text-stone-300 cursor-pointer"
            title="Refresh contacts"
          >
            <RefreshCw className={`w-3 h-3 ${loadingContacts ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ================= MAIN SPLIT CHAT WORKSPACE ================= */}
      <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-13.5rem)] min-h-[540px]">
        {/* ================= LEFT PANE: CONTACTS SIDEBAR ================= */}
        <div
          className={`md:col-span-4 lg:col-span-4 border-r border-stone-200 dark:border-stone-800 flex flex-col min-h-0 ${
            selectedPeerId ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Search Header */}
          <div className="p-4 border-b border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-amber-600" />
                <span>Direct Messages</span>
              </h2>
              <span className="text-xs text-stone-400 font-medium">{contacts.length} members</span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people by name or city..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none"
              />
            </div>
          </div>

          {/* Contacts Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800/80">
            {loadingContacts && contacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500 flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                <span>Loading members...</span>
              </div>
            ) : filteredContacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                No active members match your search.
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
                    onClick={() => setSelectedPeerId(contact.id)}
                    className={`w-full p-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50/80 dark:bg-amber-950/30'
                        : 'hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    {/* Avatar + Online Presence Dot */}
                    <div className="relative shrink-0">
                      <div
                        style={isSelected ? { background: gradientCSS } : undefined}
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center text-sm font-bold ${
                          isSelected
                            ? 'text-white shadow-xs'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        {getInitials(contact)}
                      </div>
                      <span
                        title={isOnline ? 'Online' : 'Offline'}
                        className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-stone-900 ${
                          isOnline ? 'bg-emerald-500' : 'bg-stone-300 dark:bg-stone-600'
                        }`}
                      />
                    </div>

                    {/* Name & Last Message Preview */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold truncate">{contact.fullName}</p>
                        {contact.lastMessage?.createdAt && (
                          <span className="text-[11px] text-stone-400 shrink-0">
                            {formatSidebarTime(contact.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                          {isTyping ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              typing...
                            </span>
                          ) : contact.lastMessage ? (
                            <>
                              {Number(contact.lastMessage.senderId) === myId ? 'You: ' : ''}
                              {contact.lastMessage.content}
                            </>
                          ) : (
                            <span className="italic text-stone-400">
                              {contact.occupation || contact.city || 'Start a conversation'}
                            </span>
                          )}
                        </p>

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

        {/* ================= RIGHT PANE: ACTIVE CONVERSATION THREAD ================= */}
        <div
          className={`md:col-span-8 lg:col-span-8 flex flex-col min-h-0 bg-stone-50/50 dark:bg-stone-950/40 ${
            !selectedPeerId ? 'hidden md:flex' : 'flex'
          }`}
        >
          {!selectedPeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div
                style={{ background: gradientCSS }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md mb-4"
              >
                <MessageCircle className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold">LifeLog Real-Time Chat</h3>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-sm mt-1">
                Select a member from the left panel to send instant WebSocket messages backed by PostgreSQL.
              </p>
            </div>
          ) : (
            <>
              {/* Active Peer Header */}
              <div className="px-4 py-3.5 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPeerId(null)}
                    className="md:hidden p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                    title="Back to contacts"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="relative shrink-0">
                    <div
                      style={{ background: gradientCSS }}
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-white text-sm font-bold"
                    >
                      {getInitials(selectedPeer)}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-stone-900 ${
                        isPeerOnline ? 'bg-emerald-500' : 'bg-stone-300 dark:bg-stone-600'
                      }`}
                    />
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base truncate">
                      {selectedPeer.fullName}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      {isPeerTyping ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          typing...
                        </span>
                      ) : isPeerOnline ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          Online now
                        </span>
                      ) : (
                        <span>
                          Offline
                          {selectedPeer.city ? ` • ${selectedPeer.city}` : ''}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {selectedPeer.role === 'admin' && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold uppercase shrink-0">
                    Admin
                  </span>
                )}
              </div>

              {/* Messages Feed */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3"
              >
                {loadingMessages ? (
                  <div className="h-full flex items-center justify-center text-xs text-stone-500">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Loading last {CHAT_PAGE_SIZE} messages...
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
                  <>
                    {/* Load Older Messages Button (50 per page) */}
                    {hasMoreMessages && (
                      <div className="flex justify-center pb-2">
                        <button
                          type="button"
                          onClick={handleLoadOlderMessages}
                          disabled={loadingOlder}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-600 dark:text-stone-300 shadow-xs hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {loadingOlder ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Loading older messages...</span>
                            </>
                          ) : (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Load older messages ({CHAT_PAGE_SIZE})</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {messagesWithDividers.map((item) => {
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
                                <span
                                  title={
                                    msg.readAt ? 'Read' : msg.pending ? 'Sending' : 'Delivered'
                                  }
                                >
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
                    })}
                  </>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Emoji Bar (Expandable) */}
              {showEmojiBar && (
                <div className="px-4 py-2 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex flex-wrap gap-1.5">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleDraftChange(`${draftText}${emoji}`)}
                      className="w-8 h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-base transition-transform hover:scale-110 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {/* Message Input Composer (Spacious Multi-Line Textarea) */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 space-y-2"
              >
                <div className="flex items-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowEmojiBar((prev) => !prev)}
                    className={`p-3 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                      showEmojiBar
                        ? 'border-amber-400 bg-amber-50 text-amber-600 dark:bg-amber-950/40'
                        : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                    title="Quick emojis"
                  >
                    <Smile className="w-4 h-4" />
                  </button>

                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={draftText}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Write a message to ${selectedPeer.firstName || selectedPeer.fullName}...`}
                    className="flex-1 px-3.5 py-2.5 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-y min-h-[82px] max-h-44 leading-relaxed"
                  />

                  <button
                    type="submit"
                    disabled={!draftText.trim() || sending}
                    style={{ background: gradientCSS }}
                    className="px-4 py-3 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-xs hover:opacity-95 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>

                <div className="flex items-center justify-between px-1 text-[11px] text-stone-400">
                  <span>Press Enter to send • Shift + Enter for new line</span>
                  <span>{draftText.length}/4000</span>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}