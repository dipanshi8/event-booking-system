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
 * Detect a MongoDB WriteConflict error (code 112).
 * Under high concurrency, multiple transactions can contend on the same
 * document and MongoDB aborts the loser with WriteConflict. The correct
 * response is to retry the transaction a small number of times.
 */
function isWriteConflict(err) {
  if (!err) return false;
  if (err.code === 112) return true;
  if (err.errorLabels && Array.isArray(err.errorLabels) &&
      err.errorLabels.includes('TransientTransactionError')) {
    return true;
  }
  return typeof err.message === 'string' && err.message.includes('WriteConflict');
}

const MAX_TRANSACTION_RETRIES = 15;

/**
 * Create a booking for the given event.
 *
 * All seat/booking writes happen inside a single transaction (Requirement 18.1):
 *   1. Insert a BookingRequest guard entry before the transaction (duplicate
 *      detection, Req 12.2) — on a duplicate-key collision, an active entry
 *      rejects the request with DuplicateRequestError (Req 12.1), while an
 *      expired entry is deleted and re-inserted (Req 12.3)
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

  // ------------------------------------------------------------------
  // Step 1 — duplicate-request guard (Requirements 12.1–12.3)
  // ------------------------------------------------------------------
  // The guard insert runs OUTSIDE the booking transaction on purpose: a
  // duplicate-key failure aborts the enclosing MongoDB transaction, which
  // would make every subsequent operation in that transaction fail. The
  // compound unique index still guarantees atomic duplicate detection, and a
  // failed booking removes its guard entry below so it never blocks retries.
  const expiresAt = new Date(Date.now() + 5000);
  const guardDoc = { userId, eventCode, quantity, expiresAt };
  let insertedOwnGuard = false;

  try {
    await BookingRequest.create([guardDoc]);
    insertedOwnGuard = true;
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      throw err;
    }

    const existing = await BookingRequest.findOne({ userId, eventCode, quantity });

    if (existing && existing.expiresAt > new Date()) {
      // Active guard entry — reject the duplicate submission
      throw new DuplicateRequestError();
    }

    // Stale (expired) entry — reclaim it and re-insert a fresh guard
    await BookingRequest.deleteOne({ userId, eventCode, quantity });
    await BookingRequest.create([{ ...guardDoc, expiresAt: new Date(Date.now() + 5000) }]);
    insertedOwnGuard = true;
  }

  // ------------------------------------------------------------------
  // Step 2 & 3 — run inside a transaction with WriteConflict retry
  //
  // Under high concurrency, multiple transactions contend on the same event
  // document. MongoDB aborts the loser with WriteConflict (error code 112,
  // labelled TransientTransactionError). The standard recovery is to retry
  // the entire transaction. We allow up to MAX_TRANSACTION_RETRIES attempts
  // before giving up. If seats run out during retries we surface that as
  // InsufficientSeatsError (409) rather than a 500.
  // ------------------------------------------------------------------
  let lastErr;
  for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt++) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // ----------------------------------------------------------------
      // Step 2 — event lookup + atomic seat decrement (Reqs 10.8, 11.1, 11.2)
      // ----------------------------------------------------------------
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

      // ----------------------------------------------------------------
      // Step 3 — persist the booking with an event snapshot (Reqs 10.4, 10.5)
      // ----------------------------------------------------------------
      const createdBooking = await Booking.create(
        [{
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
        }],
        { session }
      );

      await session.commitTransaction();
      session.endSession();
      // Mongoose resolves Model.create() with an array when given an array
      // input; normalize to the single document either way.
      return Array.isArray(createdBooking) ? createdBooking[0] : createdBooking;
    } catch (err) {
      // Full rollback: the seat decrement and booking insert are undone together
      // (Requirements 12.4, 18.3).
      try {
        await session.abortTransaction();
      } catch {
        // ignore abort errors
      }
      session.endSession();

      // Rethrow business errors immediately (no retry benefit)
      if (
        err instanceof NotFoundError ||
        err instanceof InsufficientSeatsError ||
        err instanceof DuplicateRequestError ||
        err instanceof ValidationError
      ) {
        // Clean up guard for definitive errors
        if (insertedOwnGuard) {
          try { await BookingRequest.deleteOne({ userId, eventCode, quantity }); } catch {}
        }
        throw err;
      }

      // Retry on transient WriteConflict
      if (isWriteConflict(err) && attempt < MAX_TRANSACTION_RETRIES - 1) {
        lastErr = err;
        // Small back-off to reduce contention on retry (exponential-ish)
        await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
        continue;
      }

      // Any other error or final retry: clean up guard and throw
      if (insertedOwnGuard) {
        try {
          await BookingRequest.deleteOne({ userId, eventCode, quantity });
        } catch {
          // Best-effort cleanup — TTL also removes expired guards eventually.
        }
      }
      throw err;
    }
  }

  // If all retries were WriteConflicts, determine the right error to surface.
  // Check if seats are still available; if not, this was effectively a contention
  // issue where seats ran out — surface that as InsufficientSeatsError (409).
  if (insertedOwnGuard) {
    try {
      await BookingRequest.deleteOne({ userId, eventCode, quantity });
    } catch {}
  }
  if (lastErr && isWriteConflict(lastErr)) {
    // Check if the event is sold out — if so, 409 is the right answer
    const finalEvent = await Event.findOne({ eventCode });
    if (!finalEvent) {
      throw new NotFoundError('Event not found');
    }
    if (finalEvent.availableSeats < quantity) {
      throw new InsufficientSeatsError(quantity, finalEvent.availableSeats);
    }
  }
  throw lastErr;
}

/**
 * Cancel a booking owned by the given user.
 *
 * Runs entirely inside a MongoDB transaction (Requirement 18.2):
 *   1. Transaction-scoped read of the booking, then ownership and
 *      future-event checks (Requirements 13.3, 13.4, 13.7)
 *   2. Atomic status flip confirmed -> cancelled with a cancellation
 *      timestamp; a null result means a concurrent cancel already won,
 *      so the request is rejected with ConflictError (Requirement 13.5)
 *   3. Atomic seat restoration ($inc availableSeats +quantity) so the
 *      status change and the seat refund commit together or not at all
 *      (Requirements 13.1, 13.2, 18.3)
 *
 * @param {string} userId    - Authenticated user's ID (must own the booking)
 * @param {string} bookingId  - ID of the booking to cancel
 * @returns {Promise<object>} The updated booking document
 * @throws {ValidationError}     400 — missing arguments or the event already took place
 * @throws {NotFoundError}       404 — booking (or its event) does not exist
 * @throws {AuthorizationError}  403 — booking belongs to a different user
 * @throws {ConflictError}       409 — booking is already cancelled
 */
