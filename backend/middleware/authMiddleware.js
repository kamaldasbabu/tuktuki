import { verifyToken, getUserById } from '../services/authService.js';
import { hasMinRole, resolveUserEntitlements } from '../services/rbacService.js';

/**
 * Verifies the Bearer JWT token and loads fresh role/subscription state.
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }

  // Load fresh user record so role promotions, suspensions, or plan upgrades take effect immediately
  const freshUser = await getUserById(decoded.id).catch(() => null);
  if (!freshUser) {
    return res.status(401).json({ error: 'User account not found.' });
  }
  if (freshUser.status !== 'active') {
    return res.status(403).json({ error: `Account is ${freshUser.status}. Contact support.` });
  }

  req.user = freshUser;
  next();
}

/**
 * Requires at least the given role level ('admin' | 'super_admin' | 'god').
 */
export function requireMinRole(minRole) {
  return (req, res, next) => {
    if (!req.user || !hasMinRole(req.user.role, minRole)) {
      return res.status(403).json({
        error: `Access denied. Requires ${minRole.replace('_', ' ').toUpperCase()} privileges.`
      });
    }
    next();
  };
}

export const requireAdmin = requireMinRole('admin');
export const requireSuperAdmin = requireMinRole('super_admin');
export const requireGod = requireMinRole('god');

/**
 * Blocks API access for `user` and `admin` roles when global maintenance_mode is enabled.
 */
export async function requireNotInMaintenance(req, res, next) {
  try {
    const entitlements = await resolveUserEntitlements(req.user);
    req.entitlements = entitlements;
    if (entitlements.maintenanceMode) {
      return res.status(503).json({
        error: 'System is currently in maintenance mode. Only Super Admins & God accounts can access.',
        code: 'MAINTENANCE_MODE'
      });
    }
    return next();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

/**
 * Enforces subscription & custom-service gating on protected service routes (e.g., 'video_call').
 */
export function requireServiceAccess(serviceKey) {
  return async (req, res, next) => {
    try {
      const entitlements = await resolveUserEntitlements(req.user);
      req.entitlements = entitlements;

      if (entitlements.maintenanceMode) {
        return res.status(503).json({
          error: 'System is currently in maintenance mode. Only Super Admins & God accounts can access.'
        });
      }

      if (!entitlements.services?.[serviceKey]) {
        return res.status(403).json({
          error: `Your current plan (${entitlements.planName}) does not include the "${serviceKey}" service. Upgrade your subscription or request custom service access.`,
          code: 'SUBSCRIPTION_REQUIRED',
          service: serviceKey,
          plan: entitlements.planId
        });
      }

      return next();
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  };
}