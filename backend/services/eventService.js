import { pool } from '../db.js';
import { fmtDate, getLocalTodayISO } from '../utils/dateHelpers.js';

const mapEventRow = (r) => ({
  id: r.id,
  title: r.title,
  date: fmtDate(r.event_date),
  time: r.event_time,
  category: r.category,
  recurrence: r.recurrence,
  reminder: r.reminder
});

export async function getAllEvents(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM events WHERE user_id = $1 ORDER BY event_date ASC',
    [userId]
  );
  return rows.map(mapEventRow);
}

export async function createEvent(
  userId,
  { title, date, time = '10:00', category = 'Personal', recurrence = 'None', reminder = true }
) {
  const { rows } = await pool.query(
    'INSERT INTO events (user_id, title, event_date, event_time, category, recurrence, reminder) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [userId, title.trim(), date || getLocalTodayISO(), time, category, recurrence, Boolean(reminder)]
  );
  return mapEventRow(rows[0]);
}

export async function updateEvent(userId, id, { reminder }) {
  const { rows } = await pool.query(
    'UPDATE events SET reminder = COALESCE($1, reminder) WHERE id = $2 AND user_id = $3 RETURNING *',
    [reminder ?? null, id, userId]
  );
  if (!rows.length) {
    const err = new Error('Event not found');
    err.statusCode = 404;
    throw err;
  }
  return mapEventRow(rows[0]);
}

export async function deleteEvent(userId, id) {
  await pool.query('DELETE FROM events WHERE id = $1 AND user_id = $2', [id, userId]);
  return { deleted: true };
}