export async function cancelBooking(userId, bookingId) {
  // --- Input validation (Requirement 15.1) ---
  if (!userId) {
    throw new ValidationError('User ID is required');
  }
  if (!bookingId) {
    throw new ValidationError('Booking ID is required');
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // ------------------------------------------------------------------
    // Step 1 — transaction-scoped booking read + guards (Requirement 18.2)
    // ------------------------------------------------------------------
    const booking = await Booking.findOne({ _id: bookingId }, null, { session });

    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (String(booking.userId) !== String(userId)) {
      throw new AuthorizationError('You can only cancel your own bookings');
    }

    // Past-event check: prefer the snapshot date captured at booking time,
    // falling back to a live Event lookup when the snapshot carries no date.
    let eventDate = booking.eventSnapshot?.date;
    if (!eventDate) {
      const liveEvent = await Event.findOne({ eventCode: booking.eventCode }, null, { session });
      eventDate = liveEvent?.date;
    }

    if (!eventDate || new Date(eventDate).getTime() <= Date.now()) {
      throw new ValidationError('Past events cannot be cancelled');
    }

    // ------------------------------------------------------------------
    // Step 2 — atomic status flip (Requirements 13.1, 13.5)
    // ------------------------------------------------------------------
    const cancellationTimestamp = new Date();
    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: bookingId, status: 'confirmed' },
      { $set: { status: 'cancelled', cancellationTimestamp } },
      { new: true, session }
    );

    if (!updatedBooking) {
      // A concurrent cancellation won the race — nothing left to cancel.
      throw new ConflictError('Booking is already cancelled');
    }

    // ------------------------------------------------------------------
    // Step 3 — atomic seat restoration (Requirements 13.2, 18.3)
    // ------------------------------------------------------------------
    const restoredEvent = await Event.findOneAndUpdate(
      { eventCode: booking.eventCode },
      { $inc: { availableSeats: booking.quantity } },
      { new: true, session }
    );

    if (!restoredEvent) {
      throw new NotFoundError('Event not found');
    }

    await session.commitTransaction();
    session.endSession();
    return updatedBooking;
  } catch (err) {
    // Both writes roll back together (Requirements 18.3, 13.2).
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
}

/**
 * Retrieve the booking history for a user.
 *
 * Returns every booking associated with the user — including cancelled
 * ones — ordered by bookingTimestamp descending. Each document carries the
 * denormalized eventSnapshot captured at booking time, so history stays
 * accurate after event edits or deletion (Requirements 14.1–14.3). The
 * query is scoped strictly to the requesting user's ID, so another user's
 * bookings can never leak into the result (Requirement 14.5).
 *
 * @param {string} userId - Authenticated user's ID
 * @returns {Promise<object[]>} The user's bookings, newest first
 * @throws {ValidationError} 400 — userId is missing
 */
export async function getUserBookings(userId) {
  if (!userId) {
    throw new ValidationError('User ID is required');
  }

  return Booking.find({ userId }).sort({ bookingTimestamp: -1 });
}
