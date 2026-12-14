const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(API_BASE + path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  if (!res.ok) {
    let msg = 'Request failed with status ' + res.status;
    try {
      const errData = await res.json();
      if (errData.error || errData.message) msg = errData.error || errData.message;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  // Tasks
  getTasks: () => request('/tasks'),
  createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id, data) => request('/tasks/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTask: (id) => request('/tasks/' + id, { method: 'DELETE' }),

  // Diary
  getDiary: () => request('/diary'),
  createDiary: (data) => request('/diary', { method: 'POST', body: JSON.stringify(data) }),
  deleteDiary: (id) => request('/diary/' + id, { method: 'DELETE' }),

  // Transactions (Spend Analyzer)
  getTransactions: () => request('/transactions'),
  createTransaction: (data) => request('/transactions', { method: 'POST', body: JSON.stringify(data) }),
  deleteTransaction: (id) => request('/transactions/' + id, { method: 'DELETE' }),

  // Events
  getEvents: () => request('/events'),
  createEvent: (data) => request('/events', { method: 'POST', body: JSON.stringify(data) }),
  deleteEvent: (id) => request('/events/' + id, { method: 'DELETE' }),

  // Year Goals
  getGoals: () => request('/goals'),
  createGoal: (data) => request('/goals', { method: 'POST', body: JSON.stringify(data) }),
  updateGoal: (id, progress) => request('/goals/' + id, { method: 'PATCH', body: JSON.stringify({ progress }) }),
  deleteGoal: (id) => request('/goals/' + id, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/settings'),
  saveSetting: (key, value) => request('/settings/' + key, { method: 'PUT', body: JSON.stringify({ value }) })
};
