/**
 * Centralized API Client for LifeLog Frontend.
 * Automatically attaches the JWT Bearer token from localStorage to every request.
 */

const getAuthHeaders = (hasBody = false) => {
  const token = localStorage.getItem('lifelog_token');
  const headers = {};
  if (hasBody) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
};

async function request(url, { method = 'GET', body } = {}) {
  const res = await fetch(url, {
    method,
    headers: getAuthHeaders(body !== undefined),
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  }
  return data;
}

export const api = {
  // Tasks
  getTasks: () => request('/api/tasks'),
  createTask: (payload) => request('/api/tasks', { method: 'POST', body: payload }),
  updateTask: (id, payload) => request(`/api/tasks/${id}`, { method: 'PATCH', body: payload }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  tasks: {
    list: () => request('/api/tasks'),
    create: (payload) => request('/api/tasks', { method: 'POST', body: payload }),
    update: (id, payload) => request(`/api/tasks/${id}`, { method: 'PATCH', body: payload }),
    remove: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' })
  },

  // Diary
  getDiary: () => request('/api/diary'),
  createDiary: (payload) => request('/api/diary', { method: 'POST', body: payload }),
  updateDiary: (id, payload) => request(`/api/diary/${id}`, { method: 'PATCH', body: payload }),
  deleteDiary: (id) => request(`/api/diary/${id}`, { method: 'DELETE' }),
  diary: {
    list: () => request('/api/diary'),
    create: (payload) => request('/api/diary', { method: 'POST', body: payload }),
    update: (id, payload) => request(`/api/diary/${id}`, { method: 'PATCH', body: payload }),
    remove: (id) => request(`/api/diary/${id}`, { method: 'DELETE' })
  },

  // Transactions
  getTransactions: () => request('/api/transactions'),
  getTransactionSummary: (month) =>
    request(`/api/transactions/summary${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  createTransaction: (payload) => request('/api/transactions', { method: 'POST', body: payload }),
  updateTransaction: (id, payload) =>
    request(`/api/transactions/${id}`, { method: 'PATCH', body: payload }),
  deleteTransaction: (id) => request(`/api/transactions/${id}`, { method: 'DELETE' }),

  // Events
  getEvents: () => request('/api/events'),
  createEvent: (payload) => request('/api/events', { method: 'POST', body: payload }),
  updateEvent: (id, payload) => request(`/api/events/${id}`, { method: 'PATCH', body: payload }),
  deleteEvent: (id) => request(`/api/events/${id}`, { method: 'DELETE' }),

  // Goals
  getGoals: () => request('/api/goals'),
  createGoal: (payload) => request('/api/goals', { method: 'POST', body: payload }),
  updateGoal: (id, payload) => request(`/api/goals/${id}`, { method: 'PATCH', body: payload }),
  deleteGoal: (id) => request(`/api/goals/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSetting: (key, value) => request(`/api/settings/${key}`, { method: 'PUT', body: { value } }),
  updateProfile: (payload) => request('/api/settings/profile', { method: 'PATCH', body: payload })
};