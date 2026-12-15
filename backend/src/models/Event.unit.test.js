/**
 * Unit tests for the Event Mongoose model.
 *
 * TDD Red Phase — these tests are written BEFORE the model exists.
 * They will all fail until `src/models/Event.js` is implemented (task 4.2).
 *
 * Requirements: 4.1–4.5
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../../tests/helpers/db.js';

// The model does not exist yet — importing it will throw during the red phase.
// We use a lazy import inside beforeAll so that the import error is reported
// as test failures rather than crashing the entire suite.
let Event;

beforeAll(async () => {
  await setupTestDB();
  try {
    const mod = await import('./Event.js');
    Event = mod.default;
  } catch {
    // Model not yet implemented — tests that rely on `Event` will fail individually.
    Event = null;
  }
  if (Event) {
    await Event.syncIndexes();
  }
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

// ---------------------------------------------------------------------------
// Helper: build a minimal valid event payload.
// ---------------------------------------------------------------------------
function validEventData(overrides = {}) {
  return {
    eventCode: 'EVT-001',
    name: 'Summer Concert',
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 1 week from now
    venue: 'Central Park',
    category: 'Music',
    price: 25.00,
    totalCapacity: 100,
    availableSeats: 100,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Guard: fail fast if the model module could not be loaded.
// ---------------------------------------------------------------------------
function requireEvent() {
  if (!Event) {
    throw new Error(
      'Event model not found — implement src/models/Event.js to make these tests pass.'
    );
  }
  return Event;
}

// ---------------------------------------------------------------------------
// 1. Required fields
// ---------------------------------------------------------------------------
describe('Event model — required fields', () => {
  it('saves successfully when all required fields are present', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData());
    const saved = await event.save();
    expect(saved._id).toBeDefined();
  });

  it('throws a ValidationError when name is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ name: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when date is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ date: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when venue is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ venue: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when category is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ category: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when price is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ price: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when totalCapacity is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ totalCapacity: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when availableSeats is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ availableSeats: undefined }));
    await expect(event.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. eventCode — required, unique, uppercase, trimmed
// ---------------------------------------------------------------------------
describe('Event model — eventCode field', () => {
  it('throws a ValidationError when eventCode is missing', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ eventCode: undefined }));
    await expect(event.save()).rejects.toThrow();
  });

  it('stores eventCode in uppercase', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ eventCode: 'evt-001' })
    ).save();
    expect(event.eventCode).toBe('EVT-001');
  });

  it('trims leading and trailing whitespace from eventCode', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ eventCode: '  EVT-001  ' })
    ).save();
    expect(event.eventCode).toBe('EVT-001');
  });

  it('uppercases and trims eventCode together', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ eventCode: '  evt-summer-2025  ' })
    ).save();
    expect(event.eventCode).toBe('EVT-SUMMER-2025');
  });
});

// ---------------------------------------------------------------------------
// 3. Duplicate eventCode — unique index (Requirement 4.2)
// ---------------------------------------------------------------------------
describe('Event model — duplicate eventCode rejection', () => {
  it('throws a MongoDB duplicate key error (code 11000) on duplicate eventCode insert', async () => {
    const EventModel = requireEvent();

    // Insert first event
    await new EventModel(validEventData({ eventCode: 'EVT-DUP' })).save();

    // Attempt to insert second event with the same eventCode
    const duplicate = new EventModel(
      validEventData({ eventCode: 'EVT-DUP', name: 'Another Event' })
    );

    let caughtError;
    try {
      await duplicate.save();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    // The MongoDB duplicate key error code is 11000
    const isDuplicateKey =
      caughtError.code === 11000 ||
      (caughtError.keyPattern && caughtError.keyPattern.eventCode === 1);
    expect(isDuplicateKey).toBe(true);
  });

  it('allows two events with different eventCodes', async () => {
    const EventModel = requireEvent();
    await new EventModel(validEventData({ eventCode: 'EVT-001' })).save();
    const second = await new EventModel(
      validEventData({ eventCode: 'EVT-002' })
    ).save();
    expect(second._id).toBeDefined();
  });

  it('unique index treats eventCode case-insensitively after uppercasing', async () => {
    const EventModel = requireEvent();
    // Both codes uppercase to the same value, so the second should conflict.
    await new EventModel(validEventData({ eventCode: 'EVT-CASE' })).save();

    const duplicate = new EventModel(
      validEventData({ eventCode: 'evt-case', name: 'Another Event' })
    );

    let caughtError;
    try {
      await duplicate.save();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    const isDuplicateKey =
      caughtError.code === 11000 ||
      (caughtError.keyPattern && caughtError.keyPattern.eventCode === 1);
    expect(isDuplicateKey).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4. price — must be >= 0 (Requirement 4.4)
// ---------------------------------------------------------------------------
describe('Event model — price validation', () => {
  it('saves successfully with price = 0 (free event)', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(validEventData({ price: 0 })).save();
    expect(event.price).toBe(0);
  });

  it('saves successfully with a positive price', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(validEventData({ price: 99.99 })).save();
    expect(event.price).toBe(99.99);
  });

  it('throws a ValidationError when price is negative', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ price: -1 }));
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when price is -0.01', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(validEventData({ price: -0.01 }));
    await expect(event.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 5. totalCapacity — must be a positive integer (Requirement 4.3)
// ---------------------------------------------------------------------------
describe('Event model — totalCapacity validation', () => {
  it('saves successfully with totalCapacity = 1', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ totalCapacity: 1, availableSeats: 1 })
    ).save();
    expect(event.totalCapacity).toBe(1);
  });

  it('throws a ValidationError when totalCapacity is 0', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(
      validEventData({ totalCapacity: 0, availableSeats: 0 })
    );
    await expect(event.save()).rejects.toThrow();
  });

  it('throws a ValidationError when totalCapacity is negative', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(
      validEventData({ totalCapacity: -1, availableSeats: 0 })
    );
    await expect(event.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 6. availableSeats — must be >= 0 (Requirement 4.5)
// ---------------------------------------------------------------------------
describe('Event model — availableSeats validation', () => {
  it('saves successfully with availableSeats = 0 (sold out)', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ availableSeats: 0 })
    ).save();
    expect(event.availableSeats).toBe(0);
  });

  it('throws a ValidationError when availableSeats is negative', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(
      validEventData({ availableSeats: -1 })
    );
    await expect(event.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 7. availableSeats cannot exceed totalCapacity (Requirement 4.5)
// ---------------------------------------------------------------------------
describe('Event model — availableSeats <= totalCapacity invariant', () => {
  it('saves successfully when availableSeats equals totalCapacity', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ totalCapacity: 50, availableSeats: 50 })
    ).save();
    expect(event.availableSeats).toBe(50);
  });

  it('saves successfully when availableSeats is less than totalCapacity', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(
      validEventData({ totalCapacity: 50, availableSeats: 30 })
    ).save();
    expect(event.availableSeats).toBe(30);
  });

  it('throws a ValidationError when availableSeats exceeds totalCapacity', async () => {
    const EventModel = requireEvent();
    const event = new EventModel(
      validEventData({ totalCapacity: 50, availableSeats: 51 })
    );
    await expect(event.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 8. Timestamps (Requirement 4.1 — schema completeness)
// ---------------------------------------------------------------------------
describe('Event model — timestamps', () => {
  it('sets createdAt when an event is saved', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(validEventData()).save();
    expect(event.createdAt).toBeInstanceOf(Date);
  });

  it('sets updatedAt when an event is saved', async () => {
    const EventModel = requireEvent();
    const event = await new EventModel(validEventData()).save();
    expect(event.updatedAt).toBeInstanceOf(Date);
  });
});
