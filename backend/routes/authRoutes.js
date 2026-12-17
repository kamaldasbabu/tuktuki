import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import {
  requireAuth,
  requireAdmin,
  requireSuperAdmin,
  requireGod
} from '../middleware/authMiddleware.js';

const router = Router();

// Public Auth Routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Authenticated User Profile & Subscription Plans
router.get('/me', requireAuth, authController.me);
router.get('/plans', requireAuth, authController.listPlans);
router.post('/subscription', requireAuth, authController.selectSubscriptionPlan);

// Admin+ Directory & User Governance (admin, super_admin, god)
router.get('/admin/users', requireAuth, requireAdmin, authController.listUsers);
router.patch('/admin/users/:id', requireAuth, requireAdmin, authController.updateUserAdmin);

// Super Admin+ System Telemetry & Plan Configuration (super_admin, god)
router.get('/governance/overview', requireAuth, requireSuperAdmin, authController.getGovernanceOverview);
router.patch('/governance/plans/:planId', requireAuth, requireSuperAdmin, authController.updatePlanConfig);

// God-Tier Global Service Kill-Switches & Maintenance Controls (god)
router.patch('/governance/global-services', requireAuth, requireGod, authController.updateGlobalServices);

export default router;