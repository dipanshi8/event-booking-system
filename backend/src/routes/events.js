/**
 * Event routes
 *
 * Public endpoints: GET /events, GET /events/:eventCode
 * Admin endpoints:  POST /events, PUT /events/:eventCode,
 *                   PATCH /events/:eventCode/add-seats, DELETE /events/:eventCode
 *
 * Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4, 8.1–8.3, 9.1–9.8
 */

import { Router } from 'express';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';
import * as eventController from '../controllers/eventController.js';

const router = Router();

/**
 * GET /events stays public (future-only), but requesting the admin full
 * listing via ?includePast=1 requires authentication and the admin role.
 *
 * Requirements: 4.1–4.7 (admin event management surface), 8.1–8.2 unchanged
 */
function requireIncludePastAdmin(req, res, next) {
  const requested = req.query.includePast;
  const wantsAll = requested === '1' || requested === 'true';
  if (!wantsAll) return next();

  authenticateToken(req, res, (err) => {
    if (err) return next(err);
    // authenticateToken responds with 401 directly on bad/missing tokens
    if (res.headersSent) return undefined;
    return requireAdmin(req, res, next);
  });
}

// --- Public routes ---
router.get('/', requireIncludePastAdmin, eventController.getEvents);
router.get('/:eventCode', eventController.getEventByCode);

// --- Admin-only routes ---
router.post('/', authenticateToken, requireAdmin, eventController.createEvent);
router.put('/:eventCode', authenticateToken, requireAdmin, eventController.updateEvent);
router.patch('/:eventCode/add-seats', authenticateToken, requireAdmin, eventController.addSeats);
router.delete('/:eventCode', authenticateToken, requireAdmin, eventController.deleteEvent);

export default router;
