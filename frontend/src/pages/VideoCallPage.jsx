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
import { getVideoSocket } from '../videoSocket.js';

// ============================================================================
// DEFAULT ICE SERVERS & HELPERS
// ============================================================================

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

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

// ============================================================================
// MAIN VIDEO CALL PAGE COMPONENT (DECOUPLED WEBRTC SERVICE)
// ============================================================================

export default function VideoCallPage({
  currentUser,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const myName =
    currentUser?.fullName ||
    `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() ||
    currentUser?.email ||
    'User';

  // Service Config & Directory State
  const [serviceConfig, setServiceConfig] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Video Socket Presence State (Isolated `/video` namespace)
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [availableUserIds, setAvailableUserIds] = useState([]);
  const [acceptingCalls, setAcceptingCalls] = useState(true);

  // Call State Machine: 'idle' | 'calling' | 'ringing' | 'connected'
  const [callState, setCallState] = useState('idle');
  const [callType, setCallType] = useState('video'); // 'video' | 'audio'
  const [activePeer, setActivePeer] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  // Local & Remote Media Controls State
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remoteMediaState, setRemoteMediaState] = useState({
    micMuted: false,
    cameraOff: false,
    screenSharing: false
  });

  // WebRTC & DOM Refs
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const activePeerRef = useRef(null);
  const callStateRef = useRef('idle');

  useEffect(() => {
    activePeerRef.current = activePeer;
  }, [activePeer]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Attach media streams whenever video elements mount/update
  const attachStreamsToVideoElements = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, []);

  useEffect(() => {
    attachStreamsToVideoElements();
  }, [callState, cameraOff, screenSharing, attachStreamsToVideoElements]);

  // ==========================================================================
  // LOAD VIDEO SERVICE CONFIG & DIRECTORY
  // ==========================================================================

  const loadVideoDirectory = useCallback(
    async (force = false) => {
      try {
        setLoadingDirectory(true);
        const [cfg, list] = await Promise.all([
          api.getVideoConfig({ force }).catch(() => null),
          api.getVideoContacts({ force })
        ]);
        if (cfg) setServiceConfig(cfg);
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

  // ==========================================================================
  // CLEANUP WEBRTC PEER & LOCAL CAMERA/MIC STREAMS
  // ==========================================================================

  const cleanupCallResources = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore close errors
      }
      pcRef.current = null;
    }

    remoteStreamRef.current = null;
    pendingCandidatesRef.current = [];

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;

    setCallState('idle');
    setActivePeer(null);
    setIncomingCall(null);
    setCallSeconds(0);
    setMicMuted(false);
    setCameraOff(false);
    setScreenSharing(false);
    setRemoteMediaState({ micMuted: false, cameraOff: false, screenSharing: false });
  }, []);

  // Ensure camera & microphone are released if user navigates away from VideoCallPage
  useEffect(() => {
    return () => {
      if (activePeerRef.current && callStateRef.current !== 'idle') {
        const vSocket = getVideoSocket();
        vSocket?.emit('video:hangup', { targetUserId: activePeerRef.current.id });
      }
      cleanupCallResources();
    };
  }, [cleanupCallResources]);

  // Live Call Timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const timer = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  // ==========================================================================
  // ACQUIRE USER MEDIA & CREATE RTCPeerConnection
  // ==========================================================================

  const acquireLocalMedia = async (requestedType = 'video') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera/Microphone access requires HTTPS or localhost.');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: requestedType === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false
      });
      localStreamRef.current = stream;
      setMicMuted(false);
      setCameraOff(requestedType !== 'video');
      return stream;
    } catch (err) {
      // If video failed (e.g., no webcam attached), try falling back to audio-only
      if (requestedType === 'video') {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false
        });
        localStreamRef.current = audioOnlyStream;
        setCallType('audio');
        setMicMuted(false);
        setCameraOff(true);
        toast('Camera unavailable — switched to Audio Call automatically.');
        return audioOnlyStream;
      }
      throw err;
    }
  };

  const createPeerConnection = useCallback(
    (peerId) => {
      const iceServers = serviceConfig?.iceServers || DEFAULT_ICE_SERVERS;
      const pc = new RTCPeerConnection({ iceServers });

      // Add local tracks to PeerConnection
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      // Prepare remote stream container
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          remoteStreamRef.current = event.streams[0];
        } else if (event.track) {
          remoteStream.addTrack(event.track);
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const vSocket = getVideoSocket();
          vSocket?.emit('video:signal', {
            targetUserId: peerId,
            signal: { type: 'candidate', candidate: event.candidate }
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setCallState('connected');
        } else if (state === 'failed' || state === 'closed') {
          toast('Call connection closed.');
          cleanupCallResources();
        }
      };

      pcRef.current = pc;
      attachStreamsToVideoElements();
      return pc;
    },
    [serviceConfig, attachStreamsToVideoElements, cleanupCallResources, toast]
  );

  // ==========================================================================
  // DEDICATED `/video` SOCKET.IO SIGNALING LISTENERS
  // ==========================================================================

  useEffect(() => {
    const vSocket = getVideoSocket();
    if (!vSocket) return;

    setSocketStatus(vSocket.connected ? 'connected' : 'connecting');

    const handleConnect = () => {
      setSocketStatus('connected');
      vSocket.emit('video:set_availability', { available: acceptingCalls });
    };
    const handleDisconnect = () => setSocketStatus('disconnected');
    const handleConnectError = () => setSocketStatus('connecting');

    const handlePresence = ({ availableUserIds: ids }) => {
      setAvailableUserIds(Array.isArray(ids) ? ids.map(Number) : []);
    };

    const handleIncomingCall = (payload) => {
      if (!payload?.callerId) return;
      // Busy if already in a call
      if (callStateRef.current !== 'idle') {
        vSocket.emit('video:call_response', {
          callerId: payload.callerId,
          accepted: false,
          reason: 'busy'
        });
        return;
      }

      setIncomingCall(payload);
      setCallState('ringing');
    };

    const handleCallResponse = async ({ responderId, accepted, reason }) => {
      const peer = activePeerRef.current;
      if (!peer || Number(responderId) !== Number(peer.id)) return;

      if (!accepted) {
        toast(
          reason === 'busy'
            ? `${peer.fullName} is currently on another call.`
            : `${peer.fullName} declined the call.`
        );
        cleanupCallResources();
        return;
      }

      // Callee accepted -> Caller creates and sends WebRTC SDP Offer
      try {
        const pc = createPeerConnection(peer.id);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        vSocket.emit('video:signal', {
          targetUserId: peer.id,
          signal: { type: 'offer', sdp: pc.localDescription }
        });
        setCallState('connected');
      } catch (err) {
        toast(`Failed to establish WebRTC offer: ${err.message}`);
        cleanupCallResources();
      }
    };

    const handleSignal = async ({ senderId, signal }) => {
      const peer = activePeerRef.current;
      if (!peer || Number(senderId) !== Number(peer.id) || !signal) return;

      try {
        let pc = pcRef.current;
        if (!pc && signal.type === 'offer') {
          pc = createPeerConnection(peer.id);
        }
        if (!pc) return;

        if (signal.type === 'offer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          // Flush any ICE candidates that arrived early
          for (const cand of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          pendingCandidatesRef.current = [];

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          vSocket.emit('video:signal', {
            targetUserId: peer.id,
            signal: { type: 'answer', sdp: pc.localDescription }
          });
          setCallState('connected');
        } else if (signal.type === 'answer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          for (const cand of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          pendingCandidatesRef.current = [];
        } else if (signal.type === 'candidate' && signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            pendingCandidatesRef.current.push(signal.candidate);
          }
        }
      } catch (err) {
        console.error('WebRTC signal error:', err);
      }
    };

    const handleRemoteMediaState = ({ senderId, micMuted: m, cameraOff: c, screenSharing: s }) => {
      if (Number(senderId) === Number(activePeerRef.current?.id)) {
        setRemoteMediaState({
          micMuted: Boolean(m),
          cameraOff: Boolean(c),
          screenSharing: Boolean(s)
        });
      }
    };

    const handleRemoteHangup = ({ senderId }) => {
      if (Number(senderId) === Number(activePeerRef.current?.id) || Number(senderId) === Number(incomingCall?.callerId)) {
        toast('The other participant ended the call.');
        cleanupCallResources();
      }
    };

    if (vSocket.connected) {
      handleConnect();
    }

    vSocket.on('connect', handleConnect);
    vSocket.on('disconnect', handleDisconnect);
    vSocket.on('connect_error', handleConnectError);
    vSocket.on('video:presence', handlePresence);
    vSocket.on('video:incoming_call', handleIncomingCall);
    vSocket.on('video:call_response', handleCallResponse);
    vSocket.on('video:signal', handleSignal);
    vSocket.on('video:media_state', handleRemoteMediaState);
    vSocket.on('video:hangup', handleRemoteHangup);

    return () => {
      vSocket.off('connect', handleConnect);
      vSocket.off('disconnect', handleDisconnect);
      vSocket.off('connect_error', handleConnectError);
      vSocket.off('video:presence', handlePresence);
      vSocket.off('video:incoming_call', handleIncomingCall);
      vSocket.off('video:call_response', handleCallResponse);
      vSocket.off('video:signal', handleSignal);
      vSocket.off('video:media_state', handleRemoteMediaState);
      vSocket.off('video:hangup', handleRemoteHangup);
    };
  }, [acceptingCalls, createPeerConnection, cleanupCallResources, toast, incomingCall?.callerId]);

  // ==========================================================================
  // CALL ACTIONS (START, ACCEPT, DECLINE, HANGUP, MUTE, CAMERA, SCREEN SHARE)
  // ==========================================================================

  const handleStartCall = async (peer, requestedType = 'video') => {
    if (callState !== 'idle') return;
    const vSocket = getVideoSocket();
    if (!vSocket?.connected) {
      toast('Video signaling server is still connecting. Please wait a moment.');
      return;
    }

    try {
      setCallType(requestedType);
      setActivePeer(peer);
      setCallState('calling');

      await acquireLocalMedia(requestedType);
      attachStreamsToVideoElements();

      vSocket.emit(
        'video:call_request',
        {
          targetUserId: peer.id,
          callerName: myName,
          callType: requestedType
        },
        (ack) => {
          if (!ack?.ok) {
            toast(ack?.error || 'Could not reach user.');
            cleanupCallResources();
          }
        }
      );
    } catch (err) {
      toast(`Media permission error: ${err.message}`);
      cleanupCallResources();
    }
  };

  const handleAcceptIncomingCall = async (answerType) => {
    if (!incomingCall) return;
    const vSocket = getVideoSocket();
    const chosenType = answerType || incomingCall.callType || 'video';

    const peerObj = contacts.find((c) => Number(c.id) === Number(incomingCall.callerId)) || {
      id: incomingCall.callerId,
      fullName: incomingCall.callerName || 'Caller',
      email: incomingCall.callerEmail || ''
    };

    try {
      setCallType(chosenType);
      setActivePeer(peerObj);
      setIncomingCall(null);
      setCallState('connected');

      await acquireLocalMedia(chosenType);
      createPeerConnection(peerObj.id);

      vSocket?.emit('video:call_response', {
        callerId: peerObj.id,
        accepted: true
      });
    } catch (err) {
      toast(`Could not access microphone/camera: ${err.message}`);
      vSocket?.emit('video:call_response', {
        callerId: peerObj.id,
        accepted: false,
        reason: 'media_error'
      });
      cleanupCallResources();
    }
  };

  const handleDeclineIncomingCall = () => {
    if (!incomingCall) return;
    const vSocket = getVideoSocket();
    vSocket?.emit('video:call_response', {
      callerId: incomingCall.callerId,
      accepted: false,
      reason: 'declined'
    });
    cleanupCallResources();
  };

  const handleHangup = () => {
    const vSocket = getVideoSocket();
    if (activePeer?.id) {
      vSocket?.emit('video:hangup', { targetUserId: activePeer.id });
    }
    cleanupCallResources();
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);

    if (activePeer?.id) {
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted: nextMuted,
        cameraOff,
        screenSharing
      });
    }
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0) {
      toast('No camera track active in this call.');
      return;
    }
    const nextCameraOff = !cameraOff;
    videoTracks.forEach((track) => {
      track.enabled = !nextCameraOff;
    });
    setCameraOff(nextCameraOff);

    if (activePeer?.id) {
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff: nextCameraOff,
        screenSharing
      });
    }
  };

  const toggleScreenShare = async () => {
    if (!pcRef.current || !activePeer?.id) return;

    // Stop screen sharing and revert back to webcam
    if (screenSharing) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      const camTrack = localStreamRef.current?.getVideoTracks()?.[0] || null;
      const videoSender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender && camTrack) {
        await videoSender.replaceTrack(camTrack);
      }
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setScreenSharing(false);
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff,
        screenSharing: false
      });
      return;
    }

    // Start screen sharing
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        toast('Screen sharing is not supported in this browser.');
        return;
      }
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;

      const videoSender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(screenTrack);
      } else {
        pcRef.current.addTrack(screenTrack, displayStream);
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }

      setScreenSharing(true);
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff,
        screenSharing: true
      });

      // Automatically revert if user clicks browser's native "Stop sharing" button
      screenTrack.onended = () => {
        toggleScreenShare();
      };
    } catch {
      // User cancelled screen share prompt
    }
  };

  const handleToggleAvailability = (checked) => {
    setAcceptingCalls(checked);
    getVideoSocket()?.emit('video:set_availability', { available: checked });
    toast(checked ? 'You are available for Video/Audio calls.' : 'Incoming calls paused.');
  };

  // ==========================================================================
  // FILTERED CONTACTS LIST
  // ==========================================================================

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

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <div className="space-y-5">
      {/* ================= SERVICE STATUS & ENTITLEMENT BAR ================= */}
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
            <span>P2P Encrypted WebRTC</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 cursor-pointer font-semibold text-stone-700 dark:text-stone-200">
            <input
              type="checkbox"
              checked={acceptingCalls}
              onChange={(e) => handleToggleAvailability(e.target.checked)}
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

      {/* ================= INCOMING CALL BANNER / MODAL ================= */}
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
              onClick={handleDeclineIncomingCall}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Decline</span>
            </button>

            <button
              type="button"
              onClick={() => handleAcceptIncomingCall('audio')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Phone className="w-4 h-4 text-emerald-400" />
              <span>Audio Only</span>
            </button>

            <button
              type="button"
              onClick={() => handleAcceptIncomingCall('video')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-md cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Accept Video</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= ACTIVE CALL STAGE (CALLING OR CONNECTED) ================= */}
      {(callState === 'calling' || callState === 'connected') && activePeer && (
        <div className="rounded-3xl bg-stone-950 text-white border border-stone-800 shadow-2xl overflow-hidden flex flex-col">
          {/* Top Call Status Header */}
          <div className="px-5 py-3.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between gap-3">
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

          {/* Video Stage */}
          <div className="relative bg-stone-900 h-[420px] sm:h-[500px] flex items-center justify-center overflow-hidden">
            {/* Remote Video Stream */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${
                callState === 'connected' && !remoteMediaState.cameraOff ? 'block' : 'hidden'
              }`}
            />

            {/* Fallback Avatar when Ringing, Audio-Only, or Peer Camera Off */}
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

            {/* Local Picture-in-Picture (PiP) Preview */}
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
                You {screenSharing ? '(Screen)' : ''}
              </span>
            </div>
          </div>

          {/* Bottom In-Call Controls Bar */}
          <div className="px-4 py-4 bg-stone-900 border-t border-stone-800 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={toggleMic}
              className={`p-3.5 rounded-2xl border transition-colors cursor-pointer ${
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
              className={`p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                cameraOff
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
              }`}
              title={cameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            {serviceConfig?.entitlements?.allowScreenShare !== false && (
              <button
                type="button"
                onClick={toggleScreenShare}
                className={`p-3.5 rounded-2xl border transition-colors cursor-pointer ${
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
              onClick={handleHangup}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-lg cursor-pointer"
            >
              <PhoneOff className="w-5 h-5" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= MEMBER DIRECTORY FOR 1-TO-1 CALLS ================= */}
      {callState === 'idle' && (
        <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Video className="w-5 h-5 text-amber-600" />
                <span>Start a Video or Audio Call</span>
              </h2>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
                Direct peer-to-peer WebRTC calls. Members must have the Video Call page open and available to receive a ring.
              </p>
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search members..."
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
              No workspace members match your search.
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
                        onClick={() => handleStartCall(member, 'audio')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Audio</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleStartCall(member, 'video')}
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

          {/* Future Modularity Footer Note */}
          <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-400">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Isolated Service (`/video` namespace) — Governed by Role &amp; Subscription Plan
            </span>
            <span>
              Plan: {(serviceConfig?.entitlements?.planName || serviceConfig?.entitlements?.plan || 'free').toUpperCase()}
            </span>
          </div>

          {serviceConfig && serviceConfig.enabled === false && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Video &amp; Audio Call is locked on your current plan ({serviceConfig.entitlements?.planName || 'Free Starter'})
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  Upgrade to Pro / Enterprise in Subscription Plans or request a custom service override from an Administrator.
                </p>
              </div>
              <a
                href="/subscription"
                style={{ background: gradientCSS }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold shrink-0 text-center"
              >
                Upgrade Plan
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}