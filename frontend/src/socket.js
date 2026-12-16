import { io } from 'socket.io-client';

// ============================================================================
// SOCKET.IO SERVER URL RESOLUTION
// ============================================================================
// In production, connects directly to VITE_API_BASE_URL (or Render backend).
// In local development, connects directly to http://localhost:5000 so WebSockets
// bypass Vite's HTTP-only /api proxy.

export const SOCKET_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? 'https://api-9fh6.onrender.com' : 'http://localhost:5000')
).replace(/\/+$/, '');

let socketInstance = null;
let activeToken = '';

/**
 * Returns (or initializes) an authenticated Socket.IO client singleton.
 */
export function getSocket(token) {
  const authToken = token || localStorage.getItem('lifelog_token') || '';
  if (!authToken) return null;

  // Recreate socket if user switched accounts / tokens
  if (socketInstance && activeToken !== authToken) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  if (!socketInstance) {
    activeToken = authToken;
    socketInstance = io(SOCKET_URL, {
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
      timeout: 20000
    });
  } else if (!socketInstance.connected && !socketInstance.active) {
    socketInstance.auth = { token: authToken };
    socketInstance.connect();
  }

  return socketInstance;
}

/**
 * Cleanly disconnects and disposes the Socket.IO singleton (used on logout).
 */
export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
    activeToken = '';
  }
}