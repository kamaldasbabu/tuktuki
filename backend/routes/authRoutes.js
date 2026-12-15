import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { requireAuth, requireAdmin } from '../middleware/authMiddleware.js';
const router = Router();

// Public Auth Routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Authenticated User Profile
router.get('/me', requireAuth, authController.me);

// Admin Panel Directory Routes
router.get('/admin/users', requireAuth, requireAdmin, authController.listUsers);
router.patch('/admin/users/:id', requireAuth, requireAdmin, authController.updateUserAdmin);

export default router;