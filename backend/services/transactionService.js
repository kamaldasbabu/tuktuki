import { prisma } from '../prisma.js';
import { getLocalTodayISO } from '../utils/dateHelpers.js';

// ============================================================================
// ROW MAPPER & DATE HELPER
// ============================================================================

/**
 * Formats a Prisma Transaction record into the JSON shape expected by SpendPage.jsx.
 * Converts Prisma Decimal (amount) into a JS Number and @db.Date into 'YYYY-MM-DD'.
 */
const mapTxnRow = (t) => ({
  id: t.id,
  taskId: t.taskId || null,
  date:
    t.txnDate instanceof Date
      ? t.txnDate.toISOString().slice(0, 10)
      : String(t.txnDate || '').slice(0, 10),
  type: t.type,
  amount: Number(t.amount) || 0,
  category: t.category,
  paymentMode: t.paymentMode || 'UPI',
  note: t.note || ''
});

/**
 * Converts a 'YYYY-MM-DD' string into a UTC midnight Date for Prisma @db.Date columns.
 */
const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

// ============================================================================
// TRANSACTION SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function getAllTransactions(userId) {
  const rows = await prisma.transaction.findMany({
    where: { userId: Number(userId) },
    orderBy: [{ txnDate: 'desc' }, { id: 'desc' }]
  });

  return rows.map(mapTxnRow);
}

/**
 * Uses Prisma's groupBy() and aggregate() to calculate monthly totals and category breakdowns
 * directly in PostgreSQL without fetching every row into Node.js memory.
 */
export async function getTransactionSummary(userId, monthPrefix) {
  const uid = Number(userId);
  const where = { userId: uid };

  if (monthPrefix && /^\d{4}-\d{2}$/.test(monthPrefix)) {
    const [y, m] = monthPrefix.split('-').map(Number);
    const startDate = new Date(Date.UTC(y, m - 1, 1));
    const endDate = new Date(Date.UTC(y, m, 1));
    where.txnDate = { gte: startDate, lt: endDate };
  }

  // 1. Group by type ('income' vs 'expense') using prisma.transaction.groupBy()
  const byType = await prisma.transaction.groupBy({
    by: ['type'],
    where,
    _sum: { amount: true },
    _count: { id: true }
  });

  // 2. Group expenses by category using prisma.transaction.groupBy()
  const byCategory = await prisma.transaction.groupBy({
    by: ['category'],
    where: { ...where, type: 'expense' },
    _sum: { amount: true },
    _count: { id: true },
    orderBy: { _sum: { amount: 'desc' } }
  });

  let income = 0;
  let expense = 0;
  byType.forEach((row) => {
    if (row.type === 'income') income = Number(row._sum.amount) || 0;
    if (row.type === 'expense') expense = Number(row._sum.amount) || 0;
  });

  return {
    income,
    expense,
    netSavings: income - expense,
    categories: byCategory.map((c) => ({
      category: c.category,
      total: Number(c._sum.amount) || 0,
      count: c._count.id
    }))
  };
}

export async function createTransaction(
  userId,
  { date, type, amount, category, paymentMode = 'UPI', note = '' }
) {
  const created = await prisma.transaction.create({
    data: {
      userId: Number(userId),
      txnDate: toPrismaDate(date || getLocalTodayISO()),
      type,
      amount: Number(amount),
      category: String(category).trim(),
      paymentMode: paymentMode || 'UPI',
      note: note || ''
    }
  });

  return mapTxnRow(created);
}

export async function updateTransaction(userId, id, payload) {
  const txnId = Number(id);
  const uid = Number(userId);

  const existing = await prisma.transaction.findFirst({
    where: { id: txnId, userId: uid },
    select: { id: true }
  });

  if (!existing) {
    const err = new Error('Transaction not found');
    err.statusCode = 404;
    throw err;
  }

  const { date, type, amount, category, paymentMode, note } = payload;

  const updated = await prisma.transaction.update({
    where: { id: txnId },
    data: {
      ...(date !== undefined && date !== null && { txnDate: toPrismaDate(date) }),
      ...(type !== undefined && type !== null && { type }),
      ...(amount !== undefined && amount !== null && { amount: Number(amount) }),
      ...(category !== undefined && category !== null && { category: String(category).trim() }),
      ...(paymentMode !== undefined && paymentMode !== null && { paymentMode }),
      ...(note !== undefined && note !== null && { note })
    }
  });

  return mapTxnRow(updated);
}

export async function deleteTransaction(userId, id) {
  await prisma.transaction.deleteMany({
    where: {
      id: Number(id),
      userId: Number(userId)
    }
  });

  return { deleted: true };
}