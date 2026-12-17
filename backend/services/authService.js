import crypto from 'crypto';
import { prisma } from '../prisma.js';
import {
  VALID_ROLES,
  canManageTargetRole,
  resolveUserEntitlements,
  getAllSubscriptionPlans,
  getGlobalServiceFlags
} from './rbacService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'lifelog_dev_secret_change_in_production';
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// ============================================================================
// CRYPTO HELPERS
// ============================================================================

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// ============================================================================
// ROW MAPPER
// ============================================================================

const mapUserRow = (u) => ({
  id: u.id,
  firstName: u.firstName,
  lastName: u.lastName,
  fullName: `${u.firstName} ${u.lastName}`.trim(),
  dob: u.dob instanceof Date ? u.dob.toISOString().slice(0, 10) : String(u.dob || '').slice(0, 10),
  anniversaryDate:
    u.anniversaryDate instanceof Date
      ? u.anniversaryDate.toISOString().slice(0, 10)
      : u.anniversaryDate
      ? String(u.anniversaryDate).slice(0, 10)
      : '',
  email: u.email,
  phone: u.phone || '',
  gender: u.gender || 'Prefer not to say',
  city: u.city || '',
  occupation: u.occupation || '',
  bio: u.bio || '',
  role: u.role || 'user',
  status: u.status || 'active',
  subscriptionPlan: u.subscriptionPlan || 'free',
  subscriptionStatus: u.subscriptionStatus || 'active',
  subscriptionExpiresAt: u.subscriptionExpiresAt ? u.subscriptionExpiresAt.toISOString() : null,
  customServices:
    u.customServices && typeof u.customServices === 'object' ? u.customServices : {},
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt
});

const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

// ============================================================================
// AUTH SERVICE OPERATIONS
// ============================================================================

export async function registerUser({
  firstName,
  lastName,
  dob,
  email,
  password,
  phone = '',
  gender = 'Prefer not to say',
  city = '',
  occupation = '',
  role = 'user'
}) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const existing = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    select: { id: true }
  });

  if (existing) {
    const err = new Error('An account with this email already exists.');
    err.statusCode = 409;
    throw err;
  }

  // Bootstrap rule: If this is the very first user in the database, make them 'god' automatically!
  const totalUsers = await prisma.user.count();
  const safeRole =
    totalUsers === 0
      ? 'god'
      : VALID_ROLES.includes(role) && role !== 'god'
      ? role
      : 'user';

  const passwordHash = hashPassword(password);

  const created = await prisma.user.create({
    data: {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      dob: toPrismaDate(dob),
      email: normalizedEmail,
      passwordHash,
      phone: String(phone || '').trim(),
      gender: gender || 'Prefer not to say',
      city: String(city || '').trim(),
      occupation: String(occupation || '').trim(),
      role: safeRole,
      status: 'active',
      subscriptionPlan: safeRole === 'god' || safeRole === 'super_admin' ? 'enterprise' : 'free',
      subscriptionStatus: 'active',
      lastLoginAt: new Date()
    }
  });

  const user = mapUserRow(created);
  user.entitlements = await resolveUserEntitlements(created);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const row = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } }
  });

  if (!row) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (row.status !== 'active') {
    const err = new Error(`Account is currently ${row.status}. Please contact an administrator.`);
    err.statusCode = 403;
    throw err;
  }

  const valid = verifyPassword(password, row.passwordHash);
  if (!valid) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const updated = await prisma.user.update({
    where: { id: row.id },
    data: { lastLoginAt: new Date() }
  });

  const user = mapUserRow(updated);
  user.entitlements = await resolveUserEntitlements(updated);
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return { user, token };
}

export async function getUserById(id) {
  const row = await prisma.user.findUnique({
    where: { id: Number(id) }
  });
  if (!row) return null;
  const user = mapUserRow(row);
  user.entitlements = await resolveUserEntitlements(row);
  return user;
}

export async function getAllUsersForAdmin() {
  const rows = await prisma.user.findMany({
    orderBy: [{ createdAt: 'desc' }]
  });
  return rows.map(mapUserRow);
}

/**
 * Updates user role, status, subscription plan, or custom service overrides
 * with strict hierarchical role authorization (`admin` < `super_admin` < `god`).
 */
export async function updateUserGovernance(actorUser, targetId, payload) {
  const tid = Number(targetId);
  const target = await prisma.user.findUnique({ where: { id: tid } });

  if (!target) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!canManageTargetRole(actorUser.role, target.role, payload.role)) {
    const err = new Error(
      `Your role (${actorUser.role}) does not have authority to modify this user or assign role "${payload.role}".`
    );
    err.statusCode = 403;
    throw err;
  }

  const {
    role,
    status,
    subscriptionPlan,
    subscriptionStatus,
    subscriptionExpiresAt,
    customServices
  } = payload;

  const updated = await prisma.user.update({
    where: { id: tid },
    data: {
      ...(role !== undefined && VALID_ROLES.includes(role) && { role }),
      ...(status !== undefined && { status }),
      ...(subscriptionPlan !== undefined && { subscriptionPlan }),
      ...(subscriptionStatus !== undefined && { subscriptionStatus }),
      ...(subscriptionExpiresAt !== undefined && {
        subscriptionExpiresAt: subscriptionExpiresAt ? new Date(subscriptionExpiresAt) : null
      }),
      ...(customServices !== undefined && { customServices })
    }
  });

  return mapUserRow(updated);
}

/**
 * Self-service subscription upgrade/downgrade for the logged-in user.
 */
export async function changeOwnSubscription(userId, planId) {
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: String(planId) } });
  if (!plan || !plan.isActive) {
    const err = new Error('Selected subscription plan is unavailable.');
    err.statusCode = 400;
    throw err;
  }

  const expiresAt =
    plan.id === 'free' ? null : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30-day cycle

  const updated = await prisma.user.update({
    where: { id: Number(userId) },
    data: {
      subscriptionPlan: plan.id,
      subscriptionStatus: 'active',
      subscriptionExpiresAt: expiresAt
    }
  });

  const user = mapUserRow(updated);
  user.entitlements = await resolveUserEntitlements(updated);
  return user;
}

/**
 * System-wide telemetry for Super Admin & God dashboards.
 */
export async function getSystemGovernanceOverview() {
  const [
    usersCount,
    tasksCount,
    diaryCount,
    txnCount,
    eventsCount,
    goalsCount,
    messagesCount,
    plans,
    globalServices
  ] = await Promise.all([
    prisma.user.count(),
    prisma.task.count(),
    prisma.diaryEntry.count(),
    prisma.transaction.count(),
    prisma.event.count(),
    prisma.yearGoal.count(),
    prisma.chatMessage.count(),
    getAllSubscriptionPlans(),
    getGlobalServiceFlags()
  ]);

  return {
    counts: {
      users: usersCount,
      tasks: tasksCount,
      diaryEntries: diaryCount,
      transactions: txnCount,
      events: eventsCount,
      yearGoals: goalsCount,
      chatMessages: messagesCount
    },
    plans,
    globalServices
  };
}