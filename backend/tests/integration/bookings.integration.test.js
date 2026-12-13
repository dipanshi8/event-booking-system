/**
 * Integration tests for booking endpoints
 *
 * RED step of the TDD cycle for task 9.1: `src/routes/bookings.js`,
 * `src/controllers/bookingController.js`, and the app.js wiring do not exist
 * yet, so every request to a /bookings route returns 404 and all tests fail.
 *
 * Endpoints covered:
 *   POST   /bookings                — create booking (authenticated user)
 *   DELETE /bookings/:bookingId     — cancel own booking (authenticated user)
 *   GET    /bookings/my-bookings    — booking history (authenticated user)
 *
 * Requirements: 10.1–10.8, 12.1–12.5, 13.1–13.7, 14.1–14.5
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';
import app from '../../src/app.js';
import Event from '../../src/models/Event.js';
import Booking from '../../src/models/Booking.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/**
 * Register a fresh user via the public API and return its auth token + userId.
 */
async function registerAndLogin(email, name = 'Test User') {
  await request(app)
    .post('/auth/register')
    .send({ email, password: 'password123', name });

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email, password: 'password123' });

  return {
    token: loginRes.body.token,
    userId: loginRes.body.user?.userId,
  };
}

/**
 * Insert an event document directly into the DB and return it.
 * Bypasses the admin API so these tests stay focused on booking behaviour.
 */
async function createEventDirectly(overrides = {}) {
  return Event.create({
    eventCode: 'BK-EVENT',
    name: 'Booking Test Event',
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    venue: 'Test Venue',
    category: 'Music',
    description: 'An event for booking tests',
    price: 50,
    totalCapacity: 10,
    availableSeats: 10,
    ...overrides,
  });
}

/**
 * Create a booking through the API and return the response.
 */
