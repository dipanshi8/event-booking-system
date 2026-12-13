/**
 * Unit tests for bookingService.createBooking
 *
 * TDD Red Phase — these tests are written BEFORE the service exists.
 * They will all fail until `src/services/bookingService.js` is implemented (task 7.1).
 *
 * Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5, 18.1, 18.3
 * Testing approach: Mock Event/Booking/BookingRequest models and mongoose
 * sessions, following the eventService unit-test conventions.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ValidationError,
  NotFoundError,
  InsufficientSeatsError,
  DuplicateRequestError,
  AuthorizationError,
  ConflictError,
} from '../errors/index.js';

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

// Lazy import of bookingService — will fail in red phase because the file doesn't exist yet
let bookingService;
try {
  bookingService = await import('./bookingService.js');
} catch {
  bookingService = null;
}

// ---------------------------------------------------------------------------
// Helper: fail fast if the service module could not be loaded.
// ---------------------------------------------------------------------------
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
// Shared fixtures
// ---------------------------------------------------------------------------
const userId = 'user-id-001';
const eventCode = 'CONCERT-2025';

const eventDoc = {
  _id: 'event-id-001',
  eventCode,
  name: 'Summer Concert',
  date: new Date('2025-12-01T18:00:00Z'),
  venue: 'Madison Square Garden',
  category: 'Music',
  price: 50,
  totalCapacity: 100,
  availableSeats: 80,
};

function mockHappyPath(quantity = 2) {
  // Duplicate guard insert succeeds
  mockBookingRequest.create.mockResolvedValue({ userId, eventCode, quantity });

  // Event exists inside the transaction
  mockEvent.findOne.mockResolvedValue({ ...eventDoc });

  // Atomic seat decrement succeeds and returns the updated event
  mockEvent.findOneAndUpdate.mockResolvedValue({
    ...eventDoc,
    availableSeats: eventDoc.availableSeats - quantity,
  });

  // Booking insert succeeds
  mockBooking.create.mockResolvedValue({
    _id: 'booking-id-001',
    userId,
    eventCode,
    quantity,
    totalPrice: eventDoc.price * quantity,
    status: 'confirmed',
  });
}

function makeDuplicateKeyError() {
  const err = new Error('E11000 duplicate key error collection: bookingrequests');
  err.code = 11000;
  return err;
}

// ===========================================================================
// 1. Happy path — booking created, seats decremented atomically
// Requirements: 10.1, 10.3, 10.4, 10.5, 11.1, 18.1
// ===========================================================================
describe('bookingService.createBooking — happy path', () => {
  it('returns the created booking document on success', async () => {
    const service = requireBookingService();
    mockHappyPath(2);

    const createdBooking = {
      _id: 'booking-id-001',
      userId,
      eventCode,
      quantity: 2,
      totalPrice: 100,
      status: 'confirmed',
    };
    mockBooking.create.mockResolvedValue(createdBooking);

    const result = await service.createBooking(userId, eventCode, 2);

    expect(result).toEqual(createdBooking);
  });

  it('calls Event.findOneAndUpdate with the seat-guard filter and $inc decrement (Requirement 11.1)', async () => {
    const service = requireBookingService();
    mockHappyPath(3);

    await service.createBooking(userId, eventCode, 3);

    expect(mockEvent.findOneAndUpdate).toHaveBeenCalledWith(
      { eventCode, availableSeats: { $gte: 3 } },
      { $inc: { availableSeats: -3 } },
      expect.objectContaining({ new: true, session: mockSession })
    );
  });

  it('creates a Booking with status confirmed, totalPrice = price * quantity, and the event snapshot (Requirements 10.4, 10.5)', async () => {
    const service = requireBookingService();
    mockHappyPath(4);

    await service.createBooking(userId, eventCode, 4);

    expect(mockBooking.create).toHaveBeenCalledTimes(1);
    const [bookingDocsArg, bookingOpts] = mockBooking.create.mock.calls[0];
    // Mongoose requires an array payload so the { session } option is honored
    expect(Array.isArray(bookingDocsArg)).toBe(true);
    expect(bookingDocsArg[0]).toMatchObject({
      userId,
      eventCode,
      quantity: 4,
      totalPrice: eventDoc.price * 4,
      status: 'confirmed',
      eventSnapshot: {
        name: eventDoc.name,
        date: eventDoc.date,
        venue: eventDoc.venue,
        category: eventDoc.category,
        price: eventDoc.price,
      },
    });
    expect(bookingOpts).toMatchObject({ session: mockSession });
  });

  it('inserts a BookingRequest guard entry with a ~5 second expiry before the booking transaction (Requirement 12.3)', async () => {
    const service = requireBookingService();
    mockHappyPath(1);

    const before = Date.now();
    await service.createBooking(userId, eventCode, 1);
    const after = Date.now();

    expect(mockBookingRequest.create).toHaveBeenCalledTimes(1);
    const [docsArg] = mockBookingRequest.create.mock.calls[0];
    expect(Array.isArray(docsArg)).toBe(true);
    const guard = docsArg[0];
    expect(guard).toMatchObject({ userId, eventCode, quantity: 1 });
    expect(guard.expiresAt).toBeInstanceOf(Date);
    expect(guard.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 5000 - 1000);
    expect(guard.expiresAt.getTime()).toBeLessThanOrEqual(after + 5000 + 1000);
  });

  it('commits the transaction on success (Requirement 18.1)', async () => {
    const service = requireBookingService();
    mockHappyPath(2);

    await service.createBooking(userId, eventCode, 2);

    expect(mockSession.startTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('runs the seat decrement and booking insert on the same transaction session; the guard insert runs on its own atomic write (Requirement 18.1)', async () => {
    const service = requireBookingService();
    mockHappyPath(2);

    await service.createBooking(userId, eventCode, 2);

    const [, , eventOpts] = mockEvent.findOneAndUpdate.mock.calls[0];
    const [, bookingOpts] = mockBooking.create.mock.calls[0];

    expect(eventOpts.session).toBe(mockSession);
    expect(bookingOpts.session).toBe(mockSession);
  });
});

// ===========================================================================
// 2. 404 NotFoundError — event does not exist (Requirement 10.8)
// ===========================================================================
describe('bookingService.createBooking — NotFoundError: event not found', () => {
  it('throws NotFoundError (404) when the event does not exist', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({ userId, eventCode, quantity: 2 });
    mockEvent.findOne.mockResolvedValue(null);
    mockEvent.findOneAndUpdate.mockResolvedValue(null);

    await expect(service.createBooking(userId, 'NO-SUCH-EVENT', 2)).rejects.toThrow(
      NotFoundError
    );
  });

  it('NotFoundError has statusCode 404 and code NOT_FOUND', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue(null);

    try {
      await service.createBooking(userId, 'NO-SUCH-EVENT', 2);
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    }
  });

  it('does NOT decrement seats or insert a Booking when the event is missing', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue(null);

    await expect(service.createBooking(userId, 'NO-SUCH-EVENT', 2)).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockBooking.create).not.toHaveBeenCalled();
  });

  it('aborts the transaction when the event is missing', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue(null);

    await expect(service.createBooking(userId, 'NO-SUCH-EVENT', 2)).rejects.toThrow(
      NotFoundError
    );

    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 3. 409 InsufficientSeatsError — quantity exceeds available seats
// Requirements: 10.2, 11.2
// ===========================================================================
describe('bookingService.createBooking — InsufficientSeatsError', () => {
  it('throws InsufficientSeatsError (409) when findOneAndUpdate returns null due to insufficient seats', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, availableSeats: 1 });
    mockEvent.findOneAndUpdate.mockResolvedValue(null); // guard filter matched nothing

    await expect(service.createBooking(userId, eventCode, 5)).rejects.toThrow(
      InsufficientSeatsError
    );
  });

  it('InsufficientSeatsError has statusCode 409 and code INSUFFICIENT_SEATS', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, availableSeats: 3 });
    mockEvent.findOneAndUpdate.mockResolvedValue(null);

    try {
      await service.createBooking(userId, eventCode, 10);
      throw new Error('Expected InsufficientSeatsError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InsufficientSeatsError);
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('INSUFFICIENT_SEATS');
    }
  });

  it('includes requested and available seat counts in the error details', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, availableSeats: 3 });
    mockEvent.findOneAndUpdate.mockResolvedValue(null);

    try {
      await service.createBooking(userId, eventCode, 10);
      throw new Error('Expected InsufficientSeatsError to be thrown');
    } catch (err) {
      expect(err.details).toMatchObject({ requested: 10, available: 3 });
    }
  });

  it('does NOT insert a Booking when seats are insufficient', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, availableSeats: 0 });
    mockEvent.findOneAndUpdate.mockResolvedValue(null);

    await expect(service.createBooking(userId, eventCode, 1)).rejects.toThrow(
      InsufficientSeatsError
    );

    expect(mockBooking.create).not.toHaveBeenCalled();
  });

  it('aborts the transaction so no stale BookingRequest is persisted (Requirements 12.4, 18.3)', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, availableSeats: 0 });
    mockEvent.findOneAndUpdate.mockResolvedValue(null);

    await expect(service.createBooking(userId, eventCode, 1)).rejects.toThrow(
      InsufficientSeatsError
    );

    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
    // The failed booking removes its own guard entry so it cannot block retries
    expect(mockBookingRequest.deleteOne).toHaveBeenCalledWith({
      userId,
      eventCode,
      quantity: 1,
    });
  });
});

// ===========================================================================
// 4. 409 DuplicateRequestError — identical active request within 5 seconds
// Requirements: 12.1, 12.2
// ===========================================================================
describe('bookingService.createBooking — DuplicateRequestError: active duplicate request', () => {
  it('throws DuplicateRequestError (409) when the guard insert hits code 11000 and the existing request is still active', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      userId,
      eventCode,
      quantity: 2,
      expiresAt: new Date(Date.now() + 4000), // active
    });

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      DuplicateRequestError
    );
  });

  it('DuplicateRequestError has statusCode 409 and code DUPLICATE_REQUEST', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() + 4000),
    });

    try {
      await service.createBooking(userId, eventCode, 2);
      throw new Error('Expected DuplicateRequestError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(DuplicateRequestError);
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('DUPLICATE_REQUEST');
    }
  });

  it('looks the existing request up by userId, eventCode, and quantity (Requirement 12.2)', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() + 4000),
    });

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      DuplicateRequestError
    );

    expect(mockBookingRequest.findOne).toHaveBeenCalledWith(
      { userId, eventCode, quantity: 2 }
    );
  });

  it('performs no Event update and no Booking insert for a rejected duplicate', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() + 4000),
    });

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      DuplicateRequestError
    );

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockBooking.create).not.toHaveBeenCalled();
  });

  it('never starts a booking transaction when a duplicate is detected (Requirement 12.1)', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockRejectedValue(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() + 4000),
    });

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      DuplicateRequestError
    );

    expect(mongoose.startSession).not.toHaveBeenCalled();
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 5. Stale reclaim — expired BookingRequest is deleted and booking proceeds
// Requirements: 12.3, 12.5
// ===========================================================================
describe('bookingService.createBooking — stale BookingRequest reclaim', () => {
  it('deletes the expired request, inserts a fresh guard entry, and completes the booking', async () => {
    const service = requireBookingService();

    // First insert collides with the stale entry, retry succeeds
    mockBookingRequest.create
      .mockResolvedValue({ fresh: true })
      .mockRejectedValueOnce(makeDuplicateKeyError());

    mockBookingRequest.findOne.mockResolvedValue({
      userId,
      eventCode,
      quantity: 2,
      expiresAt: new Date(Date.now() - 1000), // stale / expired
    });
    mockBookingRequest.deleteOne.mockResolvedValue({ deletedCount: 1 });

    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({
      ...eventDoc,
      availableSeats: eventDoc.availableSeats - 2,
    });
    mockBooking.create.mockResolvedValue({ _id: 'booking-id-stale-reclaim' });

    const result = await service.createBooking(userId, eventCode, 2);

    expect(result).toEqual({ _id: 'booking-id-stale-reclaim' });
  });

  it('deletes the stale request by the compound key within the transaction', async () => {
    const service = requireBookingService();

    mockBookingRequest.create
      .mockResolvedValue({ fresh: true })
      .mockRejectedValueOnce(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() - 1000),
    });
    mockBookingRequest.deleteOne.mockResolvedValue({ deletedCount: 1 });
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({ ...eventDoc });
    mockBooking.create.mockResolvedValue({});

    await service.createBooking(userId, eventCode, 2);

    expect(mockBookingRequest.deleteOne).toHaveBeenCalledWith(
      { userId, eventCode, quantity: 2 }
    );
  });

  it('inserts a fresh guard entry after the reclaim (two create calls total)', async () => {
    const service = requireBookingService();

    mockBookingRequest.create
      .mockResolvedValue({ fresh: true })
      .mockRejectedValueOnce(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() - 1000),
    });
    mockBookingRequest.deleteOne.mockResolvedValue({ deletedCount: 1 });
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({ ...eventDoc });
    mockBooking.create.mockResolvedValue({});

    await service.createBooking(userId, eventCode, 2);

    expect(mockBookingRequest.create).toHaveBeenCalledTimes(2);
  });

  it('commits the transaction after a successful stale reclaim', async () => {
    const service = requireBookingService();

    mockBookingRequest.create
      .mockResolvedValue({ fresh: true })
      .mockRejectedValueOnce(makeDuplicateKeyError());
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() - 1000),
    });
    mockBookingRequest.deleteOne.mockResolvedValue({ deletedCount: 1 });
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({ ...eventDoc });
    mockBooking.create.mockResolvedValue({});

    await service.createBooking(userId, eventCode, 2);

    expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 6. Concurrency — two simultaneous identical requests
// Requirements: 11.1, 12.1, 12.2
// ===========================================================================
describe('bookingService.createBooking — two simultaneous identical requests', () => {
  it('resolves exactly one request and rejects the other with DuplicateRequestError', async () => {
    const service = requireBookingService();

    // First guard insert wins; the second collides on the unique index
    let createCalls = 0;
    mockBookingRequest.create.mockImplementation(async () => {
      createCalls += 1;
      if (createCalls === 1) {
        return { userId, eventCode, quantity: 2 };
      }
      throw makeDuplicateKeyError();
    });

    // The colliding request finds an active guard entry
    mockBookingRequest.findOne.mockResolvedValue({
      userId,
      eventCode,
      quantity: 2,
      expiresAt: new Date(Date.now() + 5000),
    });

    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({
      ...eventDoc,
      availableSeats: eventDoc.availableSeats - 2,
    });
    mockBooking.create.mockResolvedValue({ _id: 'booking-id-race-winner' });

    const outcomes = await Promise.allSettled([
      service.createBooking(userId, eventCode, 2),
      service.createBooking(userId, eventCode, 2),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(DuplicateRequestError);
    expect(rejected[0].reason.statusCode).toBe(409);
  });

  it('persists exactly one Booking for the winning request', async () => {
    const service = requireBookingService();

    let createCalls = 0;
    mockBookingRequest.create.mockImplementation(async () => {
      createCalls += 1;
      if (createCalls === 1) return { userId, eventCode, quantity: 2 };
      throw makeDuplicateKeyError();
    });
    mockBookingRequest.findOne.mockResolvedValue({
      expiresAt: new Date(Date.now() + 5000),
    });
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({ ...eventDoc });
    mockBooking.create.mockResolvedValue({ _id: 'booking-id-race-winner' });

    await Promise.allSettled([
      service.createBooking(userId, eventCode, 2),
      service.createBooking(userId, eventCode, 2),
    ]);

    expect(mockBooking.create).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
    // The losing duplicate request is rejected before any transaction starts
    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 7. 400 ValidationError — invalid quantity (Requirement 10.7)
// ===========================================================================
describe('bookingService.createBooking — ValidationError: invalid quantity', () => {
  it.each([0, -1, 2.5])('throws ValidationError (400) when quantity is %s', async (quantity) => {
    const service = requireBookingService();
    mockHappyPath(quantity);

    await expect(service.createBooking(userId, eventCode, quantity)).rejects.toThrow(
      ValidationError
    );
  });

  it('ValidationError has statusCode 400 and code VALIDATION_ERROR for quantity 0', async () => {
    const service = requireBookingService();
    mockHappyPath(0);

    try {
      await service.createBooking(userId, eventCode, 0);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('performs no database work at all when the quantity is invalid', async () => {
    const service = requireBookingService();
    mockHappyPath(2.5);

    await expect(service.createBooking(userId, eventCode, 2.5)).rejects.toThrow(ValidationError);

    expect(mongoose.startSession).not.toHaveBeenCalled();
    expect(mockBookingRequest.create).not.toHaveBeenCalled();
    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockBooking.create).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 8. Rollback — failure after the seat decrement aborts the transaction
// Requirements: 18.1, 18.3, 12.4
// ===========================================================================
describe('bookingService.createBooking — rollback on late failure', () => {
  it('aborts the transaction when the Booking insert fails after the seat decrement', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockResolvedValue({
      ...eventDoc,
      availableSeats: eventDoc.availableSeats - 2,
    });
    mockBooking.create.mockRejectedValue(new Error('boom: booking insert failed'));

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      'boom: booking insert failed'
    );

    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('aborts the transaction when the seat decrement itself fails unexpectedly', async () => {
    const service = requireBookingService();

    mockBookingRequest.create.mockResolvedValue({});
    mockEvent.findOne.mockResolvedValue({ ...eventDoc });
    mockEvent.findOneAndUpdate.mockRejectedValue(new Error('boom: event update failed'));

    await expect(service.createBooking(userId, eventCode, 2)).rejects.toThrow(
      'boom: event update failed'
    );

    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 9. cancelBooking — happy path (Requirements 13.1, 13.2, 18.2, 18.3)
// ===========================================================================
const bookingId = 'booking-id-cancel-001';
const futureEventDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
const pastEventDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

const confirmedBooking = {
  _id: bookingId,
  userId,
  eventCode,
  quantity: 3,
  totalPrice: eventDoc.price * 3,
  bookingTimestamp: new Date(Date.now() - 60 * 1000),
  status: 'confirmed',
  eventSnapshot: {
    name: eventDoc.name,
    date: futureEventDate,
    venue: eventDoc.venue,
    category: eventDoc.category,
    price: eventDoc.price,
  },
};

function mockCancelHappyPath() {
  mockBooking.findOne.mockResolvedValue({ ...confirmedBooking });
  mockBooking.findOneAndUpdate.mockResolvedValue({
    ...confirmedBooking,
    status: 'cancelled',
    cancellationTimestamp: new Date(),
  });
  mockEvent.findOneAndUpdate.mockResolvedValue({
    ...eventDoc,
    availableSeats: eventDoc.availableSeats + confirmedBooking.quantity,
  });
}

describe('bookingService.cancelBooking — happy path', () => {
  it('returns the updated booking with status cancelled and a cancellation timestamp', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    const result = await service.cancelBooking(userId, bookingId);

    expect(result.status).toBe('cancelled');
    expect(result.cancellationTimestamp).toBeInstanceOf(Date);
  });

  it('fetches the booking with a transaction-scoped read (Requirement 18.2)', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    await service.cancelBooking(userId, bookingId);

    expect(mockBooking.findOne).toHaveBeenCalledWith(
      { _id: bookingId },
      null,
      expect.objectContaining({ session: mockSession })
    );
  });

  it('flips the status atomically via findOneAndUpdate on the confirmed booking (Requirement 13.1)', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    await service.cancelBooking(userId, bookingId);

    expect(mockBooking.findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [filter, update, options] = mockBooking.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: bookingId, status: 'confirmed' });
    expect(update.$set.status).toBe('cancelled');
    expect(update.$set.cancellationTimestamp).toBeInstanceOf(Date);
    expect(options).toMatchObject({ new: true, session: mockSession });
  });

  it('restores availableSeats by exactly the booking quantity on the event (Requirement 13.2)', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    await service.cancelBooking(userId, bookingId);

    expect(mockEvent.findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [eventFilter, eventUpdate, eventOptions] = mockEvent.findOneAndUpdate.mock.calls[0];
    expect(eventFilter).toEqual({ eventCode });
    expect(eventUpdate).toEqual({ $inc: { availableSeats: confirmedBooking.quantity } });
    expect(eventOptions.session).toBe(mockSession);
  });

  it('runs the status update and the seat restore on the same transaction session (Requirements 18.2, 18.3)', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    await service.cancelBooking(userId, bookingId);

    const [, , bookingOpts] = mockBooking.findOneAndUpdate.mock.calls[0];
    const [, , eventOpts] = mockEvent.findOneAndUpdate.mock.calls[0];
    expect(bookingOpts.session).toBe(mockSession);
    expect(eventOpts.session).toBe(mockSession);
  });

  it('commits the transaction on success and never aborts it', async () => {
    const service = requireBookingService();
    mockCancelHappyPath();

    await service.cancelBooking(userId, bookingId);

    expect(mockSession.startTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
  });
});

// ===========================================================================
// 10. cancelBooking — 404 NotFoundError (Requirement 13.7)
// ===========================================================================
describe('bookingService.cancelBooking — NotFoundError: booking missing', () => {
  it('throws NotFoundError (404) when the booking does not exist', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue(null);

    await expect(service.cancelBooking(userId, 'no-such-booking')).rejects.toThrow(NotFoundError);
  });

  it('NotFoundError has statusCode 404 and code NOT_FOUND', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue(null);

    try {
      await service.cancelBooking(userId, bookingId);
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    }
  });

  it('performs no status update and no seat restore, and aborts the transaction', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue(null);

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(NotFoundError);

    expect(mockBooking.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
  });
});

// ===========================================================================
// 11. cancelBooking — 403 AuthorizationError (Requirement 13.3)
// ===========================================================================
describe('bookingService.cancelBooking — AuthorizationError: not the owner', () => {
  it('throws AuthorizationError (403) when the booking belongs to a different user', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking, userId: 'someone-else' });

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(AuthorizationError);
  });

  it('AuthorizationError has statusCode 403 and code AUTHORIZATION_ERROR', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking, userId: 'someone-else' });

    try {
      await service.cancelBooking(userId, bookingId);
      throw new Error('Expected AuthorizationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthorizationError);
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('AUTHORIZATION_ERROR');
    }
  });

  it('performs no status update and no seat restore, and aborts the transaction', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking, userId: 'someone-else' });

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(AuthorizationError);

    expect(mockBooking.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 12. cancelBooking — 400 ValidationError for past events (Requirement 13.4)
// ===========================================================================
describe('bookingService.cancelBooking — ValidationError: event already took place', () => {
  it('throws ValidationError (400) when the event snapshot date is in the past', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({
      ...confirmedBooking,
      eventSnapshot: { ...confirmedBooking.eventSnapshot, date: pastEventDate },
    });

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 and code VALIDATION_ERROR', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({
      ...confirmedBooking,
      eventSnapshot: { ...confirmedBooking.eventSnapshot, date: pastEventDate },
    });

    try {
      await service.cancelBooking(userId, bookingId);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('falls back to a live Event lookup when the snapshot has no date and still rejects past events', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({
      ...confirmedBooking,
      eventSnapshot: { ...confirmedBooking.eventSnapshot, date: undefined },
    });
    mockEvent.findOne.mockResolvedValue({ ...eventDoc, date: pastEventDate });

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(ValidationError);
  });

  it('performs no status update and no seat restore, and aborts the transaction', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({
      ...confirmedBooking,
      eventSnapshot: { ...confirmedBooking.eventSnapshot, date: pastEventDate },
    });

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(ValidationError);

    expect(mockBooking.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 13. cancelBooking — 409 ConflictError for already-cancelled bookings (Requirement 13.5)
// ===========================================================================
describe('bookingService.cancelBooking — ConflictError: already cancelled', () => {
  it('throws ConflictError (409) when the status update matches no confirmed booking', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking });
    mockBooking.findOneAndUpdate.mockResolvedValue(null); // concurrent cancel won the race

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(ConflictError);
  });

  it('ConflictError has statusCode 409 and code CONFLICT', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking });
    mockBooking.findOneAndUpdate.mockResolvedValue(null);

    try {
      await service.cancelBooking(userId, bookingId);
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CONFLICT');
    }
  });

  it('does NOT restore seats and aborts the transaction', async () => {
    const service = requireBookingService();
    mockBooking.findOne.mockResolvedValue({ ...confirmedBooking });
    mockBooking.findOneAndUpdate.mockResolvedValue(null);

    await expect(service.cancelBooking(userId, bookingId)).rejects.toThrow(ConflictError);

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
    expect(mockSession.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalledTimes(1);
  });
});

// ===========================================================================
// 14. getUserBookings — history retrieval (Requirements 14.1, 14.2, 14.3, 14.5)
// ===========================================================================
function mockBookingFind(docs) {
  const sortFn = vi.fn().mockResolvedValue(docs);
  mockBooking.find.mockImplementation(() => ({ sort: sortFn }));
  return sortFn;
}

describe('bookingService.getUserBookings', () => {
  it('queries the user’s bookings sorted by bookingTimestamp descending and returns them with eventSnapshot present', async () => {
    const service = requireBookingService();

    const docs = [
      { _id: 'b1', userId, eventCode, quantity: 2, eventSnapshot: confirmedBooking.eventSnapshot },
      { _id: 'b2', userId, eventCode, quantity: 1, eventSnapshot: confirmedBooking.eventSnapshot },
    ];
    const sortFn = mockBookingFind(docs);

    const result = await service.getUserBookings(userId);

    expect(mockBooking.find).toHaveBeenCalledWith({ userId });
    expect(sortFn).toHaveBeenCalledWith({ bookingTimestamp: -1 });
    expect(result).toEqual(docs);
    for (const booking of result) {
      expect(booking.eventSnapshot).toBeDefined();
      expect(booking.eventSnapshot.name).toBe(eventDoc.name);
    }
  });

  it('returns only the requesting user’s bookings, never another user’s (Requirement 14.5)', async () => {
    const service = requireBookingService();

    const otherUserId = 'user-id-999';
    const ownDocs = [
      { _id: 'own-1', userId, eventSnapshot: confirmedBooking.eventSnapshot },
      { _id: 'own-2', userId, eventSnapshot: confirmedBooking.eventSnapshot },
    ];
    mockBookingFind(ownDocs);

    const result = await service.getUserBookings(userId);

    // The query is scoped strictly to the requesting user
    expect(mockBooking.find).toHaveBeenCalledTimes(1);
    expect(mockBooking.find.mock.calls[0][0]).toEqual({ userId });
    expect(mockBooking.find.mock.calls[0][0]).not.toEqual({ userId: otherUserId });

    // Every returned booking belongs to the requesting user
    expect(result).toHaveLength(2);
    for (const booking of result) {
      expect(booking.userId).toBe(userId);
      expect(booking.userId).not.toBe(otherUserId);
    }
  });

  it('returns an empty array when the user has no bookings', async () => {
    const service = requireBookingService();

    mockBookingFind([]);

    const result = await service.getUserBookings(userId);

    expect(result).toEqual([]);
  });
});
