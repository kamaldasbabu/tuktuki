import { verifyToken } from '../services/authService.js';

/**
 * Verifies the Bearer JWT token from the Authorization header.
 */
export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
        return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
    }

    req.user = decoded;
    next();
}

/**
 * Ensures the authenticated user has the 'admin' role.
 */
export function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
}