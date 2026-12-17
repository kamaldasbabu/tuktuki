import { prisma } from '../prisma.js';
import { pool } from '../db.js';

// ============================================================================
// 4-TIER ROLE HIERARCHY & CATALOG DEFINITIONS
// ============================================================================

export const ROLE_LEVELS = {
  user: 1,
  admin: 2,
  super_admin: 3,
  god: 4
};

export const VALID_ROLES = ['user', 'admin', 'super_admin', 'god'];

export const SERVICE_CATALOG = [
  { id: 'tasks', label: 'Tasks & Repeaters', category: 'Core' },
  { id: 'diary', label: 'Immutable Daily Diary', category: 'Core' },
  { id: 'spend', label: 'Spend & Budget Analyzer', category: 'Core' },
  { id: 'events', label: 'Event Store & Reminders', category: 'Core' },
  { id: 'planner', label: 'Year Planner & Steps', category: 'Core' },
  { id: 'chat', label: 'Real-Time Chat (WebSocket)', category: 'Communication' },
  { id: 'video_call', label: '1-to-1 Video & Audio Call', category: 'Premium' }
];

const DEFAULT_PLAN_SERVICES = {
  free: {
    tasks: true,
    diary: true,
    spend: true,
    events: true,
    planner: true,
    chat: true,
    video_call: false
  },
  pro: {
    tasks: true,
    diary: true,
    spend: true,
    events: true,
    planner: true,
    chat: true,
    video_call: true
  },
  enterprise: {
    tasks: true,
    diary: true,
    spend: true,
    events: true,
    planner: true,
    chat: true,
    video_call: true
  }
};

export function hasMinRole(userRole, requiredRole) {
  const userLvl = ROLE_LEVELS[userRole] || 1;
  const reqLvl = ROLE_LEVELS[requiredRole] || 1;
  return userLvl >= reqLvl;
}

/**
 * Checks whether `actorRole` is permitted to assign or modify `targetRole`.
 * - `god` can assign any role (including `super_admin` and `god`).
 * - `super_admin` can assign `user`, `admin`, `super_admin` (cannot touch `god`).
 * - `admin` can only manage `user` accounts.
 */
export function canManageTargetRole(actorRole, currentTargetRole, nextTargetRole) {
  const actorLvl = ROLE_LEVELS[actorRole] || 1;
  const currentLvl = ROLE_LEVELS[currentTargetRole] || 1;
  const nextLvl = nextTargetRole ? ROLE_LEVELS[nextTargetRole] || 1 : currentLvl;

  if (actorRole === 'god') return true;
  if (actorRole === 'super_admin') {
    return currentLvl < ROLE_LEVELS.god && nextLvl < ROLE_LEVELS.god;
  }
  if (actorRole === 'admin') {
    return currentLvl === ROLE_LEVELS.user && nextLvl === ROLE_LEVELS.user;
  }
  return false;
}

// ============================================================================
// GLOBAL SERVICE FLAGS & SUBSCRIPTION PLAN QUERIES
// ============================================================================

export async function getGlobalServiceFlags() {
  try {
    const { rows } = await pool.query(
      "SELECT value FROM app_settings WHERE key = 'global_services' LIMIT 1"
    );
    return rows[0]?.value || {
      tasks: true,
      diary: true,
      spend: true,
      events: true,
      planner: true,
      chat: true,
      video_call: true,
      maintenance_mode: false
    };
  } catch {
    return {
      tasks: true,
      diary: true,
      spend: true,
      events: true,
      planner: true,
      chat: true,
      video_call: true,
      maintenance_mode: false
    };
  }
}

export async function updateGlobalServiceFlags(flags) {
  const current = await getGlobalServiceFlags();
  const merged = { ...current, ...(flags || {}) };
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES ('global_services', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(merged)]
  );
  return merged;
}

export async function getAllSubscriptionPlans() {
  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: { priceMonthly: 'asc' }
  });
  return plans.map((p) => ({
    id: p.id,
    name: p.name,
    priceMonthly: Number(p.priceMonthly) || 0,
    description: p.description || '',
    services: p.services || DEFAULT_PLAN_SERVICES[p.id] || DEFAULT_PLAN_SERVICES.free,
    limits: p.limits || {},
    isActive: Boolean(p.isActive),
    // Ready to toggle off when payment gateway is enabled later
    billingEnabled: false,
    promoLabel: Number(p.priceMonthly) > 0 ? 'Free for now' : 'Always free'
  }));
}

