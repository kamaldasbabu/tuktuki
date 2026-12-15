import { pool } from '../db.js';

export async function getAllGoals(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM year_goals WHERE user_id = $1 ORDER BY id DESC',
    [userId]
  );
  return rows;
}

export async function createGoal(
  userId,
  { title, quarter = 'Q4', progress = 0, status = 'Not Started' }
) {
  const { rows } = await pool.query(
    'INSERT INTO year_goals (user_id, title, quarter, progress, status) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [userId, title.trim(), quarter, Number(progress) || 0, status]
  );
  return rows[0];
}

export async function updateGoal(userId, id, { progress, status }) {
  const { rows } = await pool.query(
    'UPDATE year_goals SET progress = COALESCE($1, progress), status = COALESCE($2, status) WHERE id = $3 AND user_id = $4 RETURNING *',
    [progress !== undefined ? Number(progress) : null, status ?? null, id, userId]
  );
  if (!rows.length) {
    const err = new Error('Goal not found');
    err.statusCode = 404;
    throw err;
  }
  return rows[0];
}

export async function deleteGoal(userId, id) {
  await pool.query('DELETE FROM year_goals WHERE id = $1 AND user_id = $2', [id, userId]);
  return { deleted: true };
}