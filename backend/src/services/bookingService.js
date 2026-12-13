/**
 * Booking service
 *
 * Handles booking creation, cancellation, and booking history.
 * Booking creation runs entirely inside a MongoDB transaction so the
 * duplicate-request guard insert, the atomic seat decrement, and the booking
 * insert either all succeed or all roll back.
 *
 * Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5, 13.1–13.7, 14.1–14.5,
 *               18.1–18.3
 */

import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Booking from '../models/Booking.js';
import BookingRequest from '../models/BookingRequest.js';
import {
  ValidationError,
  NotFoundError,
  InsufficientSeatsError,
  DuplicateRequestError,
  AuthorizationError,
  ConflictError,
} from '../errors/index.js';

/**
 * Detect a MongoDB duplicate-key failure across the error shapes mongoose
 * can surface (top-level code, bulk write errors, or an E11000 message).
 */
function isDuplicateKeyError(err) {
  if (!err) return false;
  if (err.code === 11000) return true;
  if (Array.isArray(err.writeErrors) && err.writeErrors.some((we) => we?.code === 11000)) {
    return true;
  }
  return typeof err.message === 'string' && err.message.includes('E11000');
}

/**
 * Create a booking for the given event.
 *
 * All writes happen inside a single transaction (Requirement 18.1):
 *   1. Insert a BookingRequest guard entry (duplicate detection, Req 12.2)
 *      — on a duplicate-key collision, an active entry rejects the request
 *        with DuplicateRequestError (Req 12.1), while an expired entry is
 *        deleted and re-inserted inside the same transaction (Req 12.3)
 *   2. Atomically decrement availableSeats with a guarded $inc that can
 *      never drive the counter negative (Requirements 10.3, 11.1, 11.2)
 *   3. Insert the Booking with a snapshot of the event at booking time
 *      (Requirements 10.4, 10.5)
 *
 * Any failure aborts the transaction, rolling back the guard entry, the seat
 * decrement, and the booking (Requirements 12.4, 18.3).
 *
 * @param {string} userId    - Authenticated user's ID
 * @param {string} eventCode - Unique event identifier
 * @param {number} quantity  - Positive integer ticket count
 * @returns {Promise<object>} The created booking document
 * @throws {ValidationError}        400 — quantity is not a positive integer
 * @throws {NotFoundError}          404 — eventCode does not exist
 * @throws {InsufficientSeatsError} 409 — quantity exceeds availableSeats
 * @throws {DuplicateRequestError}  409 — identical active request within 5s
 */
export async function createBooking(userId, eventCode, quantity) {
  // --- Input validation (Requirement 10.7) ---
  if (!userId) {
    throw new ValidationError('User ID is required');
  }
  if (!eventCode) {
    throw new ValidationError('Event code is required');
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError('Quantity must be a positive integer');
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // ------------------------------------------------------------------
    // Step 1 — duplicate-request guard (Requirements 12.1–12.3)
    // ------------------------------------------------------------------
    const expiresAt = new Date(Date.now() + 5000);
    const guardDoc = { userId, eventCode, quantity, expiresAt };

    try {
      await BookingRequest.create(guardDoc, { session });
    } catch (err) {
      if (!isDuplicateKeyError(err)) {
        throw err;
      }

      const existing = await BookingRequest.findOne(
        { userId, eventCode, quantity },
        null,
        { session }
      );

      if (existing && existing.expiresAt > new Date()) {
        // Active guard entry — reject the duplicate submission
        throw new DuplicateRequestError();
      }

      // Stale (expired) entry — reclaim it atomically within the transaction
      await BookingRequest.deleteOne({ userId, eventCode, quantity }, { session });
      await BookingRequest.create({ ...guardDoc, expiresAt: new Date(Date.now() + 5000) }, { session });
    }

    // ------------------------------------------------------------------
    // Step 2 — event lookup + atomic seat decrement (Requirements 10.8, 11.1, 11.2)
    // ------------------------------------------------------------------
    const event = await Event.findOne({ eventCode }, null, { session });

    if (!event) {
      throw new NotFoundError('Event not found');
    }

    // The $gte guard in the filter makes the decrement atomic: if fewer than
    // `quantity` seats remain, findOneAndUpdate matches nothing and returns null,
    // so availableSeats can never become negative (Requirement 11.1).
    const updatedEvent = await Event.findOneAndUpdate(
      { eventCode, availableSeats: { $gte: quantity } },
      { $inc: { availableSeats: -quantity } },
      { new: true, session }
    );

    if (!updatedEvent) {
      throw new InsufficientSeatsError(quantity, event.availableSeats);
    }

    // ------------------------------------------------------------------
    // Step 3 — persist the booking with an event snapshot (Requirements 10.4, 10.5)
    // ------------------------------------------------------------------
    const booking = await Booking.create(
      {
        userId,
        eventCode,
        quantity,
        totalPrice: updatedEvent.price * quantity,
        status: 'confirmed',
        bookingTimestamp: new Date(),
        eventSnapshot: {
          name: updatedEvent.name,
          date: updatedEvent.date,
          venue: updatedEvent.venue,
          category: updatedEvent.category,
          price: updatedEvent.price,
        },
      },
      { session }
    );

    await session.commitTransaction();
    session.endSession();
    return booking;
  } catch (err) {
    // Full rollback: guard entry, seat decrement, and booking insert are all
    // undone together (Requirements 12.4, 18.3).
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
}

/**
 * Cancel a booking — implemented in task 8.1.
 */
export async function cancelBooking() {
  throw new Error('Not implemented: cancelBooking (task 8.1)');
}

/**
 * Retrieve the booking history for a user — implemented in task 8.1.
 */
export async function getUserBookings() {
  throw new Error('Not implemented: getUserBookings (task 8.1)');
}