export async function updateSubscriptionPlan(planId, { name, priceMonthly, description, services, limits, isActive }) {
  const updated = await prisma.subscriptionPlan.update({
    where: { id: String(planId) },
    data: {
      ...(name !== undefined && { name: String(name).trim() }),
      ...(priceMonthly !== undefined && { priceMonthly: Number(priceMonthly) || 0 }),
      ...(description !== undefined && { description: String(description) }),
      ...(services !== undefined && { services }),
      ...(limits !== undefined && { limits }),
      ...(isActive !== undefined && { isActive: Boolean(isActive) })
    }
  });

  return {
    id: updated.id,
    name: updated.name,
    priceMonthly: Number(updated.priceMonthly) || 0,
    description: updated.description || '',
    services: updated.services || {},
    limits: updated.limits || {},
    isActive: Boolean(updated.isActive)
  };
}

// ============================================================================
// EFFECTIVE SERVICE ENTITLEMENTS RESOLVER FOR A USER
// ============================================================================

/**
 * Resolves exact effective service booleans & limits for a user by merging:
 *   1. Global Kill-Switches (`global_services`)
 *   2. Role Bypass (`super_admin` & `god` bypass subscription gates unless globally killed)
 *   3. Subscription Plan Services (`subscription_plans`)
 *   4. Per-User Custom Service Overrides (`user.customServices`)
 */
export async function resolveUserEntitlements(userRecord) {
  const role = userRecord?.role || 'user';
  const planId = userRecord?.subscriptionPlan || 'free';
  const subStatus = userRecord?.subscriptionStatus || 'active';
  const isExpired =
    userRecord?.subscriptionExpiresAt &&
    new Date(userRecord.subscriptionExpiresAt).getTime() < Date.now();

  const [globalFlags, planRow] = await Promise.all([
    getGlobalServiceFlags(),
    prisma.subscriptionPlan.findUnique({ where: { id: planId } }).catch(() => null)
  ]);

  const isPrivilegedRole = role === 'super_admin' || role === 'god';
  const effectivePlanId = !isPrivilegedRole && (subStatus !== 'active' || isExpired) ? 'free' : planId;

  const basePlanServices =
    planRow?.services || DEFAULT_PLAN_SERVICES[effectivePlanId] || DEFAULT_PLAN_SERVICES.free;

  const customOverrides =
    userRecord?.customServices && typeof userRecord.customServices === 'object'
      ? userRecord.customServices
      : {};

  const effectiveServices = {};
  for (const svc of SERVICE_CATALOG) {
    const sid = svc.id;
    // God role can test even globally disabled services; everyone else respects global flags
    if (role !== 'god' && globalFlags[sid] === false) {
      effectiveServices[sid] = false;
      continue;
    }

    if (isPrivilegedRole) {
      effectiveServices[sid] = true;
      continue;
    }

    // Per-user custom override takes precedence over subscription plan default
    if (typeof customOverrides[sid] === 'boolean') {
      effectiveServices[sid] = customOverrides[sid];
    } else {
      effectiveServices[sid] = Boolean(basePlanServices[sid]);
    }
  }

  return {
    role,
    roleLevel: ROLE_LEVELS[role] || 1,
    planId: effectivePlanId,
    planName: isPrivilegedRole
      ? `${role.replace('_', ' ').toUpperCase()} Unlimited`
      : planRow?.name || 'Free Starter',
    subscriptionStatus: subStatus,
    maintenanceMode: Boolean(globalFlags.maintenance_mode) && role !== 'god' && role !== 'super_admin',
    services: effectiveServices,
    limits: isPrivilegedRole
      ? { maxGoals: 9999, maxVideoMinutes: 0, allowScreenShare: true }
      : planRow?.limits || { maxGoals: 5, maxVideoMinutes: 0, allowScreenShare: false }
  };
}