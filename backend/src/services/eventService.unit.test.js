/**
 * Unit tests for eventService.createEvent
 *
 * TDD Red Phase — these tests are written BEFORE the service exists.
 * They will all fail until `src/services/eventService.js` is implemented (task 4.6).
 *
 * Requirements: 4.1–4.5
 * Testing approach: Mock Event model to keep these as true unit tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidationError, ConflictError, NotFoundError } from '../errors/index.js';

// ---------------------------------------------------------------------------
// Mock setup for Event model
// ---------------------------------------------------------------------------
const mockEvent = {
  create: vi.fn(),
};

// Mock the Event model before importing eventService
vi.mock('../models/Event.js', () => ({
  default: mockEvent,
}));

// Lazy import of eventService — will fail in red phase because the file doesn't exist yet
let eventService;
try {
  eventService = await import('./eventService.js');
} catch {
  eventService = null;
}

// ---------------------------------------------------------------------------
// Helper: fail fast if the service module could not be loaded.
// ---------------------------------------------------------------------------
function requireEventService() {
  if (!eventService || typeof eventService.createEvent !== 'function') {
    throw new Error(
      'createEvent not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService;
}

// ---------------------------------------------------------------------------
// Reset mocks before each test
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Valid base event data used across tests
// ---------------------------------------------------------------------------
const validEventData = {
  eventCode: 'CONCERT-2025',
  name: 'Summer Concert',
  date: new Date('2025-12-01T18:00:00Z'),
  venue: 'Madison Square Garden',
  category: 'Music',
  description: 'A great summer concert',
  price: 50,
  totalCapacity: 100,
};

// ===========================================================================
// 1. Happy path — event created with availableSeats = totalCapacity
// Requirements: 4.1, 4.5
// ===========================================================================
describe('eventService.createEvent — happy path', () => {
  it('returns the created event document on success', async () => {
    const service = requireEventService();

    const createdEvent = {
      _id: 'event-id-001',
      ...validEventData,
      availableSeats: validEventData.totalCapacity,
    };
    mockEvent.create.mockResolvedValue(createdEvent);

    const result = await service.createEvent(validEventData);

    expect(result).toEqual(createdEvent);
  });

  it('sets availableSeats equal to totalCapacity on creation (Requirement 4.5)', async () => {
    const service = requireEventService();

    const createdEvent = {
      _id: 'event-id-002',
      ...validEventData,
      availableSeats: validEventData.totalCapacity,
    };
    mockEvent.create.mockResolvedValue(createdEvent);

    await service.createEvent(validEventData);

    expect(mockEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        availableSeats: validEventData.totalCapacity,
      })
    );
  });

  it('calls Event.create with the provided fields', async () => {
    const service = requireEventService();

    const createdEvent = {
      _id: 'event-id-003',
      ...validEventData,
      availableSeats: 200,
    };
    mockEvent.create.mockResolvedValue(createdEvent);

    await service.createEvent({ ...validEventData, totalCapacity: 200 });

    expect(mockEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: validEventData.eventCode,
        name: validEventData.name,
        date: validEventData.date,
        venue: validEventData.venue,
        category: validEventData.category,
        price: validEventData.price,
        totalCapacity: 200,
        availableSeats: 200,
      })
    );
  });
});

// ===========================================================================
// 2. Duplicate eventCode → 409 ConflictError (Requirement 4.2)
// ===========================================================================
describe('eventService.createEvent — duplicate eventCode', () => {
  it('throws ConflictError (409) when eventCode already exists', async () => {
    const service = requireEventService();

    const duplicateKeyError = new Error('E11000 duplicate key error collection: eventCode');
    duplicateKeyError.code = 11000;
    mockEvent.create.mockRejectedValue(duplicateKeyError);

    await expect(
      service.createEvent(validEventData)
    ).rejects.toThrow(ConflictError);
  });

  it('ConflictError has statusCode 409 for duplicate eventCode', async () => {
    const service = requireEventService();

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;
    mockEvent.create.mockRejectedValue(duplicateKeyError);

    try {
      await service.createEvent(validEventData);
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err.statusCode).toBe(409);
    }
  });

  it('ConflictError has code "CONFLICT" for duplicate eventCode', async () => {
    const service = requireEventService();

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;
    mockEvent.create.mockRejectedValue(duplicateKeyError);

    try {
      await service.createEvent(validEventData);
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err.code).toBe('CONFLICT');
    }
  });
});

// ===========================================================================
// 3. totalCapacity = 0 → 400 ValidationError (Requirement 4.3)
// ===========================================================================
describe('eventService.createEvent — totalCapacity = 0', () => {
  it('throws ValidationError (400) when totalCapacity is 0', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, totalCapacity: 0 })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for totalCapacity = 0', async () => {
    const service = requireEventService();

    try {
      await service.createEvent({ ...validEventData, totalCapacity: 0 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" for totalCapacity = 0', async () => {
    const service = requireEventService();

    try {
      await service.createEvent({ ...validEventData, totalCapacity: 0 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });
});

// ===========================================================================
// 4. totalCapacity = -1 → 400 ValidationError (Requirement 4.3)
// ===========================================================================
describe('eventService.createEvent — negative totalCapacity', () => {
  it('throws ValidationError (400) when totalCapacity is -1', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, totalCapacity: -1 })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when totalCapacity is a large negative number', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, totalCapacity: -999 })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for negative totalCapacity', async () => {
    const service = requireEventService();

    try {
      await service.createEvent({ ...validEventData, totalCapacity: -1 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('does NOT call Event.create when totalCapacity is negative', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, totalCapacity: -1 })
    ).rejects.toThrow();

    expect(mockEvent.create).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 5. price = -1 → 400 ValidationError (Requirement 4.4)
// ===========================================================================
describe('eventService.createEvent — negative price', () => {
  it('throws ValidationError (400) when price is -1', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, price: -1 })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when price is a large negative number', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, price: -100 })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for negative price', async () => {
    const service = requireEventService();

    try {
      await service.createEvent({ ...validEventData, price: -1 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" for negative price', async () => {
    const service = requireEventService();

    try {
      await service.createEvent({ ...validEventData, price: -1 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('accepts price = 0 (free event)', async () => {
    const service = requireEventService();

    const createdEvent = { _id: 'free-event-id', ...validEventData, price: 0, availableSeats: 100 };
    mockEvent.create.mockResolvedValue(createdEvent);

    await expect(
      service.createEvent({ ...validEventData, price: 0 })
    ).resolves.toBeDefined();
  });

  it('does NOT call Event.create when price is negative', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, price: -1 })
    ).rejects.toThrow();

    expect(mockEvent.create).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 6. Missing required fields → 400 ValidationError (Requirement 4.1)
// ===========================================================================
describe('eventService.createEvent — missing required fields', () => {
  it('throws ValidationError (400) when name is missing', async () => {
    const service = requireEventService();

    const { name, ...withoutName } = validEventData;
    await expect(
      service.createEvent(withoutName)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when name is an empty string', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, name: '' })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when date is missing', async () => {
    const service = requireEventService();

    const { date, ...withoutDate } = validEventData;
    await expect(
      service.createEvent(withoutDate)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when date is null', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, date: null })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when venue is missing', async () => {
    const service = requireEventService();

    const { venue, ...withoutVenue } = validEventData;
    await expect(
      service.createEvent(withoutVenue)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when venue is an empty string', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, venue: '' })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when category is missing', async () => {
    const service = requireEventService();

    const { category, ...withoutCategory } = validEventData;
    await expect(
      service.createEvent(withoutCategory)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when category is an empty string', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, category: '' })
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when eventCode is missing', async () => {
    const service = requireEventService();

    const { eventCode, ...withoutCode } = validEventData;
    await expect(
      service.createEvent(withoutCode)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when eventCode is an empty string', async () => {
    const service = requireEventService();

    await expect(
      service.createEvent({ ...validEventData, eventCode: '' })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for missing required field', async () => {
    const service = requireEventService();

    const { name, ...withoutName } = validEventData;
    try {
      await service.createEvent(withoutName);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" for missing required field', async () => {
    const service = requireEventService();

    const { venue, ...withoutVenue } = validEventData;
    try {
      await service.createEvent(withoutVenue);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('does NOT call Event.create when required fields are missing', async () => {
    const service = requireEventService();

    const { name, ...withoutName } = validEventData;
    await expect(service.createEvent(withoutName)).rejects.toThrow();

    expect(mockEvent.create).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// updateEvent tests — Task 4.8
// TDD Red Phase: these tests are written BEFORE updateEvent is implemented.
// They will all fail until `updateEvent` is fully implemented (task 4.9).
//
// Requirements: 5.1–5.6
// ===========================================================================

// ---------------------------------------------------------------------------
// Additional mock setup for updateEvent (mongoose session/transaction)
// ---------------------------------------------------------------------------

// Mock mongoose to provide a controllable session object
const mockSession = {
  startTransaction: vi.fn(),
  commitTransaction: vi.fn(),
  abortTransaction: vi.fn(),
  endSession: vi.fn(),
};

vi.mock('mongoose', () => ({
  default: {
    startSession: vi.fn(),
  },
  startSession: vi.fn(),
}));

// Import mongoose mock reference after vi.mock() declaration
import mongoose from 'mongoose';

// ---------------------------------------------------------------------------
// Helper: fail fast if updateEvent is not yet implemented
// ---------------------------------------------------------------------------
function requireUpdateEvent() {
  if (!eventService || typeof eventService.updateEvent !== 'function') {
    throw new Error(
      'updateEvent not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService.updateEvent;
}

// ---------------------------------------------------------------------------
// Base event fixture for updateEvent tests
// ---------------------------------------------------------------------------
const baseEvent = {
  _id: 'event-id-update-001',
  eventCode: 'CONCERT-2025',
  name: 'Summer Concert',
  date: new Date('2025-12-01T18:00:00Z'),
  venue: 'Madison Square Garden',
  category: 'Music',
  description: 'A great summer concert',
  price: 50,
  totalCapacity: 10,
  availableSeats: 7, // confirmedSold = 10 - 7 = 3
};

// ---------------------------------------------------------------------------
// Reset session and event mocks before each test in this section
// ---------------------------------------------------------------------------
beforeEach(() => {
  mockSession.startTransaction.mockReset();
  mockSession.commitTransaction.mockReset();
  mockSession.abortTransaction.mockReset();
  mockSession.endSession.mockReset();

  // Default: startSession resolves to mockSession
  mongoose.startSession.mockResolvedValue(mockSession);
});

// ===========================================================================
// 1. Happy path — simple field update (Requirements: 5.1, 5.2)
// ===========================================================================
describe('eventService.updateEvent — happy path: simple field update', () => {
  it('returns the updated event document when updating name, date, venue', async () => {
    const updateEvent = requireUpdateEvent();

    // Event fetched inside transaction (for capacity check)
    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });

    const updatedEvent = {
      ...baseEvent,
      name: 'Winter Gala',
      venue: 'Carnegie Hall',
    };
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(updatedEvent);

    const result = await updateEvent('CONCERT-2025', {
      name: 'Winter Gala',
      venue: 'Carnegie Hall',
    });

    expect(result).toEqual(updatedEvent);
  });

  it('calls findOneAndUpdate with the correct eventCode and update data', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue({
      ...baseEvent,
      name: 'New Name',
    });

    await updateEvent('CONCERT-2025', { name: 'New Name' });

    expect(mockEvent.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ eventCode: 'CONCERT-2025' }),
      expect.any(Object),
      expect.any(Object)
    );
  });

  it('commits the transaction on success', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue({ ...baseEvent, name: 'Updated' });

    await updateEvent('CONCERT-2025', { name: 'Updated' });

    expect(mockSession.commitTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });
});

// ===========================================================================
// 2. Happy path — increase totalCapacity, recalculates availableSeats (Requirement 5.3)
//    Event: totalCapacity=10, availableSeats=7, confirmedSold=3
//    Update: totalCapacity=15 → new availableSeats = 15 - 3 = 12
// ===========================================================================
describe('eventService.updateEvent — happy path: totalCapacity increase', () => {
  it('recalculates availableSeats correctly when totalCapacity increases (10→15, sold=3)', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent }); // cap=10, avail=7

    const updatedEvent = {
      ...baseEvent,
      totalCapacity: 15,
      availableSeats: 12, // 15 - 3 confirmedSold
    };
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(updatedEvent);

    const result = await updateEvent('CONCERT-2025', { totalCapacity: 15 });

    expect(result.totalCapacity).toBe(15);
    expect(result.availableSeats).toBe(12);
  });

  it('calls findOneAndUpdate with new availableSeats = newCapacity - confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent }); // cap=10, avail=7, sold=3
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue({
      ...baseEvent,
      totalCapacity: 15,
      availableSeats: 12,
    });

    await updateEvent('CONCERT-2025', { totalCapacity: 15 });

    expect(mockEvent.findOneAndUpdate).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        $set: expect.objectContaining({
          totalCapacity: 15,
          availableSeats: 12,
        }),
      }),
      expect.any(Object)
    );
  });
});

// ===========================================================================
// 3. Happy path — boundary: totalCapacity exactly equals confirmedSold (Requirement 5.3)
//    Event: totalCapacity=10, availableSeats=7, confirmedSold=3
//    Update: totalCapacity=3 → availableSeats = 0 (exactly sold out, boundary accept)
// ===========================================================================
describe('eventService.updateEvent — happy path: totalCapacity boundary (equals confirmedSold)', () => {
  it('accepts totalCapacity equal to confirmedSold and sets availableSeats to 0', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent }); // cap=10, avail=7, sold=3

    const updatedEvent = {
      ...baseEvent,
      totalCapacity: 3,
      availableSeats: 0, // 3 - 3 = 0
    };
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(updatedEvent);

    const result = await updateEvent('CONCERT-2025', { totalCapacity: 3 });

    expect(result.availableSeats).toBe(0);
    expect(result.totalCapacity).toBe(3);
  });
});

// ===========================================================================
// 4. 400 ValidationError — newTotalCapacity < confirmedSold (Requirements: 5.4)
//    Event: totalCapacity=10, availableSeats=3, confirmedSold=7
//    Attempt to set totalCapacity=5 → 5 < 7 → reject
// ===========================================================================
describe('eventService.updateEvent — ValidationError: totalCapacity < confirmedSold', () => {
  it('throws ValidationError (400) when new totalCapacity is less than confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    // cap=10, avail=3, confirmedSold=7
    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('CONCERT-2025', { totalCapacity: 5 })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 when totalCapacity < confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    try {
      await updateEvent('CONCERT-2025', { totalCapacity: 5 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" when totalCapacity < confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    try {
      await updateEvent('CONCERT-2025', { totalCapacity: 5 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('does NOT call findOneAndUpdate when totalCapacity < confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('CONCERT-2025', { totalCapacity: 5 })
    ).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('aborts the transaction when totalCapacity < confirmedSold', async () => {
    const updateEvent = requireUpdateEvent();

    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('CONCERT-2025', { totalCapacity: 5 })
    ).rejects.toThrow(ValidationError);

    expect(mockSession.abortTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });
});

// ===========================================================================
// 5. 400 ValidationError — boundary reject: totalCapacity = confirmedSold - 1 (Requirement 5.4)
//    Event: totalCapacity=10, availableSeats=3, confirmedSold=7
//    Attempt: totalCapacity=6 → 6 < 7 → reject (one below confirmedSold)
// ===========================================================================
describe('eventService.updateEvent — ValidationError: totalCapacity one below confirmedSold (boundary)', () => {
  it('throws ValidationError (400) when totalCapacity is exactly confirmedSold - 1', async () => {
    const updateEvent = requireUpdateEvent();

    // cap=10, avail=3, confirmedSold=7; try capacity=6 (one below 7)
    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('CONCERT-2025', { totalCapacity: 6 })
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError message mentions the minimum allowed capacity', async () => {
    const updateEvent = requireUpdateEvent();

    const eventWithManySold = { ...baseEvent, totalCapacity: 10, availableSeats: 3 };
    mockEvent.findOne = vi.fn().mockResolvedValue(eventWithManySold);
    mockEvent.findOneAndUpdate = vi.fn();

    try {
      await updateEvent('CONCERT-2025', { totalCapacity: 6 });
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      // Message should indicate minimum is 7 (the confirmedSold count)
      expect(err.message).toMatch(/7/);
    }
  });
});

// ===========================================================================
// 6. 409 ConflictError — duplicate eventCode (Requirement 5.5)
//    Attempt to change eventCode to one already in use (MongoDB 11000)
// ===========================================================================
describe('eventService.updateEvent — ConflictError: duplicate eventCode', () => {
  it('throws ConflictError (409) when updating eventCode to an already-used code', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });

    const duplicateKeyError = new Error('E11000 duplicate key error collection: eventCode');
    duplicateKeyError.code = 11000;
    mockEvent.findOneAndUpdate = vi.fn().mockRejectedValue(duplicateKeyError);

    await expect(
      updateEvent('CONCERT-2025', { eventCode: 'EXISTING-CODE' })
    ).rejects.toThrow(ConflictError);
  });

  it('ConflictError has statusCode 409 for duplicate eventCode', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;
    mockEvent.findOneAndUpdate = vi.fn().mockRejectedValue(duplicateKeyError);

    try {
      await updateEvent('CONCERT-2025', { eventCode: 'TAKEN-CODE' });
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err.statusCode).toBe(409);
    }
  });

  it('ConflictError has code "CONFLICT" for duplicate eventCode', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue({ ...baseEvent });

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;
    mockEvent.findOneAndUpdate = vi.fn().mockRejectedValue(duplicateKeyError);

    try {
      await updateEvent('CONCERT-2025', { eventCode: 'TAKEN-CODE' });
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err.code).toBe('CONFLICT');
    }
  });
});

// ===========================================================================
// 7. 404 NotFoundError — event does not exist (Requirement 5.6)
// ===========================================================================
describe('eventService.updateEvent — NotFoundError: event not found', () => {
  it('throws NotFoundError (404) when no event matches the given eventCode', async () => {
    const updateEvent = requireUpdateEvent();

    // findOne returns null — event does not exist
    mockEvent.findOne = vi.fn().mockResolvedValue(null);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('NONEXISTENT-CODE', { name: 'Ghost Event' })
    ).rejects.toThrow(NotFoundError);
  });

  it('NotFoundError has statusCode 404 for missing event', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);
    mockEvent.findOneAndUpdate = vi.fn();

    try {
      await updateEvent('NONEXISTENT-CODE', { name: 'Ghost Event' });
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
    }
  });

  it('NotFoundError has code "NOT_FOUND" for missing event', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);
    mockEvent.findOneAndUpdate = vi.fn();

    try {
      await updateEvent('NONEXISTENT-CODE', { name: 'Ghost Event' });
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err.code).toBe('NOT_FOUND');
    }
  });

  it('does NOT call findOneAndUpdate when event is not found', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('NONEXISTENT-CODE', { name: 'Ghost' })
    ).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('aborts the transaction when event is not found', async () => {
    const updateEvent = requireUpdateEvent();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(
      updateEvent('NONEXISTENT-CODE', { name: 'Ghost' })
    ).rejects.toThrow(NotFoundError);

    expect(mockSession.abortTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });
});

// ===========================================================================
// addSeatsToEvent tests — Task 4.11
// TDD Red Phase — these tests are written BEFORE addSeatsToEvent is implemented.
// They will all fail until `addSeatsToEvent` is fully implemented (task 4.12).
//
// Requirements: 6.1–6.4
// ===========================================================================

// ---------------------------------------------------------------------------
// Helper: fail fast if addSeatsToEvent is not yet implemented
// ---------------------------------------------------------------------------
function requireAddSeatsToEvent() {
  if (!eventService || typeof eventService.addSeatsToEvent !== 'function') {
    throw new Error(
      'addSeatsToEvent not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService.addSeatsToEvent;
}

// ===========================================================================
// 1. Happy path — adds seats to an existing event (Requirements: 6.1, 6.2)
//    addSeatsToEvent('EVT-001', 5) calls findOneAndUpdate with $inc and returns updated event
// ===========================================================================
describe('eventService.addSeatsToEvent — happy path', () => {
  it('calls findOneAndUpdate with $inc: { totalCapacity: 5, availableSeats: 5 } and returns updated event', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    const updatedEvent = {
      _id: 'event-id-add-seats-001',
      eventCode: 'EVT-001',
      name: 'Test Event',
      totalCapacity: 105,
      availableSeats: 55,
    };
    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(updatedEvent);

    const result = await addSeatsToEvent('EVT-001', 5);

    expect(mockEvent.findOneAndUpdate).toHaveBeenCalledWith(
      { eventCode: 'EVT-001' },
      { $inc: { totalCapacity: 5, availableSeats: 5 } },
      expect.objectContaining({ new: true })
    );
    expect(result).toEqual(updatedEvent);
  });
});

// ===========================================================================
// 2. 400 ValidationError — seatsToAdd = 0 (Requirement 6.3)
// ===========================================================================
describe('eventService.addSeatsToEvent — ValidationError: seatsToAdd = 0', () => {
  it('throws ValidationError (400) when seatsToAdd is 0', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    await expect(
      addSeatsToEvent('EVT-001', 0)
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 when seatsToAdd is 0', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    try {
      await addSeatsToEvent('EVT-001', 0);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('does NOT call findOneAndUpdate when seatsToAdd is 0', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(addSeatsToEvent('EVT-001', 0)).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 3. 400 ValidationError — seatsToAdd = -1 (negative) (Requirement 6.3)
// ===========================================================================
describe('eventService.addSeatsToEvent — ValidationError: negative seatsToAdd', () => {
  it('throws ValidationError (400) when seatsToAdd is -1', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    await expect(
      addSeatsToEvent('EVT-001', -1)
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 when seatsToAdd is -1', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    try {
      await addSeatsToEvent('EVT-001', -1);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('does NOT call findOneAndUpdate when seatsToAdd is negative', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(addSeatsToEvent('EVT-001', -1)).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 4. 400 ValidationError — seatsToAdd = 1.5 (non-integer / decimal) (Requirement 6.3)
// ===========================================================================
describe('eventService.addSeatsToEvent — ValidationError: non-integer seatsToAdd', () => {
  it('throws ValidationError (400) when seatsToAdd is 1.5', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    await expect(
      addSeatsToEvent('EVT-001', 1.5)
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 when seatsToAdd is 1.5', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    try {
      await addSeatsToEvent('EVT-001', 1.5);
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('does NOT call findOneAndUpdate when seatsToAdd is a decimal', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();
    mockEvent.findOneAndUpdate = vi.fn();

    await expect(addSeatsToEvent('EVT-001', 1.5)).rejects.toThrow();

    expect(mockEvent.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 5. 404 NotFoundError — findOneAndUpdate returns null (event not found) (Requirement 6.4)
// ===========================================================================
describe('eventService.addSeatsToEvent — NotFoundError: event not found', () => {
  it('throws NotFoundError (404) when findOneAndUpdate returns null', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(null);

    await expect(
      addSeatsToEvent('EVT-001', 5)
    ).rejects.toThrow(NotFoundError);
  });

  it('NotFoundError has statusCode 404 when event is not found', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(null);

    try {
      await addSeatsToEvent('EVT-001', 5);
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
    }
  });

  it('NotFoundError has code "NOT_FOUND" when event is not found', async () => {
    const addSeatsToEvent = requireAddSeatsToEvent();

    mockEvent.findOneAndUpdate = vi.fn().mockResolvedValue(null);

    try {
      await addSeatsToEvent('EVT-001', 5);
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err.code).toBe('NOT_FOUND');
    }
  });
});

// ===========================================================================
// deleteEvent tests — Task 4.13
// TDD Red Phase — these tests are written BEFORE deleteEvent is implemented.
// They will all fail until `deleteEvent` is fully implemented (task 4.14).
//
// Requirements: 7.1–7.4
// ===========================================================================

// ---------------------------------------------------------------------------
// Mock setup for Booking model
// (src/models/Booking.js does not exist yet — vitest can mock non-existent modules)
// vi.hoisted ensures mockBooking is available when the hoisted vi.mock factory runs.
// ---------------------------------------------------------------------------
const mockBooking = vi.hoisted(() => ({
  countDocuments: vi.fn(),
}));

vi.mock('../models/Booking.js', () => ({
  default: mockBooking,
}));

// ---------------------------------------------------------------------------
// Helper: fail fast if deleteEvent is not yet implemented
// ---------------------------------------------------------------------------
function requireDeleteEvent() {
  if (!eventService || typeof eventService.deleteEvent !== 'function') {
    throw new Error(
      'deleteEvent not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService.deleteEvent;
}

// ---------------------------------------------------------------------------
// Import the specific error class used for event-with-bookings (409)
// ---------------------------------------------------------------------------
import { EventHasBookingsError } from '../errors/index.js';

// ===========================================================================
// 1. Happy path — deleteEvent with no confirmed bookings (Requirements: 7.1, 7.4)
//    deleteEvent('EVT-001') when Booking.countDocuments returns 0:
//    - calls Booking.countDocuments({ eventCode, status: 'confirmed' }, { session })
//    - calls Event.deleteOne({ eventCode }, { session })
//    - commits the transaction
//    - returns { deleted: true }
// ===========================================================================
describe('eventService.deleteEvent — happy path: no confirmed bookings', () => {
  it('returns { deleted: true } when there are no confirmed bookings', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    const result = await deleteEvent('EVT-001');

    expect(result).toEqual({ deleted: true });
  });

  it('calls Booking.countDocuments with { eventCode, status: "confirmed" } and the session', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    expect(mockBooking.countDocuments).toHaveBeenCalledWith(
      { eventCode: 'EVT-001', status: 'confirmed' },
      expect.objectContaining({ session: mockSession })
    );
  });

  it('calls Event.deleteOne with { eventCode } and the session', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    expect(mockEvent.deleteOne).toHaveBeenCalledWith(
      { eventCode: 'EVT-001' },
      expect.objectContaining({ session: mockSession })
    );
  });

  it('commits the transaction on successful deletion', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    expect(mockSession.commitTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });

  it('does NOT abort the transaction on successful deletion', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    expect(mockSession.abortTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 2. 409 EventHasBookingsError — confirmed bookings exist (Requirements: 7.2)
//    deleteEvent when Booking.countDocuments returns a non-zero count must:
//    - throw EventHasBookingsError (409)
//    - include the booking count in the error
//    - abort the transaction
// ===========================================================================
describe('eventService.deleteEvent — EventHasBookingsError: confirmed bookings exist', () => {
  it('throws EventHasBookingsError (409) when there is 1 confirmed booking', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(1);
    mockEvent.deleteOne = vi.fn();

    await expect(deleteEvent('EVT-001')).rejects.toThrow(EventHasBookingsError);
  });

  it('throws EventHasBookingsError (409) when there are many confirmed bookings', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(42);
    mockEvent.deleteOne = vi.fn();

    await expect(deleteEvent('EVT-001')).rejects.toThrow(EventHasBookingsError);
  });

  it('EventHasBookingsError has statusCode 409', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(3);
    mockEvent.deleteOne = vi.fn();

    try {
      await deleteEvent('EVT-001');
      throw new Error('Expected EventHasBookingsError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(EventHasBookingsError);
      expect(err.statusCode).toBe(409);
    }
  });

  it('EventHasBookingsError has code "EVENT_HAS_BOOKINGS"', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(3);
    mockEvent.deleteOne = vi.fn();

    try {
      await deleteEvent('EVT-001');
      throw new Error('Expected EventHasBookingsError to be thrown');
    } catch (err) {
      expect(err.code).toBe('EVENT_HAS_BOOKINGS');
    }
  });

  it('EventHasBookingsError includes the booking count in details', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(5);
    mockEvent.deleteOne = vi.fn();

    try {
      await deleteEvent('EVT-001');
      throw new Error('Expected EventHasBookingsError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(EventHasBookingsError);
      expect(err.details).toMatchObject({ bookingCount: 5 });
    }
  });

  it('does NOT call Event.deleteOne when confirmed bookings exist', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(2);
    mockEvent.deleteOne = vi.fn();

    await expect(deleteEvent('EVT-001')).rejects.toThrow(EventHasBookingsError);

    expect(mockEvent.deleteOne).not.toHaveBeenCalled();
  });

  it('aborts the transaction when confirmed bookings exist', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(2);
    mockEvent.deleteOne = vi.fn();

    await expect(deleteEvent('EVT-001')).rejects.toThrow(EventHasBookingsError);

    expect(mockSession.abortTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });
});

// ===========================================================================
// 3. 404 NotFoundError — event does not exist (Requirements: 7.3)
//    deleteEvent when Event.deleteOne returns deletedCount = 0 must:
//    - throw NotFoundError (404)
//    - abort the transaction
// ===========================================================================
describe('eventService.deleteEvent — NotFoundError: event not found', () => {
  it('throws NotFoundError (404) when Event.deleteOne returns deletedCount = 0', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });

    await expect(deleteEvent('NONEXISTENT-CODE')).rejects.toThrow(NotFoundError);
  });

  it('NotFoundError has statusCode 404 when event not found', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });

    try {
      await deleteEvent('NONEXISTENT-CODE');
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
    }
  });

  it('NotFoundError has code "NOT_FOUND" when event not found', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });

    try {
      await deleteEvent('NONEXISTENT-CODE');
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err.code).toBe('NOT_FOUND');
    }
  });

  it('aborts the transaction when event is not found', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });

    await expect(deleteEvent('NONEXISTENT-CODE')).rejects.toThrow(NotFoundError);

    expect(mockSession.abortTransaction).toHaveBeenCalled();
    expect(mockSession.endSession).toHaveBeenCalled();
  });

  it('does NOT commit the transaction when event is not found', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });

    await expect(deleteEvent('NONEXISTENT-CODE')).rejects.toThrow(NotFoundError);

    expect(mockSession.commitTransaction).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// 4. Atomicity — session is passed to BOTH countDocuments and deleteOne (Requirement: 7.4)
//    A concurrent booking insert cannot happen between the count check and
//    the delete because both operations use the same transaction session.
//    This verifies the transaction logic is correct.
// ===========================================================================
describe('eventService.deleteEvent — atomicity: session passed to both DB operations', () => {
  it('passes the same session object to Booking.countDocuments and Event.deleteOne', async () => {
    const deleteEvent = requireDeleteEvent();

    let capturedCountSession = null;
    let capturedDeleteSession = null;

    mockBooking.countDocuments = vi.fn().mockImplementation((_filter, opts) => {
      capturedCountSession = opts?.session;
      return Promise.resolve(0);
    });

    mockEvent.deleteOne = vi.fn().mockImplementation((_filter, opts) => {
      capturedDeleteSession = opts?.session;
      return Promise.resolve({ deletedCount: 1 });
    });

    await deleteEvent('EVT-001');

    // Both operations must use the same session instance
    expect(capturedCountSession).toBeDefined();
    expect(capturedDeleteSession).toBeDefined();
    expect(capturedCountSession).toBe(capturedDeleteSession);
  });

  it('passes the transaction session (not undefined/null) to Booking.countDocuments', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    // countDocuments must have been called with a second options argument containing a session
    expect(mockBooking.countDocuments).toHaveBeenCalled();
    const countCall = mockBooking.countDocuments.mock.calls[0];
    expect(countCall[1]).toBeDefined();
    expect(countCall[1]).toMatchObject({ session: expect.anything() });
  });

  it('passes the transaction session (not undefined/null) to Event.deleteOne', async () => {
    const deleteEvent = requireDeleteEvent();

    mockBooking.countDocuments = vi.fn().mockResolvedValue(0);
    mockEvent.deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });

    await deleteEvent('EVT-001');

    // deleteOne must have been called with a second options argument containing a session
    expect(mockEvent.deleteOne).toHaveBeenCalled();
    const deleteCall = mockEvent.deleteOne.mock.calls[0];
    expect(deleteCall[1]).toBeDefined();
    expect(deleteCall[1]).toMatchObject({ session: expect.anything() });
  });
});

// ===========================================================================
// getUpcomingEvents tests — Task 4.17
// TDD Red Phase — these tests are written BEFORE getUpcomingEvents is implemented.
// They will all fail until `getUpcomingEvents` is fully implemented (task 4.18).
//
// Requirements: 9.1–9.8
// ===========================================================================

// ---------------------------------------------------------------------------
// Helper: fail fast if getUpcomingEvents is not yet implemented
// ---------------------------------------------------------------------------
function requireGetUpcomingEvents() {
  if (!eventService || typeof eventService.getUpcomingEvents !== 'function') {
    throw new Error(
      'getUpcomingEvents not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService.getUpcomingEvents;
}

// ---------------------------------------------------------------------------
// Chainable mock helper for Event.find
// Mongoose's find() returns a Query object that supports chaining (.sort().lean() etc).
// We simulate this by returning an object whose methods all return the same object,
// and whose eventual resolution is controlled by `mockFindResult`.
// ---------------------------------------------------------------------------
function makeChainableFindMock(resolvedValue) {
  const chain = {
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    then: (resolve, reject) => Promise.resolve(resolvedValue).then(resolve, reject),
    catch: (reject) => Promise.resolve(resolvedValue).catch(reject),
  };
  // Make it thenable so `await Event.find(...)` works directly
  chain[Symbol.iterator] = undefined;
  return chain;
}

// ===========================================================================
// 1. Returns only future events — query contains { date: { $gt: now } }
//    Requirement 9.1
// ===========================================================================
describe('eventService.getUpcomingEvents — returns only future events', () => {
  it('passes { date: { $gt: <now> } } in the query to Event.find', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    const futureEvents = [{ _id: 'evt-1', name: 'Future Concert' }];
    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock(futureEvents));

    const before = new Date();
    await getUpcomingEvents();
    const after = new Date();

    expect(mockEvent.find).toHaveBeenCalled();
    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('date');
    expect(query.date).toHaveProperty('$gt');
    // The $gt value must be a Date between before and after (i.e., the current time)
    expect(query.date.$gt).toBeInstanceOf(Date);
    expect(query.date.$gt.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
    expect(query.date.$gt.getTime()).toBeLessThanOrEqual(after.getTime() + 1000);
  });

  it('returns the array of events from Event.find', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    const futureEvents = [
      { _id: 'evt-1', name: 'Concert A' },
      { _id: 'evt-2', name: 'Concert B' },
    ];
    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock(futureEvents));

    const result = await getUpcomingEvents();

    expect(result).toEqual(futureEvents);
  });
});

// ===========================================================================
// 2. Filter by search text — query includes $regex on name or description
//    Requirement 9.2
// ===========================================================================
describe('eventService.getUpcomingEvents — filter by search text', () => {
  it('adds $or with $regex on name and description when search filter is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ search: 'jazz' });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('$or');
    expect(Array.isArray(query.$or)).toBe(true);
    // At least one clause targets `name` with $regex
    const nameClause = query.$or.find((c) => c.name && c.name.$regex !== undefined);
    expect(nameClause).toBeDefined();
    // At least one clause targets `description` with $regex
    const descClause = query.$or.find((c) => c.description && c.description.$regex !== undefined);
    expect(descClause).toBeDefined();
  });

  it('$regex value matches the provided search string', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ search: 'jazz' });

    const query = mockEvent.find.mock.calls[0][0];
    const nameClause = query.$or.find((c) => c.name && c.name.$regex !== undefined);
    expect(String(nameClause.name.$regex)).toContain('jazz');
  });
});

// ===========================================================================
// 3. Filter by venue — exact match on venue field
//    Requirement 9.3
// ===========================================================================
describe('eventService.getUpcomingEvents — filter by venue', () => {
  it('adds venue: <value> to the query when venue filter is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ venue: 'Madison Square Garden' });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('venue', 'Madison Square Garden');
  });
});

// ===========================================================================
// 4. Filter by category — exact match on category field
//    Requirement 9.4
// ===========================================================================
describe('eventService.getUpcomingEvents — filter by category', () => {
  it('adds category: <value> to the query when category filter is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ category: 'Music' });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('category', 'Music');
  });
});

// ===========================================================================
// 5. Filter by date range — startDate/endDate → $gte/$lte on date
//    Requirement 9.5
// ===========================================================================
describe('eventService.getUpcomingEvents — filter by date range', () => {
  it('adds date.$gte when startDate is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    const startDate = new Date('2025-06-01T00:00:00Z');
    await getUpcomingEvents({ startDate });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.date).toHaveProperty('$gte', startDate);
  });

  it('adds date.$lte when endDate is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    const endDate = new Date('2025-12-31T23:59:59Z');
    await getUpcomingEvents({ endDate });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.date).toHaveProperty('$lte', endDate);
  });

  it('adds both $gte and $lte when both startDate and endDate are provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    const startDate = new Date('2025-06-01T00:00:00Z');
    const endDate = new Date('2025-12-31T23:59:59Z');
    await getUpcomingEvents({ startDate, endDate });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.date).toHaveProperty('$gte', startDate);
    expect(query.date).toHaveProperty('$lte', endDate);
  });
});

// ===========================================================================
// 6. Filter by price range — minPrice/maxPrice → $gte/$lte on price
//    Requirement 9.6
// ===========================================================================
describe('eventService.getUpcomingEvents — filter by price range', () => {
  it('adds price.$gte when minPrice is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ minPrice: 10 });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.price).toHaveProperty('$gte', 10);
  });

  it('adds price.$lte when maxPrice is provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ maxPrice: 100 });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.price).toHaveProperty('$lte', 100);
  });

  it('adds both $gte and $lte when both minPrice and maxPrice are provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ minPrice: 10, maxPrice: 100 });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query.price).toHaveProperty('$gte', 10);
    expect(query.price).toHaveProperty('$lte', 100);
  });
});

// ===========================================================================
// 7. Multiple filters ANDed — venue + category both appear in the query
//    Requirement 9.7
// ===========================================================================
describe('eventService.getUpcomingEvents — multiple filters are ANDed', () => {
  it('includes both venue and category in the query when both filters are provided', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ venue: 'The O2', category: 'Sports' });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('venue', 'The O2');
    expect(query).toHaveProperty('category', 'Sports');
  });

  it('includes venue, category, and date.$gt (future-only) all together', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    await getUpcomingEvents({ venue: 'Royal Albert Hall', category: 'Classical' });

    const query = mockEvent.find.mock.calls[0][0];
    expect(query).toHaveProperty('venue', 'Royal Albert Hall');
    expect(query).toHaveProperty('category', 'Classical');
    expect(query.date).toHaveProperty('$gt');
  });
});

// ===========================================================================
// 8. Returns empty array when no events match (mock returns [])
//    Requirement 9.8
// ===========================================================================
describe('eventService.getUpcomingEvents — returns empty array when no events match', () => {
  it('returns an empty array when Event.find resolves with []', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    const result = await getUpcomingEvents();

    expect(result).toEqual([]);
  });

  it('returns an empty array even when filters are applied and no events match', async () => {
    const getUpcomingEvents = requireGetUpcomingEvents();

    mockEvent.find = vi.fn().mockReturnValue(makeChainableFindMock([]));

    const result = await getUpcomingEvents({ category: 'Nonexistent' });

    expect(result).toEqual([]);
  });
});

// ===========================================================================
// getEventByCode tests — Task 4.17
// TDD Red Phase — these tests are written BEFORE getEventByCode is implemented.
// They will all fail until `getEventByCode` is fully implemented (task 4.18).
//
// Requirements: 8.1–8.3
// ===========================================================================

// ---------------------------------------------------------------------------
// Helper: fail fast if getEventByCode is not yet implemented
// ---------------------------------------------------------------------------
function requireGetEventByCode() {
  if (!eventService || typeof eventService.getEventByCode !== 'function') {
    throw new Error(
      'getEventByCode not found — implement src/services/eventService.js to make these tests pass.'
    );
  }
  return eventService.getEventByCode;
}

// ===========================================================================
// 1. Happy path — returns the event when found (Requirements: 8.1, 8.2)
// ===========================================================================
describe('eventService.getEventByCode — happy path: event found', () => {
  it('returns the event document when Event.findOne resolves with a matching event', async () => {
    const getEventByCode = requireGetEventByCode();

    const mockEventDoc = {
      _id: 'evt-id-001',
      eventCode: 'CONCERT-2025',
      name: 'Summer Concert',
      date: new Date('2025-12-01T18:00:00Z'),
      venue: 'Madison Square Garden',
      category: 'Music',
      price: 50,
      totalCapacity: 100,
      availableSeats: 80,
    };
    mockEvent.findOne = vi.fn().mockResolvedValue(mockEventDoc);

    const result = await getEventByCode('CONCERT-2025');

    expect(result).toEqual(mockEventDoc);
  });

  it('calls Event.findOne with the correct eventCode', async () => {
    const getEventByCode = requireGetEventByCode();

    const mockEventDoc = { _id: 'evt-id-002', eventCode: 'EVT-XYZ' };
    mockEvent.findOne = vi.fn().mockResolvedValue(mockEventDoc);

    await getEventByCode('EVT-XYZ');

    expect(mockEvent.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ eventCode: 'EVT-XYZ' })
    );
  });
});

// ===========================================================================
// 2. 404 NotFoundError — Event.findOne returns null (Requirements: 8.3)
// ===========================================================================
describe('eventService.getEventByCode — NotFoundError: event not found', () => {
  it('throws NotFoundError (404) when Event.findOne returns null', async () => {
    const getEventByCode = requireGetEventByCode();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);

    await expect(
      getEventByCode('NONEXISTENT-CODE')
    ).rejects.toThrow(NotFoundError);
  });

  it('NotFoundError has statusCode 404 when event is not found', async () => {
    const getEventByCode = requireGetEventByCode();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);

    try {
      await getEventByCode('NONEXISTENT-CODE');
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(NotFoundError);
      expect(err.statusCode).toBe(404);
    }
  });

  it('NotFoundError has code "NOT_FOUND" when event is not found', async () => {
    const getEventByCode = requireGetEventByCode();

    mockEvent.findOne = vi.fn().mockResolvedValue(null);

    try {
      await getEventByCode('NONEXISTENT-CODE');
      throw new Error('Expected NotFoundError to be thrown');
    } catch (err) {
      expect(err.code).toBe('NOT_FOUND');
    }
  });
});
