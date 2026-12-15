import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;



dotenv.config();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

// Helper to get today's local date as YYYY-MM-DD (avoids UTC shift)
const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Helper to format DATE columns cleanly as YYYY-MM-DD using local date parts
const fmtDate = (d) => {
  if (!d) return '';
  if (d instanceof Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return String(d).slice(0, 10);
};

// Helper to map a PostgreSQL task row to the frontend JSON shape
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


import authRoutes from "./router/authRouter.js"

app.use("/api/auth", authRoutes);


// ============================================================================
// HEALTH CHECK
// ... existing code ...
app.post('/api/tasks', async (req, res) => {
  const {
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
  } = req.body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Task name is required' });
  }

  const taskDate = date || getLocalTodayISO();

  try {
    const { rows } = await pool.query(
      `INSERT INTO tasks
        (name, status, task_date, start_time, end_time, spend, priority, recurrence, repeat_days, is_pinned, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        String(name).trim(),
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

    const created = rows[0];

    // Optional sync to Spend Analyzer transactions table
    if (syncToSpend && Number(spend) > 0) {
      const cat =
        name === 'Outside Dinner/Food'
          ? 'Dining'
          : name === 'Outing'
          ? 'Fuel & Travel'
          : name === 'Yoga / Exercise'
          ? 'Health'
          : 'Other';
      await pool.query(
        'INSERT INTO transactions (txn_date, type, amount, category, payment_mode, note) VALUES ($1,$2,$3,$4,$5,$6)',
        [taskDate, 'expense', Number(spend), cat, 'UPI', note ? `${name} — ${note}` : name]
      );
    }

    res.status(201).json(mapTaskRow(created));
  } catch (err) {
    console.error('POST /api/tasks failed:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM tasks ORDER BY is_pinned DESC, task_date DESC, start_time ASC'
    );
    res.json(rows.map(mapTaskRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


app.patch('/api/tasks/:id', async (req, res) => {
  const { id } = req.params;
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
  } = req.body;

  try {
    const { rows } = await pool.query(
      `UPDATE tasks SET
        name = COALESCE($1, name),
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
       WHERE id = $12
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
        Array.isArray(repeatDays) ? repeatDays : null,
        isPinned !== undefined ? Boolean(isPinned) : null,
        note ?? null,
        id
      ]
    );

    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    res.json(mapTaskRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DIARY ROUTES
// ============================================================================
// ============================================================================
// DIARY ROUTES
// ============================================================================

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


app.get('/api/diary', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM diary_entries ORDER BY entry_date DESC, id DESC'
    );
    res.json(rows.map(mapDiaryRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/diary', async (req, res) => {
  const {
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
  } = req.body;

  const finalSubject = (subject || title || '').trim();
  if (!finalSubject) return res.status(400).json({ error: 'Subject is required' });
  if (!String(content).trim()) return res.status(400).json({ error: 'Diary content is required' });
  if (!String(shouldNotDone).trim()) {
    return res.status(400).json({ error: '"Which I should not do, but done" is mandatory' });
  }
  if (!String(missedTodo).trim()) {
    return res.status(400).json({ error: '"Which needs to be done, but not done" is mandatory' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO diary_entries
        (entry_date, title, mood, tags, content, should_not_done, missed_todo, time_logs, is_locked, is_starred)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
       RETURNING *`,
      [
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
    res.status(201).json(mapDiaryRow(rows[0]));
  } catch (err) {
    console.error('POST /api/diary failed:', err);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/diary/:id', async (req, res) => {
  const { id } = req.params;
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
  } = req.body;

  const finalSubject = subject ?? title ?? null;

  try {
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
       WHERE id = $12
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
        id
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'Diary entry not found' });
    res.json(mapDiaryRow(rows[0]));
  } catch (err) {
    console.error('PATCH /api/diary/:id failed:', err);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/diary/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM diary_entries WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ============================================================================
// TRANSACTIONS ROUTES
// ============================================================================
app.get('/api/transactions', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM transactions ORDER BY txn_date DESC, id DESC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        date: fmtDate(r.txn_date),
        type: r.type,
        amount: Number(r.amount),
        category: r.category,
        paymentMode: r.payment_mode,
        note: r.note
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/transactions', async (req, res) => {
  const { date, type, amount, category, paymentMode = 'UPI', note = '' } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO transactions (txn_date, type, amount, category, payment_mode, note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [date, type, Number(amount), category, paymentMode, note]
    );
    const r = rows[0];
    res.status(201).json({
      id: r.id,
      date: fmtDate(r.txn_date),
      type: r.type,
      amount: Number(r.amount),
      category: r.category,
      paymentMode: r.payment_mode,
      note: r.note
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM transactions WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// EVENTS ROUTES
// ============================================================================
app.get('/api/events', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM events ORDER BY event_date ASC, event_time ASC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        date: fmtDate(r.event_date),
        time: r.event_time,
        category: r.category,
        recurrence: r.recurrence,
        reminder: Boolean(r.reminder)
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/events', async (req, res) => {
  const { title, date, time = '10:00', category = 'Personal', recurrence = 'None', reminder = true } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO events (title, event_date, event_time, category, recurrence, reminder) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [title, date, time, category, recurrence, Boolean(reminder)]
    );
    const r = rows[0];
    res.status(201).json({
      id: r.id,
      title: r.title,
      date: fmtDate(r.event_date),
      time: r.event_time,
      category: r.category,
      recurrence: r.recurrence,
      reminder: Boolean(r.reminder)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/events/:id', async (req, res) => {
  const { reminder } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE events SET reminder = COALESCE($1, reminder) WHERE id = $2 RETURNING *',
      [reminder ?? null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Event not found' });
    res.json({ id: rows[0].id, reminder: Boolean(rows[0].reminder) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/events/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM events WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// GOALS ROUTES
// ============================================================================
app.get('/api/goals', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM year_goals ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/goals', async (req, res) => {
  const { title, quarter = 'Q4', progress = 0, status = 'Not Started' } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO year_goals (title, quarter, progress, status) VALUES ($1,$2,$3,$4) RETURNING *',
      [title, quarter, Number(progress), status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/goals/:id', async (req, res) => {
  const { progress, status } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE year_goals SET progress = COALESCE($1, progress), status = COALESCE($2, status) WHERE id = $3 RETURNING *',
      [progress ?? null, status ?? null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Goal not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/goals/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM year_goals WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// SETTINGS ROUTES
// ============================================================================
app.get('/api/settings', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT key, value FROM app_settings');
    const settings = {};
    rows.forEach((r) => {
      settings[r.key] = r.value;
    });
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings/:key', async (req, res) => {
  try {
    await pool.query(
      'INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()',
      [req.params.key, JSON.stringify(req.body.value)]
    );
    res.json({ saved: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`LifeLog API running at http://localhost:${PORT}`);
});