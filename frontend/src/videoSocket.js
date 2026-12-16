import { io } from 'socket.io-client';
import { SOCKET_URL } from './socket.js';

// ============================================================================
// DEDICATED VIDEO CALL SOCKET CLIENT (`/video` NAMESPACE)
// ============================================================================
// Kept completely separate from `frontend/src/socket.js` (Chat) so video call
// connections, reconnects, and lifecycle events never interfere with Chat.

let videoSocketInstance = null;
let activeVideoToken = '';

/**
 * Returns (or initializes) an authenticated Socket.IO client for `/video`.
 */
export function getVideoSocket(token) {
  const authToken = token || localStorage.getItem('lifelog_token') || '';
  if (!authToken) return null;

  if (videoSocketInstance && activeVideoToken !== authToken) {
    videoSocketInstance.disconnect();
    videoSocketInstance = null;
  }

  if (!videoSocketInstance) {
    activeVideoToken = authToken;
    videoSocketInstance = io(`${SOCKET_URL}/video`, {
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
      timeout: 20000
    });
  } else if (!videoSocketInstance.connected && !videoSocketInstance.active) {
    videoSocketInstance.auth = { token: authToken };
    videoSocketInstance.connect();
  }

  return videoSocketInstance;
}

/**
 * Cleanly disconnects and disposes the Video Socket.IO client.
 */
export function disconnectVideoSocket() {
  if (videoSocketInstance) {
    videoSocketInstance.removeAllListeners();
    videoSocketInstance.disconnect();
    videoSocketInstance = null;
    activeVideoToken = '';
  }
}