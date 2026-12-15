import { prisma } from '../prisma.js';

// ============================================================================
// ROW MAPPER & NORMALIZATION HELPERS
// ============================================================================

/**
 * Normalizes a progressive step object so every step has consistent fields.
 */
const normalizeStep = (step, idx = 0) => ({
  id: step?.id || `step-${Date.now()}-${idx}`,
  title: String(step?.title || '').trim(),
  completed: Boolean(step?.completed),
  targetDate: step?.targetDate ? String(step.targetDate).slice(0, 10) : '',
  comment: String(step?.comment || '').trim(),
  completedAt: step?.completedAt || null
});

/**
 * Normalizes a planner comment object.
 */
const normalizeComment = (c, idx = 0) => ({
  id: c?.id || `cmt-${Date.now()}-${idx}`,
  text: String(c?.text || '').trim(),
  stepTitle: c?.stepTitle ? String(c.stepTitle).trim() : '',
  createdAt: c?.createdAt || new Date().toISOString()
});

/**
 * Computes progress (0-100) and status from progressive steps when steps exist.
 */
const computeProgressFromSteps = (steps, fallbackProgress = 0, fallbackStatus = 'Not Started') => {
  if (!Array.isArray(steps) || steps.length === 0) {
    const pct = Math.max(0, Math.min(100, Number(fallbackProgress) || 0));
    const st =
      fallbackStatus ||
      (pct === 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started');
    return { progress: pct, status: st };
  }

  const completedCount = steps.filter((s) => s.completed).length;
  const pct = Math.round((completedCount / steps.length) * 100);
  const st = pct === 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started';
  return { progress: pct, status: st };
};

/**
 * Formats a Prisma YearGoal record into the JSON shape expected by PlannerPage.jsx.
 */
const mapGoalRow = (g) => {
  const steps = Array.isArray(g.steps) ? g.steps.map(normalizeStep) : [];
  const comments = Array.isArray(g.comments) ? g.comments.map(normalizeComment) : [];
  return {
    id: g.id,
    title: g.title,
    description: g.description || '',
    category: g.category || 'Personal Growth',
    quarter: g.quarter || 'Q4',
    targetYear: Number(g.targetYear) || 2026,
    targetDate:
      g.targetDate instanceof Date
        ? g.targetDate.toISOString().slice(0, 10)
        : g.targetDate
        ? String(g.targetDate).slice(0, 10)
        : '',
    progress: Number(g.progress) || 0,
    status: g.status || 'Not Started',
    steps,
    comments,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt
  };
};

const toPrismaDateOrNull = (isoDate) => {
  if (!isoDate) return null;
  const clean = String(isoDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  return new Date(`${clean}T00:00:00.000Z`);
};

// ============================================================================
// YEAR PLANNER SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function getAllGoals(userId) {
  const rows = await prisma.yearGoal.findMany({
    where: { userId: Number(userId) },
    orderBy: [{ targetYear: 'desc' }, { id: 'desc' }]
  });

  return rows.map(mapGoalRow);
}

export async function createGoal(
  userId,
  {
    title,
    description = '',
    category = 'Personal Growth',
    quarter = 'Q4',
    targetYear = new Date().getFullYear(),
    targetDate = '',
    progress = 0,
    status = 'Not Started',
    steps = [],
    comments = []
  }
) {
  const cleanSteps = Array.isArray(steps)
    ? steps.map(normalizeStep).filter((s) => s.title.length > 0)
    : [];
  const cleanComments = Array.isArray(comments)
    ? comments.map(normalizeComment).filter((c) => c.text.length > 0)
    : [];

  const computed = computeProgressFromSteps(cleanSteps, progress, status);

  const created = await prisma.yearGoal.create({
    data: {
      userId: Number(userId),
      title: String(title).trim(),
      description: String(description || '').trim(),
      category: String(category || 'Personal Growth').trim(),
      quarter: String(quarter || 'Q4').trim(),
      targetYear: Number(targetYear) || new Date().getFullYear(),
      targetDate: toPrismaDateOrNull(targetDate),
      progress: computed.progress,
      status: computed.status,
      steps: cleanSteps,
      comments: cleanComments
    }
  });

  return mapGoalRow(created);
}

export async function updateGoal(userId, id, payload) {
  const goalId = Number(id);
  const uid = Number(userId);

  const existing = await prisma.yearGoal.findFirst({
    where: { id: goalId, userId: uid }
  });

  if (!existing) {
    const err = new Error('Planner goal not found');
    err.statusCode = 404;
    throw err;
  }

  const {
    title,
    description,
    category,
    quarter,
    targetYear,
    targetDate,
    progress,
    status,
    steps,
    comments
  } = payload;

  const nextSteps =
    steps !== undefined
      ? Array.isArray(steps)
        ? steps.map(normalizeStep).filter((s) => s.title.length > 0)
        : []
      : Array.isArray(existing.steps)
      ? existing.steps.map(normalizeStep)
      : [];

  const nextComments =
    comments !== undefined
      ? Array.isArray(comments)
        ? comments.map(normalizeComment).filter((c) => c.text.length > 0)
        : []
      : Array.isArray(existing.comments)
      ? existing.comments.map(normalizeComment)
      : [];

  // Recalculate progress if steps were updated or if steps exist and manual progress wasn't explicitly forced
  let nextProgress = progress !== undefined ? Number(progress) : Number(existing.progress);
  let nextStatus = status !== undefined ? status : existing.status;

  if (steps !== undefined && nextSteps.length > 0) {
    const computed = computeProgressFromSteps(nextSteps);
    nextProgress = computed.progress;
    nextStatus = computed.status;
  } else if (progress !== undefined && nextSteps.length === 0) {
    nextProgress = Math.max(0, Math.min(100, Number(progress) || 0));
    nextStatus =
      status ||
      (nextProgress === 100
        ? 'Completed'
        : nextProgress > 0
        ? 'In Progress'
        : 'Not Started');
  }

  const updated = await prisma.yearGoal.update({
    where: { id: goalId },
    data: {
      ...(title !== undefined && title !== null && { title: String(title).trim() }),
      ...(description !== undefined && description !== null && {
        description: String(description).trim()
      }),
      ...(category !== undefined && category !== null && { category: String(category).trim() }),
      ...(quarter !== undefined && quarter !== null && { quarter: String(quarter).trim() }),
      ...(targetYear !== undefined && targetYear !== null && { targetYear: Number(targetYear) }),
      ...(targetDate !== undefined && { targetDate: toPrismaDateOrNull(targetDate) }),
      progress: nextProgress,
      status: nextStatus,
      ...(steps !== undefined && { steps: nextSteps }),
      ...(comments !== undefined && { comments: nextComments })
    }
  });

  return mapGoalRow(updated);
}

export async function deleteGoal(userId, id) {
  await prisma.yearGoal.deleteMany({
    where: {
      id: Number(id),
      userId: Number(userId)
    }
  });

  return { deleted: true };
}