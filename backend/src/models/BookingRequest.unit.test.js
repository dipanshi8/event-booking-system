/**
 * Unit tests for the BookingRequest Mongoose model (duplicate guard).
 *
 * TDD Red Phase — written BEFORE the model exists (task 6.1).
 *
 * Requirements: 12.2, 12.3
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../../tests/helpers/db.js';

// Lazy import so the missing model surfaces as individual test failures.
let BookingRequest;

beforeAll(async () => {
  await setupTestDB();
  try {
    const mod = await import('./BookingRequest.js');
    BookingRequest = mod.default;
  } catch {
    BookingRequest = null;
  }
  if (BookingRequest) {
    await BookingRequest.syncIndexes();
  }
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

// ---------------------------------------------------------------------------
// Helper: build a minimal valid booking-request payload.
// ---------------------------------------------------------------------------
function validRequestData(overrides = {}) {
  return {
    userId: new mongoose.Types.ObjectId().toString(),
    eventCode: 'EVT-001',
    quantity: 2,
    expiresAt: new Date(Date.now() + 5000),
    ...overrides,
  };
}

function requireBookingRequest() {
  if (!BookingRequest) {
    throw new Error(
      'BookingRequest model not found — implement src/models/BookingRequest.js to make these tests pass.'
    );
  }
  return BookingRequest;
}

// ---------------------------------------------------------------------------
// 1. Required fields (Requirements 12.2, 12.3)
// ---------------------------------------------------------------------------
describe('BookingRequest model — required fields', () => {
  it('saves successfully when all required fields are present', async () => {
    const Model = requireBookingRequest();
    const doc = await new Model(validRequestData()).save();
    expect(doc._id).toBeDefined();
  });

  it('throws a ValidationError when userId is missing', async () => {
    const Model = requireBookingRequest();
    const doc = new Model(validRequestData({ userId: undefined }));
    await expect(doc.save()).rejects.toThrow();
  });

  it('throws a ValidationError when eventCode is missing', async () => {
    const Model = requireBookingRequest();
    const doc = new Model(validRequestData({ eventCode: undefined }));
    await expect(doc.save()).rejects.toThrow();
  });

  it('throws a ValidationError when quantity is missing', async () => {
    const Model = requireBookingRequest();
    const doc = new Model(validRequestData({ quantity: undefined }));
    await expect(doc.save()).rejects.toThrow();
  });

  it('throws a ValidationError when expiresAt is missing', async () => {
    const Model = requireBookingRequest();
    const doc = new Model(validRequestData({ expiresAt: undefined }));
    await expect(doc.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. Compound unique index { userId, eventCode, quantity } (Requirement 12.2)
// ---------------------------------------------------------------------------
describe('BookingRequest model — compound unique index', () => {
  it('throws a MongoDB duplicate key error (code 11000) on duplicate (userId, eventCode, quantity)', async () => {
    const Model = requireBookingRequest();

    const base = validRequestData();
    await new Model(base).save();

    // Same userId + eventCode + quantity — must violate the unique index.
    const duplicate = new Model({ ...base });

    let caughtError;
    try {
      await duplicate.save();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    const isDuplicateKey =
      caughtError.code === 11000 ||
      (caughtError.keyPattern &&
        (caughtError.keyPattern.userId === 1 ||
          caughtError.keyPattern.eventCode === 1 ||
          caughtError.keyPattern.quantity === 1));
    expect(isDuplicateKey).toBe(true);
  });

  it('allows the same userId and eventCode with a different quantity', async () => {
    const Model = requireBookingRequest();
    const base = validRequestData();
    await new Model(base).save();
    const second = await new Model(
      validRequestData({ userId: base.userId, eventCode: base.eventCode, quantity: 3 })
    ).save();
    expect(second._id).toBeDefined();
  });

  it('allows the same eventCode and quantity for a different userId', async () => {
    const Model = requireBookingRequest();
    const base = validRequestData();
    await new Model(base).save();
    const second = await new Model(
      validRequestData({
        userId: new mongoose.Types.ObjectId().toString(),
        eventCode: base.eventCode,
        quantity: base.quantity,
      })
    ).save();
    expect(second._id).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 3. TTL index on expiresAt with expireAfterSeconds: 0 (Requirement 12.3)
// ---------------------------------------------------------------------------
describe('BookingRequest model — TTL index', () => {
  it('defines a TTL index on { expiresAt: 1 } with expireAfterSeconds: 0 in the schema', () => {
    const Model = requireBookingRequest();
    const declared = Model.schema.indexes();
    const ttlIndex = declared.find(
      ([key, options]) => key && key.expiresAt === 1 && options && options.expireAfterSeconds === 0
    );
    expect(ttlIndex).toBeDefined();
  });

  it('creates the TTL index on the collection after syncIndexes', async () => {
    const Model = requireBookingRequest();
    await Model.syncIndexes();
    const indexes = await Model.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) =>
        idx.key &&
        idx.key.expiresAt === 1 &&
        idx.expireAfterSeconds === 0
    );
    expect(ttlIndex).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 4. createdAt timestamp
// ---------------------------------------------------------------------------
describe('BookingRequest model — createdAt', () => {
  it('sets createdAt when a request is saved', async () => {
    const Model = requireBookingRequest();
    const doc = await new Model(validRequestData()).save();
    expect(doc.createdAt).toBeInstanceOf(Date);
  });
});
