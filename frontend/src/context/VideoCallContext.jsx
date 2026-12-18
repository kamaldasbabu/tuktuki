import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
  Maximize2,
  Loader2,
  Volume2
} from 'lucide-react';
import { api } from '../api.js';
import { getVideoSocket } from '../videoSocket.js';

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

const VideoCallContext = createContext(null);

export function useVideoCall() {
  return useContext(VideoCallContext);
}

export function VideoCallProvider({
  currentUser,
  isAuthenticated,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  notify = () => {},
  children
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const myName =
    currentUser?.fullName ||
    `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() ||
    currentUser?.email ||
    'User';

  const [serviceConfig, setServiceConfig] = useState(null);
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [availableUserIds, setAvailableUserIds] = useState([]);
  const [acceptingCalls, setAcceptingCalls] = useState(true);

  const [callState, setCallState] = useState('idle'); // 'idle' | 'calling' | 'ringing' | 'connected'
  const [callType, setCallType] = useState('video');
  const [activePeer, setActivePeer] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('user'); // 'user' (front) | 'environment' (back)
  const [screenSharing, setScreenSharing] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const [remoteMediaState, setRemoteMediaState] = useState({
    micMuted: false,
    cameraOff: false,
    screenSharing: false
  });

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const activePeerRef = useRef(null);
  const callStateRef = useRef('idle');

  const overlayLocalVideoRef = useRef(null);
  const overlayRemoteVideoRef = useRef(null);

  useEffect(() => {
    activePeerRef.current = activePeer;
  }, [activePeer]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const attachStreamsToElement = useCallback((localEl, remoteEl) => {
    const activeLocal = screenStreamRef.current || localStreamRef.current;
    if (localEl && activeLocal) {
      if (localEl.srcObject !== activeLocal) {
        localEl.srcObject = activeLocal;
      }
      localEl.muted = true;
      localEl.play?.().catch(() => {});
    }
    if (remoteEl && remoteStreamRef.current) {
      if (remoteEl.srcObject !== remoteStreamRef.current) {
        remoteEl.srcObject = remoteStreamRef.current;
      }
      remoteEl.muted = false;
      remoteEl.play?.().catch(() => {});
    }
  }, []);

  const isOnVideoPage = location.pathname === '/video';

  // Keep overlay video tags synced when user navigates away from /video during an active call
  useEffect(() => {
    if (!isOnVideoPage && callState !== 'idle') {
      attachStreamsToElement(overlayLocalVideoRef.current, overlayRemoteVideoRef.current);
    }
  }, [isOnVideoPage, callState, cameraOff, screenSharing, streamVersion, attachStreamsToElement]);

  // Load config when authenticated
  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getVideoConfig()
      .then((cfg) => setServiceConfig(cfg))
      .catch(() => {});
  }, [isAuthenticated]);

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
        pcRef.current.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingCandidatesRef.current = [];
    setCallState('idle');
    setActivePeer(null);
    setIncomingCall(null);
    setCallSeconds(0);
    setMicMuted(false);
    setCameraOff(false);
    setScreenSharing(false);
    setStreamVersion(0);
    setRemoteMediaState({ micMuted: false, cameraOff: false, screenSharing: false });
  }, []);

  useEffect(() => {
    if (callState !== 'connected') return;
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const acquireLocalMedia = async (requestedType = 'video', facing = cameraFacing) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera/Mic access requires HTTPS or localhost.');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: requestedType === 'video' ? { facingMode: facing } : false
      });
      localStreamRef.current = stream;
      setMicMuted(false);
      setCameraOff(requestedType !== 'video');
      setStreamVersion((v) => v + 1);
      return stream;
    } catch (err) {
      if (requestedType === 'video') {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = audioOnly;
        setCallType('audio');
        setMicMuted(false);
        setCameraOff(true);
        setStreamVersion((v) => v + 1);
        notify('Camera unavailable — switched to Audio Call.');
        return audioOnly;
      }
      throw err;
    }
  };

  const createPeerConnection = useCallback(
    (peerId) => {
      const iceServers = serviceConfig?.iceServers || DEFAULT_ICE_SERVERS;
      const pc = new RTCPeerConnection({ iceServers });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          remoteStreamRef.current = event.streams[0];
        } else if (event.track) {
          remoteStream.addTrack(event.track);
        }
        if (overlayRemoteVideoRef.current) {
          overlayRemoteVideoRef.current.srcObject = remoteStreamRef.current;
          overlayRemoteVideoRef.current.play?.().catch(() => {});
        }
        setStreamVersion((v) => v + 1);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          getVideoSocket()?.emit('video:signal', {
            targetUserId: peerId,
            signal: { type: 'candidate', candidate: event.candidate }
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setCallState('connected');
          setStreamVersion((v) => v + 1);
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          notify('Call connection closed.');
          cleanupCallResources();
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [serviceConfig, cleanupCallResources, notify]
  );

  // Global `/video` Socket.IO listener (lives across ALL tabs!)
  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (currentUser?.entitlements?.services?.video_call === false) return;

    const vSocket = getVideoSocket();
    if (!vSocket) return;

    setSocketStatus(vSocket.connected ? 'connected' : 'connecting');

    const handleConnect = () => {
      setSocketStatus('connected');
      vSocket.emit('video:set_availability', { available: acceptingCalls });
    };
    const handleDisconnect = () => setSocketStatus('disconnected');
    const handlePresence = ({ availableUserIds: ids }) =>
      setAvailableUserIds(Array.isArray(ids) ? ids.map(Number) : []);

    const handleIncomingCall = (payload) => {
      if (!payload?.callerId) return;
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
        notify(reason === 'busy' ? `${peer.fullName} is busy.` : `${peer.fullName} declined.`);
        cleanupCallResources();
        return;
      }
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
        notify(`WebRTC offer failed: ${err.message}`);
        cleanupCallResources();
      }
    };

    const handleSignal = async ({ senderId, signal }) => {
      const peer = activePeerRef.current;
      if (!peer || Number(senderId) !== Number(peer.id) || !signal) return;
      try {
        let pc = pcRef.current;
        if (!pc && signal.type === 'offer') pc = createPeerConnection(peer.id);
        if (!pc) return;

        if (signal.type === 'offer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          for (const c of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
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
          for (const c of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingCandidatesRef.current = [];
        } else if (signal.type === 'candidate' && signal.candidate) {
          if (pc.remoteDescription?.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            pendingCandidatesRef.current.push(signal.candidate);
          }
        }
      } catch (err) {
        console.error('WebRTC signal error:', err);
      }
    };

    const handleRemoteMedia = ({ senderId, micMuted: m, cameraOff: c, screenSharing: s }) => {
      if (Number(senderId) === Number(activePeerRef.current?.id)) {
        setRemoteMediaState({
          micMuted: Boolean(m),
          cameraOff: Boolean(c),
          screenSharing: Boolean(s)
        });
      }
    };

    const handleHangup = ({ senderId }) => {
      if (
        Number(senderId) === Number(activePeerRef.current?.id) ||
        Number(senderId) === Number(incomingCall?.callerId)
      ) {
        notify('Call ended.');
        cleanupCallResources();
      }
    };

    if (vSocket.connected) handleConnect();
    vSocket.on('connect', handleConnect);
    vSocket.on('disconnect', handleDisconnect);
    vSocket.on('video:presence', handlePresence);
    vSocket.on('video:incoming_call', handleIncomingCall);
    vSocket.on('video:call_response', handleCallResponse);
    vSocket.on('video:signal', handleSignal);
    vSocket.on('video:media_state', handleRemoteMedia);
    vSocket.on('video:hangup', handleHangup);

    return () => {
      vSocket.off('connect', handleConnect);
      vSocket.off('disconnect', handleDisconnect);
      vSocket.off('video:presence', handlePresence);
      vSocket.off('video:incoming_call', handleIncomingCall);
      vSocket.off('video:call_response', handleCallResponse);
      vSocket.off('video:signal', handleSignal);
      vSocket.off('video:media_state', handleRemoteMedia);
      vSocket.off('video:hangup', handleHangup);
    };
  }, [
    isAuthenticated,
    currentUser?.id,
    currentUser?.entitlements?.services?.video_call,
    acceptingCalls,
    createPeerConnection,
    cleanupCallResources,
    notify,
    incomingCall?.callerId
  ]);

  const startCall = async (peer, requestedType = 'video') => {
    if (callState !== 'idle') return;
    const vSocket = getVideoSocket();
    if (!vSocket?.connected) {
      notify('Video server is still connecting.');
      return;
    }
    try {
      setCallType(requestedType);
      setActivePeer(peer);
      setCallState('calling');
      await acquireLocalMedia(requestedType, cameraFacing);

      vSocket.emit(
        'video:call_request',
        { targetUserId: peer.id, callerName: myName, callType: requestedType },
        (ack) => {
          if (!ack?.ok) {
            notify(ack?.error || 'Could not reach user.');
            cleanupCallResources();
          }
        }
      );
    } catch (err) {
      notify(`Media error: ${err.message}`);
      cleanupCallResources();
    }
  };

  const acceptIncomingCall = async (answerType) => {
    if (!incomingCall) return;
    const chosenType = answerType || incomingCall.callType || 'video';
    const peerObj = {
      id: incomingCall.callerId,
      fullName: incomingCall.callerName || 'Caller',
      email: incomingCall.callerEmail || ''
    };
    try {
      setCallType(chosenType);
      setActivePeer(peerObj);
      setIncomingCall(null);
      setCallState('connected');
      await acquireLocalMedia(chosenType, cameraFacing);
      createPeerConnection(peerObj.id);
      getVideoSocket()?.emit('video:call_response', { callerId: peerObj.id, accepted: true });
    } catch (err) {
      notify(`Mic/Camera error: ${err.message}`);
      getVideoSocket()?.emit('video:call_response', {
        callerId: peerObj.id,
        accepted: false,
        reason: 'media_error'
      });
      cleanupCallResources();
    }
  };

  const declineIncomingCall = () => {
    if (!incomingCall) return;
    getVideoSocket()?.emit('video:call_response', {
      callerId: incomingCall.callerId,
      accepted: false,
      reason: 'declined'
    });
    cleanupCallResources();
  };

  const hangup = () => {
    if (activePeer?.id) {
      getVideoSocket()?.emit('video:hangup', { targetUserId: activePeer.id });
    }
    cleanupCallResources();
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    const next = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMicMuted(next);
    if (activePeer?.id) {
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted: next,
        cameraOff,
        screenSharing
      });
    }
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const tracks = localStreamRef.current.getVideoTracks();
    if (!tracks.length) return;
    const next = !cameraOff;
    tracks.forEach((t) => (t.enabled = !next));
    setCameraOff(next);
    if (activePeer?.id) {
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff: next,
        screenSharing
      });
    }
  };

  // Switch Front ('user') <-> Back ('environment') Camera mid-call
  const switchCamera = async () => {
    if (!localStreamRef.current) return;
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing } },
        audio: false
      }).catch(() =>
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
          audio: false
        })
      );

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldVideoTrack) {
        oldVideoTrack.stop();
        localStreamRef.current.removeTrack(oldVideoTrack);
      }
      localStreamRef.current.addTrack(newVideoTrack);

      const sender = pcRef.current?.getSenders()?.find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }

      setCameraFacing(nextFacing);
      setCameraOff(false);
      setStreamVersion((v) => v + 1);
      notify(`Switched to ${nextFacing === 'user' ? 'Front' : 'Back'} Camera`);
    } catch {
      notify('Alternate camera not available on this device.');
    }
  };

  const toggleScreenShare = async () => {
    if (!pcRef.current || !activePeer?.id) return;
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()?.[0] || null;
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) await sender.replaceTrack(camTrack);
      setScreenSharing(false);
      setStreamVersion((v) => v + 1);
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff,
        screenSharing: false
      });
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(screenTrack);
      setScreenSharing(true);
      setStreamVersion((v) => v + 1);
      getVideoSocket()?.emit('video:media_state', {
        targetUserId: activePeer.id,
        micMuted,
        cameraOff,
        screenSharing: true
      });
      screenTrack.onended = () => toggleScreenShare();
    } catch {
      // Cancelled
    }
  };

  const setAvailability = (val) => {
    setAcceptingCalls(val);
    getVideoSocket()?.emit('video:set_availability', { available: val });
  };

  const value = {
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
    attachStreamsToElement,
    localStreamRef,
    remoteStreamRef,
    screenStreamRef
  };

  return (
    <VideoCallContext.Provider value={value}>
      {children}

      {/* GLOBAL INCOMING CALL RINGING POPUP (Shows on ANY tab) */}
      {isAuthenticated && callState === 'ringing' && incomingCall && !isOnVideoPage && (
        <div className="fixed top-4 right-4 z-[80] w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-stone-900 text-white border border-amber-500/60 shadow-2xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div
              style={{ background: gradientCSS }}
              className="w-11 h-11 rounded-2xl flex items-center justify-center animate-pulse shrink-0"
            >
              <PhoneIncoming className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase text-amber-300">
                Incoming {incomingCall.callType} call
              </p>
              <p className="font-bold text-sm truncate">{incomingCall.callerName}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={declineIncomingCall}
              className="py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold cursor-pointer"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => acceptIncomingCall(incomingCall.callType)}
              className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold cursor-pointer"
            >
              Accept
            </button>
          </div>
        </div>
      )}

      {/* FLOATING PERSISTENT VIDEO CALL OVERLAY (When user switches to Tasks/Chat/etc.) */}
      {isAuthenticated &&
        !isOnVideoPage &&
        (callState === 'calling' || callState === 'connected') &&
        activePeer && (
          <div className="fixed bottom-20 md:bottom-5 left-4 z-[75] w-72 sm:w-80 rounded-2xl bg-stone-950 text-white border border-stone-700 shadow-2xl overflow-hidden">
            <div className="px-3 py-2 bg-stone-900 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold truncate">{activePeer.fullName}</p>
                <p className="text-[10px] text-emerald-400">
                  {callState === 'calling' ? 'Ringing...' : formatDuration(callSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/video')}
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 cursor-pointer"
                title="Expand to Video Call page"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative h-36 bg-stone-900 flex items-center justify-center overflow-hidden">
              <video
                ref={overlayRemoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover ${
                  callState === 'connected' && !remoteMediaState.cameraOff ? 'block' : 'hidden'
                }`}
              />
              {(callState === 'calling' || remoteMediaState.cameraOff) && (
                <div className="flex flex-col items-center text-stone-400 text-xs gap-1">
                  {callState === 'calling' ? (
                    <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-emerald-400" />
                  )}
                  <span>{callState === 'calling' ? 'Calling...' : 'Audio active'}</span>
                </div>
              )}

              <video
                ref={overlayLocalVideoRef}
                autoPlay
                playsInline
                muted
                className="absolute bottom-2 right-2 w-16 h-12 rounded-lg object-cover border border-stone-600 bg-stone-800"
              />
            </div>

            <div className="p-2 bg-stone-900 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className={`p-2 rounded-xl cursor-pointer ${
                  micMuted ? 'bg-rose-600' : 'bg-stone-800 hover:bg-stone-700'
                }`}
                title="Mute/Unmute"
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleCamera}
                className={`p-2 rounded-xl cursor-pointer ${
                  cameraOff ? 'bg-rose-600' : 'bg-stone-800 hover:bg-stone-700'
                }`}
                title="Camera On/Off"
              >
                {cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={switchCamera}
                className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 cursor-pointer"
                title="Switch Front / Back Camera"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={hangup}
                className="p-2 rounded-xl bg-rose-600 hover:bg-rose-700 cursor-pointer"
                title="End Call"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
    </VideoCallContext.Provider>
  );
}