import { pool } from '../db.js';
import { fmtDate, getLocalTodayISO } from '../utils/dateHelpers.js';

const mapTaskRow = (r) => ({
  id: r.id,
  name: r.name,
  status: r.status,
  date: fmtDate(r.task_date),
  startTime: r.start_time || '00:00',
  endTime: r.end_time || '23:59',
  spend: Number(r.spend) || 0,
  priority: r.priority || 'Medium',
  recurrence: r.recurrence || 'None',
  repeatDays: Array.isArray(r.repeat_days) ? r.repeat_days : [],
  isPinned: Boolean(r.is_pinned),
  note: r.note || ''
});

export async function getAllTasks(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM tasks WHERE user_id = $1 ORDER BY is_pinned DESC, task_date DESC, start_time ASC',
    [userId]
  );
  return rows.map(mapTaskRow);
}

export async function createTask(
  userId,
  {
    name,
    status = 'Plan',
    date,
    startTime = '00:00',
    endTime = '23:59',
    spend = 0,
    priority = 'Medium',
    recurrence = 'None',
    repeatDays = [],
    isPinned = false,
    note = '',
    syncToSpend = false
  }
) {
  const taskDate = date || getLocalTodayISO();
  const cleanName = String(name).trim();

  const { rows } = await pool.query(
    `INSERT INTO tasks
      (user_id, name, status, task_date, start_time, end_time, spend, priority, recurrence, repeat_days, is_pinned, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      userId,
      cleanName,
      status,
      taskDate,
      startTime || '00:00',
      endTime || '23:59',
      Number(spend) || 0,
      priority,
      recurrence,
      Array.isArray(repeatDays) ? repeatDays : [],
      Boolean(isPinned),
      note
    ]
  );

  // Optional auto-sync to Spend Analyzer transactions table (scoped to same user)
  if (syncToSpend && Number(spend) > 0) {
    const cat =
      cleanName === 'Outside Dinner/Food'
        ? 'Dining'
        : cleanName === 'Outing'
        ? 'Fuel & Travel'
        : cleanName === 'Yoga / Exercise'
        ? 'Health'
        : 'Other';
    await pool.query(
      'INSERT INTO transactions (user_id, txn_date, type, amount, category, payment_mode, note) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [userId, taskDate, 'expense', Number(spend), cat, 'UPI', note ? `${cleanName} — ${note}` : cleanName]
    );
  }

  return mapTaskRow(rows[0]);
}

export async function updateTask(userId, id, payload) {
  const {
    name,
    status,
    date,
    startTime,
    endTime,
    spend,
    priority,
    recurrence,
    repeatDays,
    isPinned,
    note
  } = payload;

  const { rows } = await pool.query(
    `UPDATE tasks
     SET name = COALESCE($1, name),
         status = COALESCE($2, status),
         task_date = COALESCE($3, task_date),
         start_time = COALESCE($4, start_time),
         end_time = COALESCE($5, end_time),
         spend = COALESCE($6, spend),
         priority = COALESCE($7, priority),
         recurrence = COALESCE($8, recurrence),
         repeat_days = COALESCE($9, repeat_days),
         is_pinned = COALESCE($10, is_pinned),
         note = COALESCE($11, note)
     WHERE id = $12 AND user_id = $13
     RETURNING *`,
    [
      name ?? null,
      status ?? null,
      date ?? null,
      startTime ?? null,
      endTime ?? null,
      spend !== undefined ? Number(spend) : null,
      priority ?? null,
      recurrence ?? null,
      repeatDays !== undefined ? repeatDays : null,
      isPinned !== undefined ? Boolean(isPinned) : null,
      note ?? null,
      id,
      userId
    ]
  );

  if (!rows.length) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }
  return mapTaskRow(rows[0]);
}

export async function deleteTask(userId, id) {
  await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
  return { deleted: true };
}