import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

// Helper to format DATE columns cleanly as YYYY-MM-DD
const fmtDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

// ============================================================================
// HEALTH CHECK
// ============================================================================
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ============================================================================
// TASKS ROUTES
// ============================================================================
app.get('/api/tasks', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM tasks ORDER BY task_date DESC, start_time ASC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        date: fmtDate(r.task_date),
        startTime: r.start_time,
        endTime: r.end_time,
        spend: Number(r.spend),
        health: r.health,
        note: r.note
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks', async (req, res) => {
  const { name, status = 'Plan', date, startTime = '09:00', endTime = '10:00', spend = 0, health = 'Neutral', note = '', syncToSpend = false } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO tasks (name, status, task_date, start_time, end_time, spend, health, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [name, status, date, startTime, endTime, Number(spend) || 0, health, note]
    );
    const created = rows[0];

    // Optional sync to transactions ledger
    if (syncToSpend && Number(spend) > 0) {
      const cat = name === 'Outside Dinner/Food' ? 'Dining' : name === 'Outing' ? 'Fuel & Travel' : name === 'Yoga / Exercise' ? 'Health' : 'Other';
      await pool.query(
        'INSERT INTO transactions (txn_date, type, amount, category, payment_mode, note) VALUES ($1, $2, $3, $4, $5, $6)',
        [date, 'expense', Number(spend), cat, 'UPI', note ? name + ' — ' + note : name]
      );
    }

    res.status(201).json({
      id: created.id,
      name: created.name,
      status: created.status,
      date: fmtDate(created.task_date),
      startTime: created.start_time,
      endTime: created.end_time,
      spend: Number(created.spend),
      health: created.health,
      note: created.note
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tasks/:id', async (req, res) => {
  const { id } = req.params;
  const { name, status, date, startTime, endTime, spend, health, note } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE tasks SET name = COALESCE($1, name), status = COALESCE($2, status), task_date = COALESCE($3, task_date), start_time = COALESCE($4, start_time), end_time = COALESCE($5, end_time), spend = COALESCE($6, spend), health = COALESCE($7, health), note = COALESCE($8, note) WHERE id = $9 RETURNING *',
      [name, status, date, startTime, endTime, spend !== undefined ? Number(spend) : null, health, note, id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    const r = rows[0];
    res.json({
      id: r.id,
      name: r.name,
      status: r.status,
      date: fmtDate(r.task_date),
      startTime: r.start_time,
      endTime: r.end_time,
      spend: Number(r.spend),
      health: r.health,
      note: r.note
    });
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
app.get('/api/diary', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM diary_entries ORDER BY entry_date DESC, id DESC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        date: fmtDate(r.entry_date),
        title: r.title,
        mood: r.mood,
        tags: r.tags || [],
        content: r.content
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/diary', async (req, res) => {
  const { date, title, mood = 'Calm', tags = [], content } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO diary_entries (entry_date, title, mood, tags, content) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [date, title, mood, tags, content]
    );
    const r = rows[0];
    res.status(201).json({ id: r.id, date: fmtDate(r.entry_date), title: r.title, mood: r.mood, tags: r.tags || [], content: r.content });
  } catch (err) {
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
// TRANSACTIONS (SPEND ANALYZER) ROUTES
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
    const { rows } = await pool.query('SELECT * FROM events ORDER BY event_date ASC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        date: fmtDate(r.event_date),
        time: r.event_time,
        category: r.category,
        recurrence: r.recurrence,
        reminder: r.reminder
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
      [title, date, time, category, recurrence, reminder]
    );
    const r = rows[0];
    res.status(201).json({
      id: r.id,
      title: r.title,
      date: fmtDate(r.event_date),
      time: r.event_time,
      category: r.category,
      recurrence: r.recurrence,
      reminder: r.reminder
    });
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
// YEAR GOALS ROUTES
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
  const { progress } = req.body;
  const val = Number(progress);
  const status = val === 100 ? 'Completed' : val > 0 ? 'In Progress' : 'Not Started';
  try {
    const { rows } = await pool.query(
      'UPDATE year_goals SET progress = $1, status = $2 WHERE id = $3 RETURNING *',
      [val, status, req.params.id]
    );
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
// SETTINGS (BUDGET & CUSTOM GRADIENT THEME)
// ============================================================================
app.get('/api/settings', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT key, value FROM app_settings');
    const result = {};
    rows.forEach((r) => {
      result[r.key] = r.value;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings/:key', async (req, res) => {
  try {
    await pool.query(
      'INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, updated_at = NOW()',
      [req.params.key, JSON.stringify(req.body.value)]
    );
    res.json({ saved: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log('LifeLog API listening on http://localhost:' + PORT);
});