function postBooking(token, body) {
  return request(app)
    .post('/bookings')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeAll(async () => {
  await setupTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

// ===========================================================================
// POST /bookings — Create Booking
// Requirements: 10.1–10.8, 12.1–12.5
// ===========================================================================

describe('POST /bookings — create booking (authenticated user)', () => {
  // 10.1 / 10.4 / 10.5 — 201 with confirmed booking, totalPrice, snapshot,
  // and the event's availableSeats decremented by quantity (10.3)
  it('returns 201 with a confirmed booking and decrements availableSeats', async () => {
    const { token, userId } = await registerAndLogin('booker@example.com');
    const event = await createEventDirectly({ eventCode: 'BK-OK', price: 50, totalCapacity: 10, availableSeats: 10 });

    const res = await postBooking(token, { eventCode: 'BK-OK', quantity: 2 });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.totalPrice).toBe(100);
    expect(res.body.quantity).toBe(2);
    expect(String(res.body.userId)).toBe(String(userId));
    expect(res.body.eventSnapshot).toMatchObject({
      name: 'Booking Test Event',
      venue: 'Test Venue',
      category: 'Music',
      price: 50,
    });
    expect(res.body.eventSnapshot.date).toBeDefined();

    const updatedEvent = await Event.findOne({ eventCode: 'BK-OK' });
    expect(updatedEvent.availableSeats).toBe(event.totalCapacity - 2);
  });

  // 10.2 — Nonexistent event returns 404
  it('returns 404 when the eventCode does not exist', async () => {
    const { token } = await registerAndLogin('booker404@example.com');

    const res = await postBooking(token, { eventCode: 'NO-SUCH-EVENT', quantity: 1 });

    expect(res.status).toBe(404);
  });

  // 10.2 / 11.2 — Insufficient seats returns 409
  it('returns 409 when quantity exceeds availableSeats', async () => {
    await registerAndLogin('booker409seats@example.com');
    await createEventDirectly({ eventCode: 'BK-SEATS', totalCapacity: 2, availableSeats: 2 });
    const { token } = await registerAndLogin('booker409seats2@example.com');

    const res = await postBooking(token, { eventCode: 'BK-SEATS', quantity: 5 });

    expect(res.status).toBe(409);
    // Seats must not go negative (11.1)
    const event = await Event.findOne({ eventCode: 'BK-SEATS' });
    expect(event.availableSeats).toBe(2);
  });

  // 12.1 — Identical request within 5 seconds returns 409 DUPLICATE_REQUEST
  it('returns 409 with DUPLICATE_REQUEST code for an identical request within 5 seconds', async () => {
    await createEventDirectly({ eventCode: 'BK-DUP', totalCapacity: 10, availableSeats: 10 });
    const { token } = await registerAndLogin('bookerdup@example.com');

    const first = await postBooking(token, { eventCode: 'BK-DUP', quantity: 1 });
    expect(first.status).toBe(201);

    const second = await postBooking(token, { eventCode: 'BK-DUP', quantity: 1 });

    expect(second.status).toBe(409);
    expect(second.body?.error?.code).toBe('DUPLICATE_REQUEST');

    // Only one booking exists and seats were decremented only once (12.5)
    expect(await Booking.countDocuments({ eventCode: 'BK-DUP' })).toBe(1);
    const event = await Event.findOne({ eventCode: 'BK-DUP' });
    expect(event.availableSeats).toBe(9);
  });

  // 10.7 — Invalid quantities return 400
  it('returns 400 when quantity is 0', async () => {
    await createEventDirectly({ eventCode: 'BK-Q0' });
    const { token } = await registerAndLogin('bookerq0@example.com');

    const res = await postBooking(token, { eventCode: 'BK-Q0', quantity: 0 });

    expect(res.status).toBe(400);
  });

  it('returns 400 when quantity is negative', async () => {
    await createEventDirectly({ eventCode: 'BK-QNEG' });
    const { token } = await registerAndLogin('bookerqneg@example.com');

    const res = await postBooking(token, { eventCode: 'BK-QNEG', quantity: -1 });

    expect(res.status).toBe(400);
  });

  it('returns 400 when quantity is a non-integer decimal', async () => {
    await createEventDirectly({ eventCode: 'BK-QFRAC' });
    const { token } = await registerAndLogin('bookerqfrac@example.com');

    const res = await postBooking(token, { eventCode: 'BK-QFRAC', quantity: 2.5 });

    expect(res.status).toBe(400);
  });

  // 10.8 — Missing/invalid auth returns 401
  it('returns 401 when no Authorization header is provided', async () => {
    await createEventDirectly({ eventCode: 'BK-AUTH' });

    const res = await request(app)
      .post('/bookings')
      .send({ eventCode: 'BK-AUTH', quantity: 1 });

    expect(res.status).toBe(401);
  });
});

// ===========================================================================
// DELETE /bookings/:bookingId — Cancel Booking
// Requirements: 13.1–13.7
// ===========================================================================

describe('DELETE /bookings/:bookingId — cancel own booking (authenticated user)', () => {
  /**
   * Register a user, create a future event, and book `quantity` seats via the
   * API. Returns the auth token and the created booking response body.
   */
  async function bookSeats({ email, eventCode = 'BK-CXL', quantity = 2, eventOverrides = {} } = {}) {
    const { token, userId } = await registerAndLogin(email);
    await createEventDirectly({ eventCode, totalCapacity: 10, availableSeats: 10, ...eventOverrides });
    const bookingRes = await postBooking(token, { eventCode, quantity });
    expect(bookingRes.status).toBe(201);
    return { token, userId, booking: bookingRes.body };
  }

  // 13.1 / 13.2 — 200 with cancelled booking and seats restored
  it('returns 200 with the cancelled booking and restores the event seats', async () => {
    const { token, booking } = await bookSeats({ email: 'canceller@example.com', eventCode: 'BK-CXL-OK' });

    const res = await request(app)
      .delete(`/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(res.body.cancellationTimestamp).toBeDefined();

    const event = await Event.findOne({ eventCode: 'BK-CXL-OK' });
    expect(event.availableSeats).toBe(10);
  });

  // 13.3 — Cancelling another user's booking returns 403
  it('returns 403 when cancelling a booking owned by another user', async () => {
    const { booking } = await bookSeats({ email: 'owner@example.com', eventCode: 'BK-CXL-403' });
    const { token: otherToken } = await registerAndLogin('intruder@example.com');

    const res = await request(app)
      .delete(`/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(res.status).toBe(403);
    // Owner's booking must remain confirmed
    const still = await Booking.findById(booking._id);
    expect(still.status).toBe('confirmed');
  });

  // 13.4 — Past event returns 400
  it('returns 400 when the booked event has already taken place', async () => {
    const { token, booking } = await bookSeats({
      email: 'pastcxl@example.com',
      eventCode: 'BK-CXL-PAST',
      eventOverrides: { date: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });

    const res = await request(app)
      .delete(`/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
  });

  // 13.5 — Cancelling an already-cancelled booking returns 409
  it('returns 409 when the booking is already cancelled', async () => {
    const { token, booking } = await bookSeats({ email: 'doublecxl@example.com', eventCode: 'BK-CXL-DUP' });

    const first = await request(app)
      .delete(`/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);

    const second = await request(app)
      .delete(`/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(second.status).toBe(409);
  });

  // 13.6 — Nonexistent booking returns 404
  it('returns 404 when the bookingId does not exist', async () => {
    const { token } = await registerAndLogin('ghostcxl@example.com');
    const fakeId = new mongoose.Types.ObjectId().toString();

    const res = await request(app)
      .delete(`/bookings/${fakeId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  // 13.7 — Missing auth returns 401
  it('returns 401 when no Authorization header is provided', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();

    const res = await request(app).delete(`/bookings/${fakeId}`);

    expect(res.status).toBe(401);
  });
});

// ===========================================================================
// GET /bookings/my-bookings — Booking History
// Requirements: 14.1–14.5
// ===========================================================================

describe('GET /bookings/my-bookings — booking history (authenticated user)', () => {
  // 14.1 / 14.2 / 14.3 — own bookings only, with snapshot fields
  it('returns only the requesting user bookings, including eventSnapshot fields', async () => {
    await createEventDirectly({ eventCode: 'BK-HIST-A', name: 'History Event A', price: 20 });
    await createEventDirectly({ eventCode: 'BK-HIST-B', name: 'History Event B', price: 30 });

    const { token, userId } = await registerAndLogin('historyowner@example.com');
    await postBooking(token, { eventCode: 'BK-HIST-A', quantity: 1 });
    await postBooking(token, { eventCode: 'BK-HIST-B', quantity: 3 });

    // Another user books too — their bookings must not leak into the result
    const { token: otherToken } = await registerAndLogin('historyother@example.com');
    await postBooking(otherToken, { eventCode: 'BK-HIST-A', quantity: 2 });

    const res = await request(app)
      .get('/bookings/my-bookings')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(2);
    for (const booking of res.body) {
      expect(String(booking.userId)).toBe(String(userId));
      expect(booking.eventSnapshot).toMatchObject({
        name: expect.any(String),
        venue: expect.any(String),
        category: expect.any(String),
        price: expect.any(Number),
      });
      expect(booking.eventSnapshot.date).toBeDefined();
    }
    const names = res.body.map((b) => b.eventSnapshot.name).sort();
    expect(names).toEqual(['History Event A', 'History Event B']);
  });

  // 14.1 — Empty array when the user has no bookings
  it('returns an empty array when the user has no bookings', async () => {
    const { token } = await registerAndLogin('nohistory@example.com');

    const res = await request(app)
      .get('/bookings/my-bookings')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // 14.4 — Missing auth returns 401
  it('returns 401 when no Authorization header is provided', async () => {
    const res = await request(app).get('/bookings/my-bookings');

    expect(res.status).toBe(401);
  });
});
