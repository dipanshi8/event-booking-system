/**
 * Booking routes
 *
 * All booking endpoints require a valid JWT (Requirement 10.8, 13.7, 14.4).
 *
 *   POST   /bookings                — create booking
 *   DELETE /bookings/:bookingId     — cancel own booking
 *   GET    /bookings/my-bookings     — booking history
 *
 * `GET /my-bookings` is registered before any parameterized route so the
 * literal path always wins over a potential `/:eventCode`-style capture.
 *
 * Requirements: 10.1–10.8, 12.1–12.5, 13.1–13.7, 14.1–14.5
 */

import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.js';
import * as bookingController from '../controllers/bookingController.js';

const router = Router();

router.use(authenticateToken);

router.post('/', bookingController.createBooking);
router.get('/my-bookings', bookingController.getMyBookings);
router.delete('/:bookingId', bookingController.cancelBooking);

export default router;
