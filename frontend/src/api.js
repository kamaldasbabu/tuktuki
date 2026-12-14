/**
 * Lightweight API client for LifeLog Express backend.
 * Vite proxies /api -> http://localhost:5000 during development.
 */
async function request(path, options = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  getTasks: () => request('/tasks'),
  createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id, data) => request('/tasks/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTask: (id) => request('/tasks/' + id, { method: 'DELETE' }),

  getDiary: () => request('/diary'),
  createDiary: (data) => request('/diary', { method: 'POST', body: JSON.stringify(data) }),
  deleteDiary: (id) => request('/diary/' + id, { method: 'DELETE' }),

  getTransactions: () => request('/transactions'),
  createTransaction: (data) => request('/transactions', { method: 'POST', body: JSON.stringify(data) }),
  deleteTransaction: (id) => request('/transactions/' + id, { method: 'DELETE' }),

  getEvents: () => request('/events'),
  createEvent: (data) => request('/events', { method: 'POST', body: JSON.stringify(data) }),
  deleteEvent: (id) => request('/events/' + id, { method: 'DELETE' }),

  getGoals: () => request('/goals'),
  createGoal: (data) => request('/goals', { method: 'POST', body: JSON.stringify(data) }),
  updateGoal: (id, progress) => request('/goals/' + id, { method: 'PATCH', body: JSON.stringify({ progress }) }),
  deleteGoal: (id) => request('/goals/' + id, { method: 'DELETE' }),

  getSettings: () => request('/settings'),
  saveSetting: (key, value) => request('/settings/' + key, { method: 'PUT', body: JSON.stringify({ value }) })
};
