/**
 * Event service
 *
 * Handles event creation and management.
 * Requirements: 4.1–4.5, 5.1–5.5, 6.1–6.3, 7.1–7.3, 8.1–8.3
 */

import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Booking from '../models/Booking.js';
import { ValidationError, ConflictError, NotFoundError, EventHasBookingsError } from '../errors/index.js';

/**
 * Create a new event.
 *
 * @param {object} eventData
 * @param {string} eventData.eventCode   - Unique event identifier
 * @param {string} eventData.name        - Event name
 * @param {Date}   eventData.date        - Event date/time
 * @param {string} eventData.venue       - Venue name
 * @param {string} eventData.category    - Event category
 * @param {string} [eventData.description]
 * @param {number} eventData.price       - Ticket price (>= 0)
 * @param {number} eventData.totalCapacity - Total seat count (> 0, integer)
 * @returns {Promise<object>} The created event document
 * @throws {ValidationError} 400 — missing required fields, negative price, or invalid capacity
 * @throws {ConflictError}   409 — duplicate eventCode
 */
export async function createEvent(eventData) {
  const { name, date, venue, category, eventCode, price, totalCapacity } = eventData;

  // --- Required field presence ---
  if (!eventCode) {
    throw new ValidationError('Event code is required');
  }
  if (!name) {
    throw new ValidationError('Name is required');
  }
  if (date === undefined || date === null) {
    throw new ValidationError('Date is required');
  }
  if (!venue) {
    throw new ValidationError('Venue is required');
  }
  if (!category) {
    throw new ValidationError('Category is required');
  }

  // --- Price must be >= 0 ---
  if (price < 0) {
    throw new ValidationError('Price must be at least 0');
  }

  // --- totalCapacity must be a positive integer (> 0) ---
  if (!totalCapacity || totalCapacity <= 0) {
    throw new ValidationError('Total capacity must be at least 1');
  }

  // --- Persist event with availableSeats = totalCapacity ---
  try {
    const event = await Event.create({
      ...eventData,
      availableSeats: totalCapacity,
    });

    return event;
  } catch (err) {
    if (err.code === 11000) {
      throw new ConflictError('Event code already exists');
    }
    throw err;
  }
}

/**
 * Update an existing event.
 *
 * @param {string} eventCode  - Unique event identifier to look up
 * @param {object} updates    - Partial update: { name, date, venue, category, description, price, eventCode, totalCapacity }
 * @returns {Promise<object>} The updated event document
 * @throws {NotFoundError}    404 — event not found
 * @throws {ValidationError}  400 — new totalCapacity is below the number of confirmed sold seats
 * @throws {ConflictError}    409 — duplicate eventCode
 */
export async function updateEvent(eventCode, updates) {
  const session = await mongoose.startSession();
  session.startTransaction();

  const currentEvent = await Event.findOne({ eventCode }, null, { session });

  if (!currentEvent) {
    await session.abortTransaction();
    session.endSession();
    throw new NotFoundError('Event not found');
  }

  if ('totalCapacity' in updates) {
    const newTotalCapacity = updates.totalCapacity;
    const confirmedSold = currentEvent.totalCapacity - currentEvent.availableSeats;

    if (newTotalCapacity < confirmedSold) {
      await session.abortTransaction();
      session.endSession();
      throw new ValidationError(
        `Total capacity cannot be less than confirmed sold seats (minimum: ${confirmedSold})`
      );
    }

    updates = { ...updates, availableSeats: newTotalCapacity - confirmedSold };
  }

  try {
    const updatedEvent = await Event.findOneAndUpdate(
      { eventCode },
      { $set: updates },
      { new: true, session }
    );

    await session.commitTransaction();
    session.endSession();
    return updatedEvent;
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    if (err.code === 11000) {
      throw new ConflictError('Event code already exists');
    }
    throw err;
  }
}

/**
 * Add seats to an existing event.
 *
 * @param {string} eventCode   - Unique event identifier
 * @param {number} seatsToAdd  - Number of seats to add (must be a positive integer)
 * @returns {Promise<object>} The updated event document
 * @throws {ValidationError} 400 — seatsToAdd is zero, negative, or non-integer
 * @throws {NotFoundError}   404 — event not found
 */
