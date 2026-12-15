/**
 * End-to-end workflow integration tests (tasks 15.1 / 15.2)
 *
 * These are workflow-level regression tests over already-implemented
 * behaviour. Because every underlying route/service is implemented, the
 * first run of this file establishes the green baseline; any failure it
 * reports is a genuine implementation defect to be fixed at the root cause
 * (tests are never weakened to pass).
 *
 * Workflows covered:
 *   1. Complete user booking flow: register -> login -> list events -> book ->
 *      seats decremented + snapshot captured -> history shows booking ->
 *      cancel -> status cancelled + seats restored
 *   2. Admin event lifecycle: seed admin -> login -> create -> update ->
 *      add seats -> user books -> delete blocked (409 + booking count) ->
 *      user cancels -> delete succeeds -> event absent from public and admin
 *      listings
 *   3. Concurrent booking protection: 20 parallel bookings against a
 *      10-seat event — only 201s and insufficient-seat 409s, seats never
 *      negative, seat accounting exactly consistent
 *   4. Duplicate booking detection: identical request inside the 5s window
 *      rejected with DUPLICATE_REQUEST; after the guard entry expires the
 *      same request succeeds
 *   5. Authorization boundaries: non-admin 403s on all admin event routes;
 *      unauthenticated 401s on booking routes; cross-user cancellation 403
 *
 * Requirements: 1.1, 2.1, 4.1, 4.6–4.7, 5.1, 5.5–5.6, 6.1, 6.3–6.4,
 *               7.1–7.4, 10.1–10.6, 11.1–11.3, 12.1–12.5, 13.1–13.7,
 *               14.1–14.5, 18.1–18.4
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';
import app from '../../src/app.js';
import Event from '../../src/models/Event.js';
import Booking from '../../src/models/Booking.js';
import BookingRequest from '../../src/models/BookingRequest.js';
import { seedAdmin } from '../../scripts/seedAdmin.js';

// ---------------------------------------------------------------------------
// Test helpers (mirror the conventions of bookings/events integration suites)
// ---------------------------------------------------------------------------

const PASSWORD = 'password123';

/** Register a fresh user via the public API and return token + userId. */
async function registerAndLogin(email, name = 'Workflow User') {
  await request(app)
    .post('/auth/register')
    .send({ email, password: PASSWORD, name });

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });

  return {
    token: loginRes.body.token,
    userId: loginRes.body.user?.userId,
  };
}

/** Seed the bootstrap admin (idempotent script function) and log in as them. */
async function seedAdminAndLogin(email = 'workflow-admin@example.com') {
  await seedAdmin({ email, password: PASSWORD, name: 'Workflow Admin' });

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });

  return {
    token: loginRes.body.token,
    userId: loginRes.body.user?.userId,
  };
}

/** Minimal valid event payload for the admin create endpoint. */
function validEventPayload(overrides = {}) {
  return {
    eventCode: 'WF-EVENT',
    name: 'Workflow Event',
    date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    venue: 'Workflow Arena',
    category: 'Music',
    description: 'A workflow test event',
    price: 40,
    totalCapacity: 20,
    ...overrides,
  };
}

