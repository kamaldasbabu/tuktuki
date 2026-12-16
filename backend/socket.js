import { Server } from 'socket.io';
import { verifyToken } from './services/authService.js';
import * as chatService from './services/chatService.js';
import { initVideoSocketNamespace } from './services/videoSocketService.js';

// Tracks active socket IDs per userId: Map<number, Set<string>>
const onlineSocketsByUser = new Map();
// Tracks userIds that manually checked "Appear Offline"
const manualOfflineUsers = new Set();

const getOnlineUserIds = () =>
  Array.from(onlineSocketsByUser.keys()).filter((uid) => !manualOfflineUsers.has(uid));

/**
 * Attaches Socket.IO to the existing HTTP server with JWT authentication,
 * online presence tracking, real-time messaging, typing indicators, and read receipts,
 * plus mounts the isolated `/video` namespace for WebRTC calls.
 */
export function initSocketServer(httpServer, allowedOrigins = ['http://localhost:5173']) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket CORS blocked for origin: ${origin}`));
      },
      credentials: true
    },
    pingInterval: 25000,
    pingTimeout: 20000
  });

  // Authenticate every WebSocket handshake on default Chat namespace (`/`)
  io.use((socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!authToken) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyToken(authToken);
      if (!decoded || !decoded.id) {
        return next(new Error('Invalid or expired session token'));
      }

      socket.user = {
        id: Number(decoded.id),
        email: decoded.email,
        role: decoded.role
      };
      return next();
    } catch {
      return next(new Error('Socket authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const personalRoom = `user:${userId}`;
    socket.join(personalRoom);

    // Register presence
    if (!onlineSocketsByUser.has(userId)) {
      onlineSocketsByUser.set(userId, new Set());
    }
    onlineSocketsByUser.get(userId).add(socket.id);

    // Broadcast updated online user list to all connected clients
    io.emit('chat:presence', { onlineUserIds: getOnlineUserIds() });

    // 0. Manual "Appear Offline" toggle
    socket.on('chat:set_presence', ({ appearOffline } = {}) => {
      if (appearOffline) {
        manualOfflineUsers.add(userId);
      } else {
        manualOfflineUsers.delete(userId);
      }
      io.emit('chat:presence', { onlineUserIds: getOnlineUserIds() });
    });

    // 1. Send a real-time message (persists to PostgreSQL via Prisma first)
    socket.on('chat:send', async (payload = {}, ack) => {
      try {
        const receiverId = Number(payload.receiverId);
        const saved = await chatService.saveMessage(userId, receiverId, payload.content);
        const outbound = payload.tempId ? { ...saved, tempId: payload.tempId } : saved;

        io.to(`user:${receiverId}`).emit('chat:message', outbound);
        io.to(personalRoom).emit('chat:message', outbound);

        if (typeof ack === 'function') {
          ack({ ok: true, message: outbound });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to send message' });
        }
      }
    });

    // 2. Typing indicator relay
    socket.on('chat:typing', ({ receiverId, isTyping } = {}) => {
      const rid = Number(receiverId);
      if (!rid || rid === userId) return;
      io.to(`user:${rid}`).emit('chat:typing', {
        senderId: userId,
        isTyping: Boolean(isTyping)
      });
    });

    // 3. Read receipt relay
    socket.on('chat:read', async ({ peerId } = {}) => {
      try {
        const pid = Number(peerId);
        if (!pid || pid === userId) return;
        const result = await chatService.markConversationRead(userId, pid);
        if (result.updatedCount > 0) {
          io.to(`user:${pid}`).emit('chat:read_receipt', {
            readerId: userId,
            readAt: result.readAt
          });
        }
      } catch {
        // Ignore non-critical read receipt errors
      }
    });

    // Cleanup on disconnect
    socket.on('disconnect', () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSocketsByUser.delete(userId);
        }
      }
      io.emit('chat:presence', { onlineUserIds: getOnlineUserIds() });
    });
  });

  // Mount isolated Video Call Service namespace (`/video`)
  initVideoSocketNamespace(io);

  return io;
}