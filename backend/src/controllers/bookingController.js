/**
 * Booking controller
 *
 * Thin HTTP layer: extracts request data, delegates to bookingService,
 * and formats the response. `authenticateToken` has already populated
 * `req.user.userId` by the time these handlers run.
 *
 * Requirements: 10.1–10.8, 12.1–12.5, 13.1–13.7, 14.1–14.5
 */

import * as bookingService from '../services/bookingService.js';

/**
 * POST /bookings
 * Body: { eventCode, quantity }
 * Response 201: the created booking document (confirmed, with eventSnapshot)
 */
export async function createBooking(req, res, next) {
  try {
    const { eventCode, quantity } = req.body;
    const booking = await bookingService.createBooking(
      req.user.userId,
      eventCode,
      quantity
    );
    res.status(201).json(booking);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /bookings/:bookingId
 * Response 200: the updated (cancelled) booking document
 */
export async function cancelBooking(req, res, next) {
  try {
    const booking = await bookingService.cancelBooking(
      req.user.userId,
      req.params.bookingId
    );
    res.status(200).json(booking);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /bookings/my-bookings
 * Response 200: array of the requesting user's bookings, newest first
 */
export async function getMyBookings(req, res, next) {
  try {
    const bookings = await bookingService.getUserBookings(req.user.userId);
    res.status(200).json(bookings);
  } catch (err) {
    next(err);
  }
}