/** Authenticated POST /bookings. */
function postBooking(token, body) {
  return request(app)
    .post('/bookings')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

/** GET /events response body normalized to an array. */
function eventsFrom(res) {
  return res.body.events ?? res.body;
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
// Workflow 1 — Complete user booking flow
// Requirements: 1.1, 2.1, 8.x surface, 10.1–10.6, 13.1–13.2, 14.1–14.3
// ===========================================================================

describe('Workflow: complete user booking flow', () => {
  it(
    'register -> login -> list events -> book -> history -> cancel with seat accounting',
    { timeout: 60_000 },
    async () => {
      const eventCode = 'WF-FLOW-1';
      await Event.create({
        eventCode,
        name: 'Flow Event',
        date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        venue: 'Flow Venue',
        category: 'Music',
        description: 'Flow event description',
        price: 25,
        totalCapacity: 10,
        availableSeats: 10,
      });

      // Register + login (Requirements 1.1, 2.1)
      const { token, userId } = await registerAndLogin('flow-user@example.com');
      expect(token).toBeDefined();
      expect(userId).toBeDefined();

      // Browse events before booking
      const listRes = await request(app).get('/events');
      expect(listRes.status).toBe(200);
      const listed = eventsFrom(listRes);
      expect(listed.some((e) => e.eventCode === eventCode)).toBe(true);

      // Book 2 seats (Requirements 10.1–10.6)
      const bookingRes = await postBooking(token, { eventCode, quantity: 2 });
      expect(bookingRes.status).toBe(201);
      expect(bookingRes.body.status).toBe('confirmed');
      expect(bookingRes.body.totalPrice).toBe(50);
      expect(bookingRes.body.eventSnapshot).toMatchObject({
        name: 'Flow Event',
        venue: 'Flow Venue',
        category: 'Music',
        price: 25,
      });

      // Seats decremented by exactly the booked quantity (Requirements 10.3, 11.1)
      const afterBooking = await Event.findOne({ eventCode });
      expect(afterBooking.availableSeats).toBe(8);

      // History shows the booking with its snapshot (Requirements 14.1–14.3)
      const historyRes = await request(app)
        .get('/bookings/my-bookings')
        .set('Authorization', `Bearer ${token}`);
      expect(historyRes.status).toBe(200);
      expect(historyRes.body).toHaveLength(1);
      expect(String(historyRes.body[0].userId)).toBe(String(userId));
      expect(historyRes.body[0].eventSnapshot.name).toBe('Flow Event');
      const bookingId = historyRes.body[0]._id;

      // Cancel the booking (Requirements 13.1–13.2)
      const cancelRes = await request(app)
        .delete(`/bookings/${bookingId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.status).toBe('cancelled');

      // History now reports the booking as cancelled; seats restored
      const historyAfter = await request(app)
        .get('/bookings/my-bookings')
        .set('Authorization', `Bearer ${token}`);
      expect(historyAfter.status).toBe(200);
      const cancelledEntry = historyAfter.body.find((b) => String(b._id) === String(bookingId));
      expect(cancelledEntry.status).toBe('cancelled');

      const afterCancel = await Event.findOne({ eventCode });
      expect(afterCancel.availableSeats).toBe(10);
    }
  );
});

// ===========================================================================
// Workflow 2 — Admin event lifecycle
// Requirements: 4.1, 4.6–4.7, 5.1, 5.5–5.6, 6.1, 6.3–6.4, 7.1–7.4
// ===========================================================================

describe('Workflow: admin event lifecycle', () => {
  it(
    'create -> update -> add seats -> user books -> delete blocked -> cancel -> delete succeeds',
    { timeout: 120_000 },
    async () => {
      const eventCode = 'WF-LIFE-1';

      // Admin comes from the seed script and logs in (Requirements 3.x, 2.1)
      const admin = await seedAdminAndLogin('lifecycle-admin@example.com');

      // Create (Requirements 4.1, 4.7)
      const createRes = await request(app)
        .post('/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send(validEventPayload({ eventCode, totalCapacity: 10 }));
      expect(createRes.status).toBe(201);
      expect(createRes.body.availableSeats).toBe(10);

      // Update (Requirements 5.1, 5.5–5.6)
      const updateRes = await request(app)
        .put(`/events/${eventCode}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ name: 'Lifecycle Event (renamed)' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.name).toBe('Lifecycle Event (renamed)');

      // Add seats (Requirements 6.1, 6.3–6.4)
      const addSeatsRes = await request(app)
        .patch(`/events/${eventCode}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seatsToAdd: 5 });
      expect(addSeatsRes.status).toBe(200);
      expect(addSeatsRes.body.totalCapacity).toBe(15);
      expect(addSeatsRes.body.availableSeats).toBe(15);

      // A normal user books tickets
      const user = await registerAndLogin('lifecycle-user@example.com');
      const bookingRes = await postBooking(user.token, { eventCode, quantity: 3 });
      expect(bookingRes.status).toBe(201);
      const bookingId = bookingRes.body._id;
      expect(bookingId).toBeDefined();

      // Delete is blocked while a confirmed booking exists (Requirement 7.2)
      const blockedDelete = await request(app)
        .delete(`/events/${eventCode}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(blockedDelete.status).toBe(409);
      expect(blockedDelete.body?.error?.code).toBe('EVENT_HAS_BOOKINGS');
      expect(blockedDelete.body?.error?.details?.bookingCount).toBe(1);

      // The user cancels; deletion then succeeds (Requirements 7.1, 13.1–13.2)
      const cancelRes = await request(app)
        .delete(`/bookings/${bookingId}`)
        .set('Authorization', `Bearer ${user.token}`);
      expect(cancelRes.status).toBe(200);

      const retryDelete = await request(app)
        .delete(`/events/${eventCode}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(retryDelete.status).toBe(200);
      expect(retryDelete.body).toMatchObject({ deleted: true });

      // Event absent from both the public upcoming listing and the admin
      // full listing (includePast=1)
      const publicList = await request(app).get('/events');
      expect(publicList.status).toBe(200);
      expect(eventsFrom(publicList).some((e) => e.eventCode === eventCode)).toBe(false);

      const adminList = await request(app)
        .get('/events')
        .query({ includePast: '1' })
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminList.status).toBe(200);
      expect(eventsFrom(adminList).some((e) => e.eventCode === eventCode)).toBe(false);

      // And gone from the database entirely
      expect(await Event.countDocuments({ eventCode })).toBe(0);
    }
  );
});

// ===========================================================================
// Workflow 3 — Concurrent booking protection
// Requirements: 10.1–10.6, 11.1–11.3, 18.1–18.3
// ===========================================================================

describe('Workflow: concurrent booking protection', () => {
  it(
    '20 parallel single-seat bookings against a 10-seat event never oversell',
    { timeout: 180_000 },
    async () => {
      const eventCode = 'WF-CONC-1';
      const capacity = 10;

      const admin = await seedAdminAndLogin('concurrency-admin@example.com');
      const createRes = await request(app)
        .post('/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send(validEventPayload({ eventCode, totalCapacity: capacity, price: 10 }));
      expect(createRes.status).toBe(201);

      // 20 distinct authenticated users
      const users = [];
      for (let i = 0; i < 20; i++) {
        users.push(await registerAndLogin(`conc-user-${i}@example.com`, `Conc User ${i}`));
      }

      // Fire all booking requests in parallel
      const responses = await Promise.all(
        users.map(({ token }) =>
          postBooking(token, { eventCode, quantity: 1 })
            .then((res) => ({ status: res.status, body: res.body }))
            .catch((err) => ({ status: -1, body: { error: { message: String(err) } } }))
        )
      );

      // Only successes (201) and insufficient-seat conflicts (409) are allowed
      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);
      const unexpected = responses.filter((r) => r.status !== 201 && r.status !== 409);

      expect(unexpected).toEqual([]);
      for (const conflict of conflicts) {
        expect(conflict.body?.error?.code).toBe('INSUFFICIENT_SEATS');
      }

      // Exactly `capacity` seats can be sold — never more (Requirement 11.3)
      expect(successes.length).toBe(capacity);
      expect(conflicts.length).toBe(20 - capacity);

      // Seats never go negative (Requirement 11.1)
      const event = await Event.findOne({ eventCode });
      expect(event.availableSeats).toBeGreaterThanOrEqual(0);

      // Seat accounting is exact: availableSeats == totalCapacity - sum(confirmed quantities)
      const confirmedBookings = await Booking.find({ eventCode, status: 'confirmed' });
      const soldSeats = confirmedBookings.reduce((sum, b) => sum + b.quantity, 0);
      expect(soldSeats).toBe(successes.length);
      expect(event.totalCapacity - event.availableSeats).toBe(soldSeats);

      // No more bookings exist for the event than the capacity allows
      expect(confirmedBookings.length).toBeLessThanOrEqual(capacity);
    }
  );
});

// ===========================================================================
// Workflow 4 — Duplicate booking detection
// Requirements: 12.1–12.5
// ===========================================================================

describe('Workflow: duplicate booking detection', () => {
  it(
    'rejects an identical request inside the window, then accepts it once the guard expires',
    { timeout: 60_000 },
    async () => {
      const eventCode = 'WF-DUP-1';

      const admin = await seedAdminAndLogin('dup-admin@example.com');
      const createRes = await request(app)
        .post('/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send(validEventPayload({ eventCode, totalCapacity: 10, price: 15 }));
      expect(createRes.status).toBe(201);

      const { token } = await registerAndLogin('dup-user@example.com');

      // First submission succeeds (Requirements 12.1, 12.4)
      const first = await postBooking(token, { eventCode, quantity: 2 });
      expect(first.status).toBe(201);

      // Immediate identical submission is rejected as a duplicate (Requirement 12.2)
      const second = await postBooking(token, { eventCode, quantity: 2 });
      expect(second.status).toBe(409);
      expect(second.body?.error?.code).toBe('DUPLICATE_REQUEST');

      // Seats were decremented exactly once (Requirement 12.5)
      let event = await Event.findOne({ eventCode });
      expect(event.availableSeats).toBe(8);
      expect(await Booking.countDocuments({ eventCode })).toBe(1);

      // Simulate the TTL sweep expiring the guard entry, then retry: the
      // identical request now succeeds (Requirement 12.3)
      const guardDoc = await BookingRequest.findOne({ eventCode, quantity: 2 });
      expect(guardDoc).not.toBeNull();
      await BookingRequest.updateOne(
        { _id: guardDoc._id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } }
      );

      const retry = await postBooking(token, { eventCode, quantity: 2 });
      // Capacity is plentiful here, so the retry must succeed outright.
      expect(retry.status).toBe(201);

      event = await Event.findOne({ eventCode });
      expect(event.availableSeats).toBe(6);
      expect(await Booking.countDocuments({ eventCode })).toBe(2);
    }
  );
});

// ===========================================================================
// Workflow 5 — Authorization boundaries
// Requirements: 4.6–4.7, 5.5–5.6, 6.3–6.4, 7.3–7.4, 10.8, 13.3, 13.7, 14.4
// ===========================================================================

describe('Workflow: authorization boundaries', () => {
  it('rejects non-admin tokens on every admin event route with 403', async () => {
    const { token } = await registerAndLogin('plain-user@example.com');
    const payload = validEventPayload({ eventCode: 'WF-AUTH-EVT' });

    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(createRes.status).toBe(403);

    const updateRes = await request(app)
      .put('/events/WF-AUTH-EVT')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Nope' });
    expect(updateRes.status).toBe(403);

    const addSeatsRes = await request(app)
      .patch('/events/WF-AUTH-EVT/add-seats')
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: 1 });
    expect(addSeatsRes.status).toBe(403);

    const deleteRes = await request(app)
      .delete('/events/WF-AUTH-EVT')
      .set('Authorization', `Bearer ${token}`);
    expect(deleteRes.status).toBe(403);
  });

  it('rejects unauthenticated calls to the booking routes with 401', async () => {
    const createRes = await request(app)
      .post('/bookings')
      .send({ eventCode: 'WF-AUTH-EVT', quantity: 1 });
    expect(createRes.status).toBe(401);

    const historyRes = await request(app).get('/bookings/my-bookings');
    expect(historyRes.status).toBe(401);
  });

  it('rejects user A cancelling user B’s booking with 403', { timeout: 60_000 }, async () => {
    const eventCode = 'WF-AUTH-CXL';

    await Event.create({
      eventCode,
      name: 'Cross Cancel Event',
      date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      venue: 'Cross Venue',
      category: 'Music',
      description: 'Cross-cancel event',
      price: 20,
      totalCapacity: 5,
      availableSeats: 5,
    });

    const owner = await registerAndLogin('owner-b@example.com');
    const bookingRes = await postBooking(owner.token, { eventCode, quantity: 1 });
    expect(bookingRes.status).toBe(201);

    const intruder = await registerAndLogin('intruder-b@example.com');
    const cancelRes = await request(app)
      .delete(`/bookings/${bookingRes.body._id}`)
      .set('Authorization', `Bearer ${intruder.token}`);
    expect(cancelRes.status).toBe(403);

    // Owner's booking is untouched and seats were not restored
    const still = await Booking.findById(bookingRes.body._id);
    expect(still.status).toBe('confirmed');
    const event = await Event.findOne({ eventCode });
    expect(event.availableSeats).toBe(4);
  });
});
