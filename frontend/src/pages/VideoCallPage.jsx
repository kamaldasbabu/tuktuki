import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  MonitorUp,
  MonitorOff,
  SwitchCamera,
  Search,
  Wifi,
  WifiOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
  User,
  Sparkles,
  Volume2
} from 'lucide-react';
import { api } from '../api.js';
import { useVideoCall } from '../context/VideoCallContext.jsx';

const formatDuration = (totalSeconds) => {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const getInitials = (person) => {
  if (!person) return 'U';
  const f = (person.firstName || person.callerName || '').trim()[0] || '';
  const l = (person.lastName || '').trim()[0] || '';
  if (f || l) return `${f}${l}`.toUpperCase();
  return (person.email || 'U').trim()[0].toUpperCase();
};

export default function VideoCallPage({
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});

  // Consume global persistent VideoCallContext (never drops call on tab switch!)
  const {
    serviceConfig,
    socketStatus,
    availableUserIds,
    acceptingCalls,
    setAvailability,
    callState,
    callType,
    activePeer,
    incomingCall,
    callSeconds,
    micMuted,
    cameraOff,
    cameraFacing,
    screenSharing,
    streamVersion,
    remoteMediaState,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    hangup,
    toggleMic,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    attachStreamsToElement
  } = useVideoCall();

  const [contacts, setContacts] = useState([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  // Re-attach live global streams whenever this page mounts, tracks arrive, or camera/screen state changes
  useEffect(() => {
    attachStreamsToElement(localVideoRef.current, remoteVideoRef.current);
  }, [callState, cameraOff, screenSharing, cameraFacing, streamVersion, attachStreamsToElement]);

  const loadVideoDirectory = useCallback(
    async (force = false) => {
      try {
        setLoadingDirectory(true);
        const list = await api.getVideoContacts({ force });
        setContacts(Array.isArray(list) ? list : []);
      } catch (err) {
        toast(`Failed to load Video Call directory: ${err.message}`);
      } finally {
        setLoadingDirectory(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadVideoDirectory();
  }, [loadVideoDirectory]);

  const availableSet = useMemo(() => new Set(availableUserIds.map(Number)), [availableUserIds]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...contacts]
      .filter((c) => {
        if (!q) return true;
        return (
          (c.fullName || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.city || '').toLowerCase().includes(q) ||
          (c.occupation || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aOnline = availableSet.has(Number(a.id)) ? 1 : 0;
        const bOnline = availableSet.has(Number(b.id)) ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        return (a.fullName || '').localeCompare(b.fullName || '');
      });
  }, [contacts, searchQuery, availableSet]);

  const onlineCount = useMemo(
    () => contacts.filter((c) => availableSet.has(Number(c.id))).length,
    [contacts, availableSet]
  );

  return (
    <div className="space-y-5">
      {/* ================= SERVICE STATUS BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {socketStatus === 'connected' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <Wifi className="w-3.5 h-3.5" />
              <span>Video Signaling Active (/video)</span>
            </span>
          ) : socketStatus === 'connecting' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Connecting to Video Call server...</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Reconnecting Video Service...</span>
            </span>
          )}

          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>P2P Encrypted • Stays alive across tabs</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 cursor-pointer font-semibold text-stone-700 dark:text-stone-200">
            <input
              type="checkbox"
              checked={acceptingCalls}
              onChange={(e) => setAvailability(e.target.checked)}
              className="rounded accent-emerald-600 cursor-pointer"
            />
            <span>Available for Calls</span>
          </label>

          <span className="inline-flex items-center gap-1.5 font-medium text-stone-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {onlineCount} ready
          </span>

          <button
            type="button"
            onClick={() => loadVideoDirectory(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-stone-600 dark:text-stone-300 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loadingDirectory ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ================= INCOMING CALL BANNER ================= */}
      {callState === 'ringing' && incomingCall && (
        <div className="rounded-3xl bg-stone-900 text-white border border-amber-500/50 p-6 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              style={{ background: gradientCSS }}
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md animate-pulse"
            >
              <PhoneIncoming className="w-7 h-7" />
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                Incoming {incomingCall.callType === 'audio' ? 'Audio' : 'Video'} Call
              </span>
              <h3 className="text-xl font-bold mt-1">{incomingCall.callerName}</h3>
              <p className="text-xs text-stone-400">{incomingCall.callerEmail}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={declineIncomingCall}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Decline</span>
            </button>

            <button
              type="button"
              onClick={() => acceptIncomingCall('audio')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Phone className="w-4 h-4 text-emerald-400" />
              <span>Audio Only</span>
            </button>

            <button
              type="button"
              onClick={() => acceptIncomingCall('video')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-md cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Accept Video</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= ACTIVE CALL STAGE ================= */}
      {(callState === 'calling' || callState === 'connected') && activePeer && (
        <div className="rounded-3xl bg-stone-950 text-white border border-stone-800 shadow-2xl overflow-hidden flex flex-col h-[calc(100vh-13.5rem)] md:h-[calc(100vh-11rem)] min-h-[420px] max-h-[760px]">
          <div className="px-5 py-3 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div
                style={{ background: gradientCSS }}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold"
              >
                {getInitials(activePeer)}
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base">{activePeer.fullName}</h3>
                <p className="text-xs text-stone-400">
                  {callState === 'calling'
                    ? 'Ringing...'
                    : `Connected • ${formatDuration(callSeconds)}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {remoteMediaState.micMuted && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 font-semibold">
                  <MicOff className="w-3.5 h-3.5" /> Peer Muted
                </span>
              )}
              {remoteMediaState.screenSharing && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 font-semibold">
                  <MonitorUp className="w-3.5 h-3.5" /> Sharing Screen
                </span>
              )}
            </div>
          </div>

          <div className="relative bg-stone-900 flex-1 min-h-0 flex items-center justify-center overflow-hidden">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${
                callState === 'connected' && !remoteMediaState.cameraOff ? 'block' : 'hidden'
              }`}
            />

            {(callState === 'calling' || remoteMediaState.cameraOff || callType === 'audio') && (
              <div className="flex flex-col items-center justify-center text-center p-6">
                <div
                  style={{ background: gradientCSS }}
                  className="w-24 h-24 rounded-3xl flex items-center justify-center text-3xl font-bold shadow-xl mb-4"
                >
                  {getInitials(activePeer)}
                </div>
                <h4 className="text-lg font-bold">{activePeer.fullName}</h4>
                <p className="text-xs sm:text-sm text-stone-400 mt-1 flex items-center gap-1.5">
                  {callState === 'calling' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Calling {activePeer.firstName || activePeer.fullName}...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                      <span>
                        {remoteMediaState.cameraOff
                          ? 'Peer camera is turned off'
                          : 'Audio call in progress'}
                      </span>
                    </>
                  )}
                </p>
              </div>
            )}

            {/* Local Picture-in-Picture Preview */}
            <div className="absolute bottom-4 right-4 w-36 sm:w-48 h-28 sm:h-36 rounded-2xl bg-stone-800 border-2 border-stone-700 shadow-2xl overflow-hidden flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  !cameraOff || screenSharing ? 'block' : 'hidden'
                }`}
              />
              {cameraOff && !screenSharing && (
                <div className="text-center p-2">
                  <VideoOff className="w-6 h-6 text-stone-400 mx-auto mb-1" />
                  <span className="text-[11px] text-stone-400 font-medium">Camera Off</span>
                </div>
              )}
              <span className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-semibold">
                You {screenSharing ? '(Screen)' : cameraFacing === 'environment' ? '(Back)' : '(Front)'}
              </span>
            </div>
          </div>

          {/* Bottom Controls (Always Visible) */}
          <div className="px-4 py-3 bg-stone-900 border-t border-stone-800 flex flex-wrap items-center justify-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleMic}
              className={`p-3 rounded-2xl border transition-colors cursor-pointer ${
                micMuted
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
              }`}
              title={micMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              className={`p-3 rounded-2xl border transition-colors cursor-pointer ${
                cameraOff
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
              }`}
              title={cameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={switchCamera}
              className="p-3 rounded-2xl border bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700 transition-colors cursor-pointer"
              title="Switch Front / Back Camera"
            >
              <SwitchCamera className="w-5 h-5" />
            </button>

            {serviceConfig?.entitlements?.allowScreenShare !== false && (
              <button
                type="button"
                onClick={toggleScreenShare}
                className={`p-3 rounded-2xl border transition-colors cursor-pointer ${
                  screenSharing
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
                }`}
                title={screenSharing ? 'Stop Screen Share' : 'Share Screen'}
              >
                {screenSharing ? (
                  <MonitorOff className="w-5 h-5" />
                ) : (
                  <MonitorUp className="w-5 h-5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={hangup}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-lg cursor-pointer"
            >
              <PhoneOff className="w-5 h-5" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= APPROVED CONNECTIONS DIRECTORY ================= */}
      {callState === 'idle' && (
        <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Video className="w-5 h-5 text-amber-600" />
                <span>Start a Video or Audio Call</span>
              </h2>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
                Only approved connections can call each other. Switching tabs keeps the call active in a floating overlay.
              </p>
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search connections..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs sm:text-sm focus:outline-none"
              />
            </div>
          </div>

          {loadingDirectory && contacts.length === 0 ? (
            <div className="py-12 text-center text-xs text-stone-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
              <span>Loading Video Call directory...</span>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="py-12 text-center text-xs sm:text-sm text-stone-500">
              <User className="w-8 h-8 text-stone-400 mx-auto mb-2" />
              No connected members found. Approve a request in Connections first!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredContacts.map((member) => {
                const isAvailable = availableSet.has(Number(member.id));
                return (
                  <div
                    key={member.id}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative shrink-0">
                        <div
                          style={isAvailable ? { background: gradientCSS } : undefined}
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-bold ${
                            isAvailable
                              ? 'text-white shadow-xs'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {getInitials(member)}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-stone-900 ${
                            isAvailable ? 'bg-emerald-500' : 'bg-stone-300 dark:bg-stone-600'
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-bold text-sm truncate">{member.fullName}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isAvailable
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                            }`}
                          >
                            {isAvailable ? 'Ready' : 'Offline'}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {member.occupation || member.city || member.email}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => startCall(member, 'audio')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Audio</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => startCall(member, 'video')}
                        style={isAvailable ? { background: gradientCSS } : undefined}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-stone-400 dark:bg-stone-700 hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Video Call</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-400">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Persistent WebRTC Service (`/video`) — Survives Tab Switching
            </span>
            <span>
              Plan:{' '}
              {(serviceConfig?.entitlements?.planName || serviceConfig?.entitlements?.plan || 'free').toUpperCase()}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}