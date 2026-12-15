import { pool } from '../db.js';

export async function getAllSettings(userId) {
  const { rows } = await pool.query(
    'SELECT key, value FROM user_settings WHERE user_id = $1',
    [userId]
  );
  const out = { monthly_budget: 45000 };
  rows.forEach((r) => {
    out[r.key] = r.value;
  });
  return out;
}

export async function upsertSetting(userId, key, value) {
  const { rows } = await pool.query(
    `INSERT INTO user_settings (user_id, key, value, updated_at)
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     RETURNING *`,
    [userId, key, JSON.stringify(value)]
  );
  return rows[0];
}