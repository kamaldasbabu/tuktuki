import { pool } from '../db.js';
import { fmtDate, getLocalTodayISO } from '../utils/dateHelpers.js';

const mapDiaryRow = (r) => ({
  id: r.id,
  date: fmtDate(r.entry_date),
  title: r.title,
  subject: r.title,
  mood: r.mood || 'Calm',
  tags: Array.isArray(r.tags) ? r.tags : [],
  content: r.content || '',
  shouldNotDone: r.should_not_done || '',
  missedTodo: r.missed_todo || '',
  timeLogs: Array.isArray(r.time_logs) ? r.time_logs : [],
  isLocked: r.is_locked !== false,
  isStarred: Boolean(r.is_starred),
  editReason: r.edit_reason || null,
  updatedAt: r.updated_at
});

export async function getAllDiaryEntries(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM diary_entries WHERE user_id = $1 ORDER BY entry_date DESC, id DESC',
    [userId]
  );
  return rows.map(mapDiaryRow);
}

export async function createDiaryEntry(
  userId,
  {
    date,
    title,
    subject,
    mood = 'Calm',
    tags = [],
    content = '',
    shouldNotDone = '',
    missedTodo = '',
    timeLogs = [],
    isLocked = true,
    isStarred = false
  }
) {
  const finalSubject = (subject || title || '').trim();
  const { rows } = await pool.query(
    `INSERT INTO diary_entries
      (user_id, entry_date, title, mood, tags, content, should_not_done, missed_todo, time_logs, is_locked, is_starred)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
     RETURNING *`,
    [
      userId,
      date || getLocalTodayISO(),
      finalSubject,
      mood,
      Array.isArray(tags) ? tags : [],
      content,
      String(shouldNotDone).trim(),
      String(missedTodo).trim(),
      JSON.stringify(Array.isArray(timeLogs) ? timeLogs : []),
      Boolean(isLocked),
      Boolean(isStarred)
    ]
  );
  return mapDiaryRow(rows[0]);
}

export async function updateDiaryEntry(userId, id, payload) {
  const {
    date,
    title,
    subject,
    mood,
    tags,
    content,
    shouldNotDone,
    missedTodo,
    timeLogs,
    isLocked,
    isStarred,
    editReason
  } = payload;

  const finalSubject = subject ?? title ?? null;

  const { rows } = await pool.query(
    `UPDATE diary_entries
     SET entry_date = COALESCE($1, entry_date),
         title = COALESCE($2, title),
         mood = COALESCE($3, mood),
         tags = COALESCE($4, tags),
         content = COALESCE($5, content),
         should_not_done = COALESCE($6, should_not_done),
         missed_todo = COALESCE($7, missed_todo),
         time_logs = COALESCE($8::jsonb, time_logs),
         is_locked = COALESCE($9, is_locked),
         is_starred = COALESCE($10, is_starred),
         edit_reason = COALESCE($11, edit_reason),
         updated_at = NOW()
     WHERE id = $12 AND user_id = $13
     RETURNING *`,
    [
      date ?? null,
      finalSubject,
      mood ?? null,
      tags !== undefined ? tags : null,
      content ?? null,
      shouldNotDone ?? null,
      missedTodo ?? null,
      timeLogs !== undefined ? JSON.stringify(timeLogs) : null,
      isLocked !== undefined ? Boolean(isLocked) : null,
      isStarred !== undefined ? Boolean(isStarred) : null,
      editReason ?? null,
      id,
      userId
    ]
  );

  if (!rows.length) {
    const err = new Error('Diary entry not found');
    err.statusCode = 404;
    throw err;
  }
  return mapDiaryRow(rows[0]);
}

export async function deleteDiaryEntry(userId, id) {
  await pool.query('DELETE FROM diary_entries WHERE id = $1 AND user_id = $2', [id, userId]);
  return { deleted: true };
}