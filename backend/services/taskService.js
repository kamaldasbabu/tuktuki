import { prisma } from '../prisma.js';
import { getLocalTodayISO } from '../utils/dateHelpers.js';

// ============================================================================
// ROW MAPPER & DATE HELPER
// ============================================================================

/**
 * Formats a Prisma Task record into the clean JSON shape expected by TasksPage.jsx.
 * Converts Prisma Decimal (spend) to JS Number and @db.Date to 'YYYY-MM-DD'.
 */
const mapTaskRow = (t) => ({
  id: t.id,
  name: t.name,
  status: t.status,
  date:
    t.taskDate instanceof Date
      ? t.taskDate.toISOString().slice(0, 10)
      : String(t.taskDate || '').slice(0, 10),
  startTime: t.startTime || '00:00',
  endTime: t.endTime || '23:59',
  spend: Number(t.spend) || 0,
  priority: t.priority || 'Medium',
  recurrence: t.recurrence || 'None',
  repeatDays: Array.isArray(t.repeatDays) ? t.repeatDays : [],
  isPinned: Boolean(t.isPinned),
  note: t.note || ''
});

/**
 * Converts a 'YYYY-MM-DD' string into a UTC midnight Date for Prisma @db.Date columns.
 */
const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

/**
 * Maps common task names to Spend Analyzer expense categories.
 */
const inferSpendCategory = (taskName) => {
  if (taskName === 'Outside Dinner/Food') return 'Dining';
  if (taskName === 'Outing') return 'Fuel & Travel';
  if (taskName === 'Yoga / Exercise') return 'Health';
  return 'Other';
};

// ============================================================================
// TASK SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function getAllTasks(userId) {
  const rows = await prisma.task.findMany({
    where: { userId: Number(userId) },
    // Multi-column sorting in Prisma uses an array of orderBy objects
    orderBy: [
      { isPinned: 'desc' },
      { taskDate: 'desc' },
      { startTime: 'asc' }
    ]
  });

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
  const uid = Number(userId);
  const taskDateStr = date || getLocalTodayISO();
  const prismaDate = toPrismaDate(taskDateStr);
  const cleanName = String(name).trim();
  const numericSpend = Number(spend) || 0;

  const taskData = {
    userId: uid,
    name: cleanName,
    status,
    taskDate: prismaDate,
    startTime: startTime || '00:00',
    endTime: endTime || '23:59',
    spend: numericSpend,
    priority,
    recurrence,
    repeatDays: Array.isArray(repeatDays) ? repeatDays : [],
    isPinned: Boolean(isPinned),
    note: note || ''
  };

  // If syncToSpend is enabled, use an interactive Prisma transaction ($transaction)
  // so both the Task and the Expense Transaction succeed or roll back together.
  if (syncToSpend && numericSpend > 0) {
    const category = inferSpendCategory(cleanName);

    const createdTask = await prisma.$transaction(async (tx) => {
      const task = await tx.task.create({ data: taskData });

      await tx.transaction.create({
        data: {
          userId: uid,
          taskId: task.id,
          txnDate: prismaDate,
          type: 'expense',
          amount: numericSpend,
          category,
          paymentMode: 'UPI',
          note: note ? `${cleanName} — ${note}` : cleanName
        }
      });

      return task;
    });

    return mapTaskRow(createdTask);
  }

  const created = await prisma.task.create({ data: taskData });
  return mapTaskRow(created);
}

export async function updateTask(userId, id, payload) {
  const taskId = Number(id);
  const uid = Number(userId);

  // Verify the task exists and belongs to the logged-in user
  const existing = await prisma.task.findFirst({
    where: { id: taskId, userId: uid }
  });

  if (!existing) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }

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
    note,
    syncToSpend = true
  } = payload;

  const updated = await prisma.$transaction(async (tx) => {
    const task = await tx.task.update({
      where: { id: taskId },
      data: {
        ...(name !== undefined && name !== null && { name: String(name).trim() }),
        ...(status !== undefined && status !== null && { status }),
        ...(date !== undefined && date !== null && { taskDate: toPrismaDate(date) }),
        ...(startTime !== undefined && startTime !== null && { startTime }),
        ...(endTime !== undefined && endTime !== null && { endTime }),
        ...(spend !== undefined && spend !== null && { spend: Number(spend) || 0 }),
        ...(priority !== undefined && priority !== null && { priority }),
        ...(recurrence !== undefined && recurrence !== null && { recurrence }),
        ...(repeatDays !== undefined && { repeatDays: Array.isArray(repeatDays) ? repeatDays : [] }),
        ...(isPinned !== undefined && isPinned !== null && { isPinned: Boolean(isPinned) }),
        ...(note !== undefined && note !== null && { note })
      }
    });

    // Keep linked Spend Analyzer transaction synchronized when task is edited
    const linkedTxn = await tx.transaction.findFirst({
      where: { taskId, userId: uid }
    });

    const finalSpend = Number(task.spend) || 0;
    const txnNote = task.note ? `${task.name} — ${task.note}` : task.name;
    const txnCategory = inferSpendCategory(task.name);

    if (finalSpend > 0) {
      if (linkedTxn && syncToSpend !== false) {
        await tx.transaction.update({
          where: { id: linkedTxn.id },
          data: {
            txnDate: task.taskDate,
            amount: finalSpend,
            category: txnCategory,
            note: txnNote
          }
        });
      } else if (!linkedTxn && syncToSpend === true) {
        await tx.transaction.create({
          data: {
            userId: uid,
            taskId: task.id,
            txnDate: task.taskDate,
            type: 'expense',
            amount: finalSpend,
            category: txnCategory,
            paymentMode: 'UPI',
            note: txnNote
          }
        });
      }
    } else if (linkedTxn) {
      // If spend was edited down to 0, remove the linked expense entry
      await tx.transaction.delete({ where: { id: linkedTxn.id } });
    }

    return task;
  });

  return mapTaskRow(updated);
}

export async function deleteTask(userId, id) {
  // deleteMany lets us filter by both id AND non-unique userId safely in one query
  await prisma.task.deleteMany({
    where: {
      id: Number(id),
      userId: Number(userId)
    }
  });
  return { deleted: true };
}