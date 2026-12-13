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

// --- Public routes ---
router.get('/', eventController.getEvents);
router.get('/:eventCode', eventController.getEventByCode);

// --- Admin-only routes ---
router.post('/', authenticateToken, requireAdmin, eventController.createEvent);
router.put('/:eventCode', authenticateToken, requireAdmin, eventController.updateEvent);
router.patch('/:eventCode/add-seats', authenticateToken, requireAdmin, eventController.addSeats);
router.delete('/:eventCode', authenticateToken, requireAdmin, eventController.deleteEvent);

export default router;
