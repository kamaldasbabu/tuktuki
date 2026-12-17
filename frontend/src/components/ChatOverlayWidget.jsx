import React, { useState, useEffect, useRef } from 'react';
import { MessageCircle, X, Send, ArrowLeft, Loader2 } from 'lucide-react';
import { api } from '../api.js';
import { getSocket } from '../socket.js';

export default function ChatOverlayWidget({
  currentUser,
  unreadCount = 0,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)'
}) {
  const myId = Number(currentUser?.id || 0);
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [peer, setPeer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    api
      .getChatContacts({ force: true })
      .then((list) => setContacts(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !peer) return;
    setLoading(true);
    api
      .getChatMessages(peer.id, { limit: 30 })
      .then((res) => setMessages(Array.isArray(res?.messages) ? res.messages : []))
      .finally(() => setLoading(false));
  }, [open, peer]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !open || !peer) return;
    const onMsg = (msg) => {
      if (
        (Number(msg.senderId) === peer.id && Number(msg.receiverId) === myId) ||
        (Number(msg.senderId) === myId && Number(msg.receiverId) === peer.id)
      ) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };
    socket.on('chat:message', onMsg);
    return () => socket.off('chat:message', onMsg);
  }, [open, peer, myId]);

  const sendQuick = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !peer) return;
    setDraft('');
    const socket = getSocket();
    if (socket?.connected) {
      socket.emit('chat:send', { receiverId: peer.id, content: text });
    } else {
      api.sendChatMessage(peer.id, text).then((saved) => setMessages((p) => [...p, saved]));
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ background: gradientCSS }}
        className="fixed bottom-20 md:bottom-5 right-4 z-[70] w-13 h-13 p-3.5 rounded-full text-white shadow-xl hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
        title="Open Quick Chat Overlay"
      >
        <MessageCircle className="w-6 h-6" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 z-[70] w-80 sm:w-96 h-[420px] rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-2xl flex flex-col overflow-hidden">
      <div
        style={{ background: gradientCSS }}
        className="px-3.5 py-2.5 text-white flex items-center justify-between"
      >
        <div className="flex items-center gap-2 min-w-0">
          {peer && (
            <button type="button" onClick={() => setPeer(null)} className="cursor-pointer">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span className="font-bold text-sm truncate">
            {peer ? peer.fullName : 'Quick Chat (Connected)'}
          </span>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {!peer ? (
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
          {contacts.length === 0 ? (
            <p className="p-6 text-center text-xs text-stone-500">
              No approved connections yet. Send a request in Connections!
            </p>
          ) : (
            contacts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPeer(c)}
                className="w-full px-3.5 py-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800/60 flex items-center justify-between cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{c.fullName}</p>
                  <p className="text-xs text-stone-400 truncate">
                    {c.lastMessage?.content || 'Tap to chat'}
                  </p>
                </div>
                {c.unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                    {c.unreadCount}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-stone-50/50 dark:bg-stone-950/30">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
              </div>
            ) : (
              messages.map((m) => {
                const mine = Number(m.senderId) === myId;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      style={mine ? { background: gradientCSS } : undefined}
                      className={`max-w-[82%] px-3 py-1.5 rounded-2xl text-xs ${
                        mine
                          ? 'text-white'
                          : 'bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={sendQuick}
            className="p-2 border-t border-stone-200 dark:border-stone-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message..."
              className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs focus:outline-none"
            />
            <button
              type="submit"
              style={{ background: gradientCSS }}
              className="p-2 rounded-xl text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}