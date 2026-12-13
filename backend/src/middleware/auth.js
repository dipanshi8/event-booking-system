import { AuthenticationError, AuthorizationError } from '../errors/index.js';
import * as authService from '../services/authService.js';

/**
 * Express middleware that validates a Bearer JWT in the Authorization header.
 *
 * On success  : attaches the decoded payload to `req.user` and calls `next()`.
 * On failure  : responds directly with 401 so the error never reaches the
 *               centralized error handler (matches test expectations).
 *
 * Requirements: 17.1–17.4
 */
export async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      code: 'AUTHENTICATION_ERROR',
      message: 'No token provided',
    });
  }

  const token = authHeader.slice('Bearer '.length);

  try {
    const payload = authService.verifyToken(token);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({
      code: err.code ?? 'AUTHENTICATION_ERROR',
      message: err.message ?? 'Invalid or expired token',
    });
  }
}

/**
 * Express middleware that restricts access to admin users only.
 * Must be used after `authenticateToken`.
 *
 * On success  : calls `next()` with no arguments.
 * On failure  : calls `next(AuthorizationError)` so the centralized error
 *               handler can format the 403 response.
 *
 * Requirements: (task 3.4 — placeholder export so the file is import-ready)
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AuthorizationError('Admin access required'));
  }
  next();
}
