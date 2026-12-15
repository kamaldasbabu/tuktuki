import { pool } from '../db.js';
import { fmtDate, getLocalTodayISO } from '../utils/dateHelpers.js';

const mapTxnRow = (r) => ({
  id: r.id,
  date: fmtDate(r.txn_date),
  type: r.type,
  amount: Number(r.amount),
  category: r.category,
  paymentMode: r.payment_mode,
  note: r.note || ''
});

export async function getAllTransactions(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM transactions WHERE user_id = $1 ORDER BY txn_date DESC, id DESC',
    [userId]
  );
  return rows.map(mapTxnRow);
}

export async function createTransaction(
  userId,
  { date, type, amount, category, paymentMode = 'UPI', note = '' }
) {
  const { rows } = await pool.query(
    'INSERT INTO transactions (user_id, txn_date, type, amount, category, payment_mode, note) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [userId, date || getLocalTodayISO(), type, Number(amount), category, paymentMode, note]
  );
  return mapTxnRow(rows[0]);
}

export async function deleteTransaction(userId, id) {
  await pool.query('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [id, userId]);
  return { deleted: true };
}