export async function addSeatsToEvent(eventCode, seatsToAdd) {
  if (seatsToAdd <= 0 || !Number.isInteger(seatsToAdd)) {
    throw new ValidationError('seatsToAdd must be a positive integer');
  }

  const updatedEvent = await Event.findOneAndUpdate(
    { eventCode },
    { $inc: { totalCapacity: seatsToAdd, availableSeats: seatsToAdd } },
    { new: true }
  );

  if (!updatedEvent) {
    throw new NotFoundError('Event not found');
  }

  return updatedEvent;
}

/**
 * Delete an event.
 *
 * @param {string} eventCode - Unique event identifier
 * @returns {Promise<{ deleted: true }>}
 * @throws {EventHasBookingsError} 409 — event has confirmed bookings
 * @throws {NotFoundError}         404 — event not found
 */
export async function deleteEvent(eventCode) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const bookingCount = await Booking.countDocuments(
      { eventCode, status: 'confirmed' },
      { session }
    );

    if (bookingCount > 0) {
      await session.abortTransaction();
      session.endSession();
      throw new EventHasBookingsError(bookingCount);
    }

    const result = await Event.deleteOne({ eventCode }, { session });

    if (result.deletedCount === 0) {
      await session.abortTransaction();
      session.endSession();
      throw new NotFoundError('Event not found');
    }

    await session.commitTransaction();
    session.endSession();
    return { deleted: true };
  } catch (err) {
    // Only abort if the error came from an unexpected DB failure
    // (i.e., not from our own explicit abort + rethrow above)
    if (
      !(err instanceof EventHasBookingsError) &&
      !(err instanceof NotFoundError)
    ) {
      await session.abortTransaction();
      session.endSession();
    }
    throw err;
  }
}

/**
 * Get upcoming events, optionally filtered.
 *
 * @param {object} [filters]
 * @param {string} [filters.search]     - Text search on name and description (case-insensitive)
 * @param {string} [filters.venue]      - Exact venue match
 * @param {string} [filters.category]   - Exact category match
 * @param {Date|string} [filters.startDate] - Lower bound on event date (inclusive)
 * @param {Date|string} [filters.endDate]   - Upper bound on event date (inclusive)
 * @param {number} [filters.minPrice]   - Minimum price (inclusive)
 * @param {number} [filters.maxPrice]   - Maximum price (inclusive)
 * @param {object} [options]
 * @param {boolean} [options.includePast] - Admin-only: include past events in
 *   the listing instead of restricting it to upcoming events
 * @returns {Promise<object[]>}
 */
export async function getUpcomingEvents(filters = {}, options = {}) {
  // --- Date criteria ---
  // Public listing: future-only ($gt now). Admin listing (includePast):
  // no lower bound beyond the optional startDate filter.
  const dateRange = {};
  if (options.includePast !== true) {
    dateRange.$gt = new Date();
  }

  if (filters.startDate) {
    dateRange.$gte = new Date(filters.startDate);
  }

  if (filters.endDate) {
    dateRange.$lte = new Date(filters.endDate);
  }

  const query = {};
  if (Object.keys(dateRange).length > 0) {
    query.date = dateRange;
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { description: { $regex: filters.search, $options: 'i' } },
    ];
  }

  if (filters.venue) {
    query.venue = filters.venue;
  }

  if (filters.category) {
    query.category = filters.category;
  }

  if (filters.startDate) {
    query.date.$gte = new Date(filters.startDate);
  }

  if (filters.endDate) {
    query.date.$lte = new Date(filters.endDate);
  }

  if (filters.minPrice !== undefined) {
    query.price = { $gte: filters.minPrice };
  }

  if (filters.maxPrice !== undefined) {
    query.price = { ...query.price, $lte: filters.maxPrice };
  }

  return Event.find(query);
}

/**
 * Get a single event by its eventCode.
 *
 * @param {string} eventCode
 * @returns {Promise<object>}
 * @throws {NotFoundError} 404 — event not found
 */
export async function getEventByCode(eventCode) {
  const event = await Event.findOne({ eventCode });

  if (!event) {
    throw new NotFoundError('Event not found');
  }

  return event;
}
