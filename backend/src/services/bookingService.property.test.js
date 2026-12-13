/**
 * Property-based tests for bookingService.createBooking
 *
 * Requirement coverage: 10.3, 11.1, 12.1
 *
 * Uses fast-check against the service with mocked models (mirroring the
 * unit-test mock setup) so the service's transaction orchestration logic is
 * exercised across many generated inputs.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import { DuplicateRequestError } from '../errors/index.js';

// ---------------------------------------------------------------------------
// Mock setup for models (vi.hoisted so factories can reference the mocks)
// ---------------------------------------------------------------------------
const mockEvent = vi.hoisted(() => ({
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

const mockBooking = vi.hoisted(() => ({
  create: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  find: vi.fn(),
}));

const mockBookingRequest = vi.hoisted(() => ({
  create: vi.fn(),
  findOne: vi.fn(),
  deleteOne: vi.fn(),
}));

const mockSession = vi.hoisted(() => ({
  startTransaction: vi.fn(),
  commitTransaction: vi.fn(),
  abortTransaction: vi.fn(),
  endSession: vi.fn(),
}));

vi.mock('../models/Event.js', () => ({ default: mockEvent }));
vi.mock('../models/Booking.js', () => ({ default: mockBooking }));
vi.mock('../models/BookingRequest.js', () => ({ default: mockBookingRequest }));

vi.mock('mongoose', () => ({
  default: { startSession: vi.fn() },
  startSession: vi.fn(),
}));

import mongoose from 'mongoose';

let bookingService;
try {
  bookingService = await import('./bookingService.js');
} catch {
  bookingService = null;
}

function requireBookingService() {
  if (!bookingService || typeof bookingService.createBooking !== 'function') {
    throw new Error(
      'createBooking not found — implement src/services/bookingService.js to make these tests pass.'
    );
  }
  return bookingService;
}

// ---------------------------------------------------------------------------
// Reset mocks before each test
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
  mongoose.startSession.mockReset();
  mongoose.startSession.mockResolvedValue(mockSession);
});

// ---------------------------------------------------------------------------
// Smart generators: constrain to the valid input space of createBooking
// ---------------------------------------------------------------------------
const arbitraryQuantity = fc.integer({ min: 1, max: 25 });
const arbitraryPrice = fc
  .double({ min: 0, max: 500, noNaN: true })
  .map((p) => Math.round(p * 100) / 100);
const arbitraryNonEmptyString = fc
  .string({ minLength: 1, maxLength: 12 })
  .map((s) => s.replace(/\s/g, 'x') || 'x');
const arbitraryEventCode = fc
  .stringMatching(/^[A-Z0-9-]{3,12}$/);

function makeDuplicateKeyError() {
  const err = new Error('E11000 duplicate key error collection: bookingrequests');
  err.code = 11000;
  return err;
}

// ===========================================================================
// Feature: event-ticket-booking-system, Property 13: Booking Decreases Available Seats by Exactly Quantity
// For any valid booking (arbitrary event price/capacity, arbitrary quantity Q),
// the seat decrement issued by createBooking decreases availableSeats by
// exactly Q (guarded $inc), and the persisted booking's totalPrice equals
// price * Q.
// Validates: Requirements 10.3, 11.1
// ===========================================================================
describe('bookingService.createBooking — Property 13: seat decrement is exact', () => {
  it('always decrements availableSeats by exactly the booked quantity and prices the booking at price * quantity', async () => {
    const service = requireBookingService();

    await fc.assert(
      fc.asyncProperty(
        arbitraryEventCode,
        arbitraryQuantity,
        arbitraryPrice,
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 1, max: 500 }),
        async (eventCode, quantity, price, soldSeats, totalCapacity) => {
          vi.clearAllMocks();
          mongoose.startSession.mockResolvedValue(mockSession);

          const availableSeats = Math.max(totalCapacity - soldSeats, quantity);

          const eventDoc = {
            _id: 'event-prop-13',
            eventCode,
            name: 'Prop Thirteen Concert',
            date: new Date('2026-06-01T18:00:00Z'),
            venue: 'Property Hall',
            category: 'Music',
            price,
            totalCapacity,
            availableSeats,
          };

          mockBookingRequest.create.mockResolvedValue({ userId: 'prop-user', eventCode, quantity });
          mockEvent.findOne.mockResolvedValue(eventDoc);
          mockEvent.findOneAndUpdate.mockResolvedValue({
            ...eventDoc,
            availableSeats: availableSeats - quantity,
          });

          const createdBooking = {
            _id: 'booking-prop-13',
            userId: 'prop-user',
            eventCode,
            quantity,
            totalPrice: price * quantity,
            status: 'confirmed',
          };
          mockBooking.create.mockResolvedValue(createdBooking);

          const result = await service.createBooking('prop-user', eventCode, quantity);

          // Seat decrement is exactly the quantity, guarded by availability
          expect(mockEvent.findOneAndUpdate).toHaveBeenCalledTimes(1);
          const [filter, update, options] = mockEvent.findOneAndUpdate.mock.calls[0];
          expect(filter).toEqual({
            eventCode,
            availableSeats: { $gte: quantity },
          });
          expect(update).toEqual({ $inc: { availableSeats: -quantity } });
          expect(options.session).toBe(mockSession);

          // Booking persisted with the exact total price
          expect(mockBooking.create).toHaveBeenCalledTimes(1);
          const [bookingDocsArg] = mockBooking.create.mock.calls[0];
          const bookingDoc = Array.isArray(bookingDocsArg) ? bookingDocsArg[0] : bookingDocsArg;
          expect(bookingDoc.totalPrice).toBeCloseTo(price * quantity, 10);
          expect(bookingDoc.quantity).toBe(quantity);
          expect(bookingDoc.status).toBe('confirmed');

          // Transaction committed, never aborted
          expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
          expect(mockSession.abortTransaction).not.toHaveBeenCalled();

          expect(result).toEqual(createdBooking);
        }
      ),
      { numRuns: 25 }
    );
  });
});

// ===========================================================================
// Feature: event-ticket-booking-system, Property 18: Duplicate Booking Request Rejection
// For any (userId, eventCode, quantity) and any active (unexpired) duplicate
// guard entry, createBooking rejects with DuplicateRequestError (409) and
// persists no booking.
// Validates: Requirements 12.1, 12.2
// ===========================================================================
describe('bookingService.createBooking — Property 18: duplicate request rejection', () => {
  it('rejects with DuplicateRequestError (409) whenever an active duplicate request exists', async () => {
    const service = requireBookingService();

    await fc.assert(
      fc.asyncProperty(
        arbitraryNonEmptyString,
        arbitraryEventCode,
        arbitraryQuantity,
        fc.integer({ min: 1, max: 4999 }),
        async (userId, eventCode, quantity, msUntilExpiry) => {
          vi.clearAllMocks();
          mongoose.startSession.mockResolvedValue(mockSession);

          mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
          mockBookingRequest.findOne.mockResolvedValue({
            userId,
            eventCode,
            quantity,
            expiresAt: new Date(Date.now() + msUntilExpiry), // always active
          });
          mockEvent.findOne.mockResolvedValue({
            eventCode,
            price: 10,
            availableSeats: 100,
          });
          mockEvent.findOneAndUpdate.mockResolvedValue({ eventCode });
          mockBooking.create.mockResolvedValue({ _id: 'should-not-be-created' });

          await expect(
            service.createBooking(userId, eventCode, quantity)
          ).rejects.toBeInstanceOf(DuplicateRequestError);

          // Nothing is persisted for a rejected duplicate
          expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
          expect(mockBooking.create).not.toHaveBeenCalled();
          expect(mockSession.commitTransaction).not.toHaveBeenCalled();
          // The duplicate is rejected before any booking transaction starts
          expect(mongoose.startSession).not.toHaveBeenCalled();
          expect(mockSession.abortTransaction).not.toHaveBeenCalled();
          // The existing guard entry is looked up by the compound key
          expect(mockBookingRequest.findOne).toHaveBeenCalledWith(
            { userId, eventCode, quantity }
          );
        }
      ),
      { numRuns: 25 }
    );
  });

  it('never rejects a fresh request as a duplicate (no false positives)', async () => {
    const service = requireBookingService();

    await fc.assert(
      fc.asyncProperty(
        arbitraryEventCode,
        arbitraryQuantity,
        arbitraryPrice,
        async (eventCode, quantity, price) => {
          vi.clearAllMocks();
          mongoose.startSession.mockResolvedValue(mockSession);

          mockBookingRequest.create.mockResolvedValue({ userId: 'prop-user', eventCode, quantity });
          mockEvent.findOne.mockResolvedValue({
            eventCode,
            price,
            name: 'No False Positive Fest',
            date: new Date('2026-07-01T18:00:00Z'),
            venue: 'Hall',
            category: 'Music',
            availableSeats: quantity,
          });
          mockEvent.findOneAndUpdate.mockResolvedValue({ eventCode, price });
          mockBooking.create.mockResolvedValue({ _id: 'booking-no-false-positive' });

          const result = await service.createBooking('prop-user', eventCode, quantity);

          expect(result).toEqual({ _id: 'booking-no-false-positive' });
          expect(mockBookingRequest.findOne).not.toHaveBeenCalled();
          expect(mockBooking.create).toHaveBeenCalledTimes(1);
        }
      ),
      { numRuns: 25 }
    );
  });
});

// ===========================================================================
// Feature: event-ticket-booking-system, Property 19: Cancellation Atomically Restores Seats
// For any confirmed booking with quantity Q, cancelling it sets the booking
// status to 'cancelled' and issues a single $inc of availableSeats by +Q,
// with both writes (status update and seat restore) sharing one transaction
// session that is committed exactly once.
// Validates: Requirements 13.1, 13.2, 18.2, 18.3
// ===========================================================================
describe('bookingService.cancelBooking — Property 19: cancellation atomically restores seats', () => {
  it('always cancels via one guarded status update plus one exact seat restoration inside a single committed transaction', async () => {
    const service = requireBookingService();

    await fc.assert(
      fc.asyncProperty(
        arbitraryEventCode,
        arbitraryQuantity,
        arbitraryPrice,
        async (eventCode, quantity, price) => {
          vi.clearAllMocks();
          mongoose.startSession.mockResolvedValue(mockSession);

          const bookingId = 'booking-prop-19';
          const ownerId = 'prop-user-19';
          const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

          const confirmedBooking = {
            _id: bookingId,
            userId: ownerId,
            eventCode,
            quantity,
            status: 'confirmed',
            eventSnapshot: {
              name: 'Prop Nineteen Concert',
              date: futureDate,
              venue: 'Property Hall',
              category: 'Music',
              price,
            },
          };

          mockBooking.findOne.mockResolvedValue(confirmedBooking);
          const cancelledBooking = {
            ...confirmedBooking,
            status: 'cancelled',
            cancellationTimestamp: new Date(),
          };
          mockBooking.findOneAndUpdate.mockResolvedValue(cancelledBooking);
          mockEvent.findOneAndUpdate.mockResolvedValue({ eventCode, availableSeats: quantity });

          const result = await service.cancelBooking(ownerId, bookingId);

          // Status flip is the guarded atomic update on the confirmed booking
          expect(mockBooking.findOneAndUpdate).toHaveBeenCalledTimes(1);
          const [bookingFilter, bookingUpdate, bookingOptions] =
            mockBooking.findOneAndUpdate.mock.calls[0];
          expect(bookingFilter).toEqual({ _id: bookingId, status: 'confirmed' });
          expect(bookingUpdate.$set.status).toBe('cancelled');
          expect(bookingUpdate.$set.cancellationTimestamp).toBeInstanceOf(Date);

          // Seat restoration is a single exact $inc of availableSeats by Q
          expect(mockEvent.findOneAndUpdate).toHaveBeenCalledTimes(1);
          const [eventFilter, eventUpdate, eventOptions] = mockEvent.findOneAndUpdate.mock.calls[0];
          expect(eventFilter).toEqual({ eventCode });
          expect(eventUpdate).toEqual({ $inc: { availableSeats: quantity } });

          // Both writes share the same transaction session, committed once
          expect(bookingOptions.session).toBe(mockSession);
          expect(eventOptions.session).toBe(mockSession);
          expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
          expect(mockSession.abortTransaction).not.toHaveBeenCalled();

          expect(result.status).toBe('cancelled');
        }
      ),
      { numRuns: 25 }
    );
  });
});

// ===========================================================================
// Feature: event-ticket-booking-system, Property 20: Booking History Isolation
// For any two distinct users A and B, getUserBookings(B) queries strictly by
// B's userId (never A's) and every returned booking belongs to B, each
// carrying its eventSnapshot.
// Validates: Requirements 14.1, 14.2, 14.5
// ===========================================================================
describe('bookingService.getUserBookings — Property 20: booking history isolation', () => {
  it('never returns another user’s bookings and always scopes the history query to the requesting user', async () => {
    const service = requireBookingService();

    await fc.assert(
      fc.asyncProperty(
        arbitraryNonEmptyString,
        arbitraryNonEmptyString,
        arbitraryEventCode,
        fc.integer({ min: 1, max: 6 }),
        async (userA, userB, eventCode, bookingCount) => {
          // Guarantee the two generated user IDs are distinct
          const userIdA = userA;
          const userIdB = userB === userIdA ? `${userB}-distinct` : userB;

          vi.clearAllMocks();
          mongoose.startSession.mockResolvedValue(mockSession);

          const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
          const snapshot = {
            name: 'Prop Twenty Concert',
            date: futureDate,
            venue: 'Property Hall',
            category: 'Music',
            price: 42,
          };

          const userBDocs = Array.from({ length: bookingCount }, (_, i) => ({
            _id: `booking-prop-20-${i}`,
            userId: userIdB,
            eventCode,
            quantity: i + 1,
            totalPrice: 42 * (i + 1),
            status: i % 2 === 0 ? 'confirmed' : 'cancelled',
            eventSnapshot: snapshot,
          }));

          const sortFn = vi.fn().mockResolvedValue(userBDocs);
          mockBooking.find.mockImplementation(() => ({ sort: sortFn }));

          const result = await service.getUserBookings(userIdB);

          // The history query is scoped strictly to user B, never user A
          expect(mockBooking.find).toHaveBeenCalledTimes(1);
          const queryArg = mockBooking.find.mock.calls[0][0];
          expect(queryArg).toEqual({ userId: userIdB });
          expect(queryArg).not.toEqual({ userId: userIdA });
          expect(JSON.stringify(queryArg)).not.toContain(JSON.stringify(userIdA));

          // Sorted newest-first
          expect(sortFn).toHaveBeenCalledWith({ bookingTimestamp: -1 });

          // Every returned booking belongs to user B and carries its snapshot
          expect(result).toHaveLength(bookingCount);
          for (const booking of result) {
            expect(booking.userId).toBe(userIdB);
            expect(booking.userId).not.toBe(userIdA);
            expect(booking.eventSnapshot).toBeDefined();
            expect(booking.eventSnapshot.name).toBe(snapshot.name);
          }
        }
      ),
      { numRuns: 25 }
    );
  });
});
