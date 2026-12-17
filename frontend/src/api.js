import axios from 'axios';

// ============================================================================
// BASE URL & AXIOS INSTANCE CONFIGURATION
// ============================================================================

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? 'https://api-9fh6.onrender.com' : '')
).replace(/\/+$/, '');

export const apiUrl = (path) => {
  if (!path) return API_BASE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
};

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// ============================================================================
// REQUEST & RESPONSE INTERCEPTORS (AUTO-TOKEN + GLOBAL ERROR / 401 HANDLING)
// ============================================================================

axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('lifelog_token');
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || '');
    const isAuthEndpoint =
      requestUrl.includes('/api/auth/login') || requestUrl.includes('/api/auth/register');

    // Automatically notify App.jsx if the session token has expired
    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('lifelog_token');
      localStorage.removeItem('lifelog_user');
      clearApiCache();
      window.dispatchEvent(new Event('lifelog:unauthorized'));
    }

    const message =
      error?.response?.data?.error ||
      error?.response?.data?.message ||
      (error?.code === 'ECONNABORTED'
        ? 'Server request timed out. Please try again.'
        : error?.message) ||
      'Request failed';

    return Promise.reject(new Error(message));
  }
);

// ============================================================================
// GET DEDUPLICATION & SHORT-LIVED RESPONSE CACHE
// ============================================================================

const inFlightGets = new Map();
const responseCache = new Map();
const DEFAULT_CACHE_TTL_MS = 15000; // 15 seconds

export function clearApiCache(prefix = '') {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}

/**
 * Optimized GET helper:
 * 1. Returns fresh cached data if within TTL (unless { force: true }).
 * 2. Deduplicates identical simultaneous GET requests into a single network call.
 */
function cachedGet(url, { params, force = false, ttl = DEFAULT_CACHE_TTL_MS } = {}) {
  const token = localStorage.getItem('lifelog_token') || 'anon';
  const cacheKey = `${token}:${url}:${params ? JSON.stringify(params) : ''}`;

  if (!force && ttl > 0) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.data);
    }
  }

  if (inFlightGets.has(cacheKey)) {
    return inFlightGets.get(cacheKey);
  }

  const reqPromise = axiosClient
    .get(url, { params })
    .then((data) => {
      if (ttl > 0) {
        responseCache.set(cacheKey, { data, expiresAt: Date.now() + ttl });
      }
      return data;
    })
    .finally(() => {
      inFlightGets.delete(cacheKey);
    });

  inFlightGets.set(cacheKey, reqPromise);
  return reqPromise;
}

/**
 * Mutation helper that automatically clears cached GET entries after writes.
 */
async function mutate(method, url, data) {
  const res = await axiosClient.request({ method, url, data });
  clearApiCache();
  return res;
}

// ============================================================================
// UNIFIED API CLIENT (USED BY ALL PAGES — ZERO MANUAL FETCH OR HEADERS)
// ============================================================================

