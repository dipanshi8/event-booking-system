/**
 * Unit tests for the Booking Mongoose model.
 *
 * TDD Red Phase — written BEFORE the full model is implemented (task 6.1).
 * The placeholder src/models/Booking.js lacks the required eventSnapshot
 * sub-schema, so these tests fail until the model is completed.
 *
 * Requirements: 10.4, 10.5, 14.2, 14.3
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../../tests/helpers/db.js';

// Lazy import so a missing/incomplete model surfaces as individual test failures.
let Booking;

beforeAll(async () => {
  await setupTestDB();
  try {
    const mod = await import('./Booking.js');
    Booking = mod.default;
  } catch {
    Booking = null;
  }
  if (Booking) {
    await Booking.syncIndexes();
  }
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

// ---------------------------------------------------------------------------
// Helper: build a minimal valid booking payload.
// ---------------------------------------------------------------------------
function validBookingData(overrides = {}) {
  return {
    userId: new mongoose.Types.ObjectId().toString(),
    eventCode: 'EVT-001',
    quantity: 2,
    totalPrice: 50,
    bookingTimestamp: new Date(),
    status: 'confirmed',
    eventSnapshot: {
      name: 'Summer Concert',
      date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      venue: 'Central Park',
      category: 'Music',
      price: 25,
    },
    ...overrides,
  };
}

function requireBooking() {
  if (!Booking) {
    throw new Error(
      'Booking model not found — implement src/models/Booking.js to make these tests pass.'
    );
  }
  return Booking;
}

// ---------------------------------------------------------------------------
// 1. Required fields (Requirement 10.4)
// ---------------------------------------------------------------------------
describe('Booking model — required fields', () => {
  it('saves successfully when all required fields are present', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(validBookingData()).save();
    expect(booking._id).toBeDefined();
  });

  it('throws a ValidationError when userId is missing', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ userId: undefined }));
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when eventCode is missing', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ eventCode: undefined }));
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when quantity is missing', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ quantity: undefined }));
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when totalPrice is missing', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ totalPrice: undefined }));
    await expect(booking.save()).rejects.toThrow();
  });

  it('stores an explicitly supplied status', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(
      validBookingData({ status: 'cancelled' })
    ).save();
    expect(booking.status).toBe('cancelled');
  });

  it('throws a ValidationError when eventSnapshot is missing', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ eventSnapshot: undefined }));
    await expect(booking.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. bookingTimestamp — present on save (Requirement 10.4)
// ---------------------------------------------------------------------------
describe('Booking model — bookingTimestamp', () => {
  it('stores the supplied bookingTimestamp as a Date', async () => {
    const BookingModel = requireBooking();
    const ts = new Date('2025-06-01T12:00:00Z');
    const booking = await new BookingModel(validBookingData({ bookingTimestamp: ts })).save();
    expect(booking.bookingTimestamp).toBeInstanceOf(Date);
    expect(booking.bookingTimestamp.getTime()).toBe(ts.getTime());
  });

  it('defaults bookingTimestamp to the current time when not supplied', async () => {
    const BookingModel = requireBooking();
    const before = Date.now();
    const booking = await new BookingModel(
      validBookingData({ bookingTimestamp: undefined })
    ).save();
    expect(booking.bookingTimestamp).toBeInstanceOf(Date);
    expect(booking.bookingTimestamp.getTime()).toBeGreaterThanOrEqual(before);
  });
});

// ---------------------------------------------------------------------------
// 3. status — enum with default 'confirmed' (Requirement 10.4)
// ---------------------------------------------------------------------------
describe('Booking model — status enum and default', () => {
  it('defaults status to "confirmed" when not supplied', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(
      validBookingData({ status: undefined })
    ).save();
    expect(booking.status).toBe('confirmed');
  });

  it('accepts status "cancelled"', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(
      validBookingData({ status: 'cancelled' })
    ).save();
    expect(booking.status).toBe('cancelled');
  });

  it('rejects an invalid status value', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(
      validBookingData({ status: 'pending' })
    );
    await expect(booking.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 4. eventSnapshot — required sub-schema fields (Requirements 10.5, 14.2, 14.3)
// ---------------------------------------------------------------------------
describe('Booking model — eventSnapshot sub-schema', () => {
  it('stores all snapshot fields on save', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(validBookingData()).save();
    expect(booking.eventSnapshot.name).toBe('Summer Concert');
    expect(booking.eventSnapshot.venue).toBe('Central Park');
    expect(booking.eventSnapshot.category).toBe('Music');
    expect(booking.eventSnapshot.price).toBe(25);
    expect(booking.eventSnapshot.date).toBeInstanceOf(Date);
  });

  it('throws a ValidationError when snapshot name is missing', async () => {
    const BookingModel = requireBooking();
    const data = validBookingData();
    delete data.eventSnapshot.name;
    const booking = new BookingModel(data);
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when snapshot date is missing', async () => {
    const BookingModel = requireBooking();
    const data = validBookingData();
    delete data.eventSnapshot.date;
    const booking = new BookingModel(data);
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when snapshot venue is missing', async () => {
    const BookingModel = requireBooking();
    const data = validBookingData();
    delete data.eventSnapshot.venue;
    const booking = new BookingModel(data);
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when snapshot category is missing', async () => {
    const BookingModel = requireBooking();
    const data = validBookingData();
    delete data.eventSnapshot.category;
    const booking = new BookingModel(data);
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when snapshot price is missing', async () => {
    const BookingModel = requireBooking();
    const data = validBookingData();
    delete data.eventSnapshot.price;
    const booking = new BookingModel(data);
    await expect(booking.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 5. quantity — positive integer (Requirement 10.4)
// ---------------------------------------------------------------------------
describe('Booking model — quantity validation', () => {
  it('saves successfully with a positive quantity', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(
      validBookingData({ quantity: 5 })
    ).save();
    expect(booking.quantity).toBe(5);
  });

  it('throws a ValidationError when quantity is 0', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ quantity: 0 }));
    await expect(booking.save()).rejects.toThrow();
  });

  it('throws a ValidationError when quantity is negative', async () => {
    const BookingModel = requireBooking();
    const booking = new BookingModel(validBookingData({ quantity: -2 }));
    await expect(booking.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 6. Timestamps (Requirement 14.2 — record completeness)
// ---------------------------------------------------------------------------
describe('Booking model — timestamps', () => {
  it('sets createdAt when a booking is saved', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(validBookingData()).save();
    expect(booking.createdAt).toBeInstanceOf(Date);
  });

  it('sets updatedAt when a booking is saved', async () => {
    const BookingModel = requireBooking();
    const booking = await new BookingModel(validBookingData()).save();
    expect(booking.updatedAt).toBeInstanceOf(Date);
  });
});

// ---------------------------------------------------------------------------
// 7. Indexes — userId, eventCode, compound history index (Requirement 14.1)
// ---------------------------------------------------------------------------
describe('Booking model — indexes', () => {
  it('defines the compound history index { userId: 1, bookingTimestamp: -1 }', async () => {
    const BookingModel = requireBooking();
    const indexes = await BookingModel.collection.indexes();
    const historyIndex = indexes.find(
      (idx) =>
        idx.key &&
        idx.key.userId === 1 &&
        idx.key.bookingTimestamp === -1
    );
    expect(historyIndex).toBeDefined();
  });
});
