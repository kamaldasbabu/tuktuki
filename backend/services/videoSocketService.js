import { verifyToken, getUserById } from './authService.js';
import { resolveUserEntitlements } from './rbacService.js';
import { canUsersCommunicate } from './connectionService.js';
// Tracks active socket IDs per userId exclusively for the /video namespace
const videoSocketsByUser = new Map();
// Tracks users who manually paused incoming video calls
const unavailableForCallUsers = new Set();

const getAvailableVideoUserIds = () =>
  Array.from(videoSocketsByUser.keys()).filter((uid) => !unavailableForCallUsers.has(uid));

/**
 * Initializes an isolated Socket.IO namespace (`/video`) for 1-to-1 WebRTC signaling.
 * Enforces subscription & custom service entitlements on every WebSocket handshake.
 */
export function initVideoSocketNamespace(io) {
  const videoNamespace = io.of('/video');

  // 1. Authentication + RBAC / Subscription Entitlements Gate Middleware
  videoNamespace.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!authToken) {
        return next(new Error('Authentication token required for Video service'));
      }

      const decoded = verifyToken(authToken);
      if (!decoded || !decoded.id) {
        return next(new Error('Invalid or expired session token'));
      }

      const freshUser = await getUserById(decoded.id);
      if (!freshUser || freshUser.status !== 'active') {
        return next(new Error('Account inactive or unavailable'));
      }

      const entitlements = await resolveUserEntitlements(freshUser);
      if (!entitlements.services?.video_call) {
        return next(
          new Error(
            `Video Call requires Pro/Enterprise subscription or custom service access (Current plan: ${entitlements.planName})`
          )
        );
      }

      socket.user = {
        id: Number(freshUser.id),
        email: freshUser.email,
        role: freshUser.role,
        plan: entitlements.planId
      };

      return next();
    } catch {
      return next(new Error('Video service authentication failed'));
    }
  });

  videoNamespace.on('connection', (socket) => {
    const userId = socket.user.id;
    const personalRoom = `video_user:${userId}`;
    socket.join(personalRoom);

    if (!videoSocketsByUser.has(userId)) {
      videoSocketsByUser.set(userId, new Set());
    }
    videoSocketsByUser.get(userId).add(socket.id);

    // Broadcast users currently available in the Video Call hub
    videoNamespace.emit('video:presence', {
      availableUserIds: getAvailableVideoUserIds()
    });

    // Toggle availability for incoming calls without affecting Chat presence
    socket.on('video:set_availability', ({ available } = {}) => {
      if (available === false) {
        unavailableForCallUsers.add(userId);
      } else {
        unavailableForCallUsers.delete(userId);
      }
      videoNamespace.emit('video:presence', {
        availableUserIds: getAvailableVideoUserIds()
      });
    });

    // 1. Initiate an outgoing Video or Audio call to a target user
    socket.on('video:call_request', async (payload = {}, ack) => {
      const targetUserId = Number(payload.targetUserId);
      if (!targetUserId || targetUserId === userId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid recipient.' });
        return;
      }

      const access = await canUsersCommunicate(userId, targetUserId);
      if (!access.allowed) {
        if (typeof ack === 'function') ack({ ok: false, error: access.reason });
        return;
      }

      const targetSockets = videoSocketsByUser.get(targetUserId);
      const isAvailable =
        targetSockets && targetSockets.size > 0 && !unavailableForCallUsers.has(targetUserId);

      if (!isAvailable) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'User is currently offline or unavailable in Video Call.' });
        }
        return;
      }

      videoNamespace.to(`video_user:${targetUserId}`).emit('video:incoming_call', {
        callerId: userId,
        callerName: payload.callerName || socket.user.email,
        callerEmail: socket.user.email,
        callType: payload.callType === 'audio' ? 'audio' : 'video',
        roomId: payload.roomId || `room-${userId}-${targetUserId}-${Date.now()}`
      });

      if (typeof ack === 'function') {
        ack({ ok: true });
      }
    });

    // 2. Callee accepts or rejects the incoming call
    socket.on('video:call_response', (payload = {}) => {
      const callerId = Number(payload.callerId);
      if (!callerId) return;

      videoNamespace.to(`video_user:${callerId}`).emit('video:call_response', {
        responderId: userId,
        accepted: Boolean(payload.accepted),
        reason: payload.reason || (payload.accepted ? 'accepted' : 'declined')
      });
    });

    // 3. Relay WebRTC SDP Offer, SDP Answer, and ICE Candidates P2P
    socket.on('video:signal', (payload = {}) => {
      const targetUserId = Number(payload.targetUserId);
      if (!targetUserId || !payload.signal) return;

      videoNamespace.to(`video_user:${targetUserId}`).emit('video:signal', {
        senderId: userId,
        signal: payload.signal
      });
    });

    // 4. Relay remote mic/camera toggle state so peer UI updates badges cleanly
    socket.on('video:media_state', (payload = {}) => {
      const targetUserId = Number(payload.targetUserId);
      if (!targetUserId) return;

      videoNamespace.to(`video_user:${targetUserId}`).emit('video:media_state', {
        senderId: userId,
        micMuted: Boolean(payload.micMuted),
        cameraOff: Boolean(payload.cameraOff),
        screenSharing: Boolean(payload.screenSharing)
      });
    });

    // 5. End active call or cancel ringing
    socket.on('video:hangup', (payload = {}) => {
      const targetUserId = Number(payload.targetUserId);
      if (!targetUserId) return;

      videoNamespace.to(`video_user:${targetUserId}`).emit('video:hangup', {
        senderId: userId,
        reason: payload.reason || 'ended'
      });
    });

    // Cleanup on disconnect
    socket.on('disconnect', () => {
      const sockets = videoSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          videoSocketsByUser.delete(userId);
        }
      }
      videoNamespace.emit('video:presence', {
        availableUserIds: getAvailableVideoUserIds()
      });
    });
  });

  return videoNamespace;
}