export const api = {
  // Auth, Subscriptions & Governance
  login: (payload) => mutate('POST', '/api/auth/login', payload),
  register: (payload) => mutate('POST', '/api/auth/register', payload),
  getMe: (opts) => cachedGet('/api/auth/me', opts),
  getSubscriptionPlans: (opts) => cachedGet('/api/auth/plans', opts),
  selectSubscriptionPlan: (planId) => mutate('POST', '/api/auth/subscription', { planId }),
  getAdminUsers: (opts) => cachedGet('/api/auth/admin/users', opts),
  updateAdminUser: (id, payload) => mutate('PATCH', `/api/auth/admin/users/${id}`, payload),
  getGovernanceOverview: (opts) => cachedGet('/api/auth/governance/overview', opts),
  updatePlanConfig: (planId, payload) =>
    mutate('PATCH', `/api/auth/governance/plans/${planId}`, payload),
  updateGlobalServices: (payload) =>
    mutate('PATCH', '/api/auth/governance/global-services', payload),

  // Tasks
  getTasks: (opts) => cachedGet('/api/tasks', opts),
  createTask: (payload) => mutate('POST', '/api/tasks', payload),
  updateTask: (id, payload) => mutate('PATCH', `/api/tasks/${id}`, payload),
  deleteTask: (id) => mutate('DELETE', `/api/tasks/${id}`),

  // Daily Diary
  getDiary: (opts) => cachedGet('/api/diary', opts),
  createDiary: (payload) => mutate('POST', '/api/diary', payload),
  updateDiary: (id, payload) => mutate('PATCH', `/api/diary/${id}`, payload),
  deleteDiary: (id) => mutate('DELETE', `/api/diary/${id}`),

  // Spend Analyzer (Transactions)
  getTransactions: (opts) => cachedGet('/api/transactions', opts),
  getTransactionSummary: (month, opts) =>
    cachedGet('/api/transactions/summary', { ...opts, params: month ? { month } : undefined }),
  createTransaction: (payload) => mutate('POST', '/api/transactions', payload),
  updateTransaction: (id, payload) => mutate('PATCH', `/api/transactions/${id}`, payload),
  deleteTransaction: (id) => mutate('DELETE', `/api/transactions/${id}`),

  // Event Store
  getEvents: (opts) => cachedGet('/api/events', opts),
  createEvent: (payload) => mutate('POST', '/api/events', payload),
  updateEvent: (id, payload) => mutate('PATCH', `/api/events/${id}`, payload),
  deleteEvent: (id) => mutate('DELETE', `/api/events/${id}`),

  // Year Planner (Goals)
  getGoals: (opts) => cachedGet('/api/goals', opts),
  createGoal: (payload) => mutate('POST', '/api/goals', payload),
  updateGoal: (id, payload) => mutate('PATCH', `/api/goals/${id}`, payload),
  deleteGoal: (id) => mutate('DELETE', `/api/goals/${id}`),

  // Settings & Profile
  getSettings: (opts) => cachedGet('/api/settings', opts),
  updateSetting: (key, value) => mutate('PUT', `/api/settings/${key}`, { value }),
  updateProfile: (payload) => mutate('PATCH', '/api/settings/profile', payload),

  // Real-Time Chat
  getChatContacts: (opts) => cachedGet('/api/chat/contacts', { ttl: 5000, ...opts }),
  getChatUnreadCount: (opts) => cachedGet('/api/chat/unread-count', { ttl: 5000, ...opts }),
  getChatMessages: (peerId, { limit = 50, beforeId } = {}) =>
    cachedGet(`/api/chat/messages/${peerId}`, {
      params: { limit, ...(beforeId ? { beforeId } : {}) },
      force: true,
      ttl: 0
    }),
  sendChatMessage: (peerId, content) =>
    mutate('POST', `/api/chat/messages/${peerId}`, { content }),
  markChatRead: (peerId) => mutate('PATCH', `/api/chat/read/${peerId}`),

  // Video & Audio Call Service (Isolated WebRTC Service)
  getVideoConfig: (opts) => cachedGet('/api/video/config', { ttl: 30000, ...opts }),
  getVideoContacts: (opts) => cachedGet('/api/video/contacts', { ttl: 10000, ...opts }),

  // User Connections (Request / Approve / Remove / Block / Unblock)
  getConnections: (opts) => cachedGet('/api/connections', { ttl: 5000, ...opts }),
  sendConnectionRequest: (peerId) => mutate('POST', `/api/connections/request/${peerId}`),
  respondConnectionRequest: (peerId, action) =>
    mutate('PATCH', `/api/connections/respond/${peerId}`, { action }),
  removeConnection: (peerId) => mutate('DELETE', `/api/connections/${peerId}`),
  blockUser: (peerId) => mutate('POST', `/api/connections/block/${peerId}`),
  unblockUser: (peerId) => mutate('POST', `/api/connections/unblock/${peerId}`)
};

export default api;