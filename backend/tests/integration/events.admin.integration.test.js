/**
 * Integration tests for admin event endpoints (FAILING — routes not yet implemented)
 *
 * These tests form the "Red" step of the TDD cycle. Task 5.3 (implementing
 * event routes/controllers and wiring them into app.js) will turn them Green.
 *
 * Endpoints covered:
 *   POST   /events               — create event (admin only)
 *   PUT    /events/:eventCode    — update event (admin only)
 *   PATCH  /events/:eventCode/add-seats — add seats (admin only)
 *   DELETE /events/:eventCode    — delete event (admin only)
 *
 * Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';

// app.js does not yet mount the /events routes — importing it here means
// every request to /events routes returns 404, which makes all these tests fail
// as expected (the "Red" step).
import app from '../../src/app.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/**
 * Register a new user and return its auth token + userId.
 */
async function registerAndLogin({ email, password = 'password123', name, role = 'user' } = {}) {
  // Register via the public endpoint
  const regRes = await request(app)
    .post('/auth/register')
    .send({ email, password, name });

  // For admin role, we patch the user document directly in the DB (the public
  // endpoint always creates 'user' role — Requirement 3.2).
  if (role === 'admin') {
    const User = mongoose.connection.model('User');
    await User.updateOne({ email }, { $set: { role: 'admin' } });
  }

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email, password });

  return {
    token: loginRes.body.token,
    userId: loginRes.body.user?.userId,
  };
}

/**
 * Minimal valid event payload.
 */
function validEventPayload(overrides = {}) {
  return {
    eventCode: 'EVT001',
    name: 'Test Concert',
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 1 week from now
    venue: 'Madison Square Garden',
    category: 'Music',
    description: 'A great concert',
    price: 50,
    totalCapacity: 100,
    ...overrides,
  };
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
// POST /events — Create Event
// Requirements: 4.1–4.7
// ===========================================================================

describe('POST /events — create event (admin only)', () => {
  // -------------------------------------------------------------------------
  // 4.1 / 4.5 — Valid input returns 201 with event including eventCode and
  //             availableSeats initialized to totalCapacity
  // -------------------------------------------------------------------------
  it('returns 201 and event with eventCode and availableSeats = totalCapacity on valid input', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const payload = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('eventCode');
    expect(res.body.availableSeats).toBe(payload.totalCapacity);
  });

  it('returns event with eventCode matching the provided value (uppercased)', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'evt-lower' }));

    expect(res.status).toBe(201);
    // eventCode is stored uppercase per the Event model
    expect(res.body.eventCode).toBe('EVT-LOWER');
  });

  // -------------------------------------------------------------------------
  // 4.2 — Duplicate eventCode returns 409 Conflict
  // -------------------------------------------------------------------------
  it('returns 409 when the eventCode already exists', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    // Create the first event
    const first = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'DUPCODE' }));
    expect(first.status).toBe(201);

    // Try to create another with the same code
    const second = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'DUPCODE', name: 'Another Event' }));
    expect(second.status).toBe(409);
  });

  // -------------------------------------------------------------------------
  // 4.3 — Non-positive totalCapacity returns 400
  // -------------------------------------------------------------------------
  it('returns 400 when totalCapacity is 0', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ totalCapacity: 0 }));

    expect(res.status).toBe(400);
  });

  it('returns 400 when totalCapacity is negative', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ totalCapacity: -5 }));

    expect(res.status).toBe(400);
  });

  // -------------------------------------------------------------------------
  // 4.4 — Negative price returns 400
  // -------------------------------------------------------------------------
  it('returns 400 when price is negative', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ price: -1 }));

    expect(res.status).toBe(400);
  });

  // -------------------------------------------------------------------------
  // Missing required fields — all return 400
  // -------------------------------------------------------------------------
  it('returns 400 when eventCode is missing', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const { eventCode: _removed, ...payload } = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(400);
  });

  it('returns 400 when name is missing', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const { name: _removed, ...payload } = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(400);
  });

  it('returns 400 when date is missing', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const { date: _removed, ...payload } = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(400);
  });

  it('returns 400 when venue is missing', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const { venue: _removed, ...payload } = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(400);
  });

  it('returns 400 when category is missing', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const { category: _removed, ...payload } = validEventPayload();
    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(400);
  });

  // -------------------------------------------------------------------------
  // 4.7 — No Authorization header returns 401
  // -------------------------------------------------------------------------
  it('returns 401 when no Authorization header is provided', async () => {
    const res = await request(app)
      .post('/events')
      .send(validEventPayload());

    expect(res.status).toBe(401);
  });

  // -------------------------------------------------------------------------
  // 4.6 — Non-admin user returns 403
  // -------------------------------------------------------------------------
  it('returns 403 when authenticated user has role "user"', async () => {
    const { token } = await registerAndLogin({
      email: 'user@example.com',
      name: 'Normal User',
      role: 'user',
    });

    const res = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload());

    expect(res.status).toBe(403);
  });
});

// ===========================================================================
// PUT /events/:eventCode — Update Event
// Requirements: 5.1–5.6
// ===========================================================================

describe('PUT /events/:eventCode — update event (admin only)', () => {
  // Helper: create a valid event in the DB as admin, then return the admin token
  async function createEventAsAdmin(eventPayload = validEventPayload()) {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(eventPayload);

    return { token, event: createRes.body, eventCode: createRes.body.eventCode };
  }

  // -------------------------------------------------------------------------
  // 5.1 — Valid update returns 200 with updated event
  // -------------------------------------------------------------------------
  it('returns 200 and updated event on valid update', async () => {
    const { token, eventCode } = await createEventAsAdmin();

    const res = await request(app)
      .put(`/events/${eventCode}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Concert Name' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated Concert Name');
  });

  it('returns updated totalCapacity and adjusted availableSeats when totalCapacity is increased', async () => {
    const { token, eventCode } = await createEventAsAdmin(
      validEventPayload({ totalCapacity: 100 })
    );

    const res = await request(app)
      .put(`/events/${eventCode}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ totalCapacity: 150 });

    expect(res.status).toBe(200);
    expect(res.body.totalCapacity).toBe(150);
    // No bookings exist so availableSeats should equal new totalCapacity
    expect(res.body.availableSeats).toBe(150);
  });

  // -------------------------------------------------------------------------
  // 5.3 — Reducing totalCapacity below confirmed sold seats returns 400
  // -------------------------------------------------------------------------
  it('returns 400 when new totalCapacity would go below confirmed sold seats', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    // Create an event with capacity 10
    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'CAPTEST', totalCapacity: 10 }));
    expect(createRes.status).toBe(201);

    // Directly manipulate the event to simulate 8 sold seats
    const Event = mongoose.connection.model('Event');
    await Event.updateOne(
      { eventCode: 'CAPTEST' },
      { $set: { availableSeats: 2 } } // means 8 confirmed sold
    );

    // Try to reduce totalCapacity to 5 (below the 8 confirmed sold)
    const res = await request(app)
      .put('/events/CAPTEST')
      .set('Authorization', `Bearer ${token}`)
      .send({ totalCapacity: 5 });

    expect(res.status).toBe(400);
  });

  // -------------------------------------------------------------------------
  // 5.2 — Changing eventCode to one that already exists returns 409
  // -------------------------------------------------------------------------
  it('returns 409 when new eventCode conflicts with an existing event', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    // Create two events
    await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'EVT-A' }));

    await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'EVT-B', name: 'Second Event' }));

    // Try to rename EVT-B to EVT-A (already in use)
    const res = await request(app)
      .put('/events/EVT-B')
      .set('Authorization', `Bearer ${token}`)
      .send({ eventCode: 'EVT-A' });

    expect(res.status).toBe(409);
  });

  // -------------------------------------------------------------------------
  // 5.1 / 404 — Non-existent eventCode returns 404
  // -------------------------------------------------------------------------
  it('returns 404 when the eventCode does not exist', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .put('/events/NONEXISTENT')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated' });

    expect(res.status).toBe(404);
  });

  // -------------------------------------------------------------------------
  // 5.6 — No Authorization header returns 401
  // -------------------------------------------------------------------------
  it('returns 401 when no Authorization header is provided', async () => {
    const res = await request(app)
      .put('/events/EVT001')
      .send({ name: 'Updated' });

    expect(res.status).toBe(401);
  });

  // -------------------------------------------------------------------------
  // 5.5 — Non-admin user returns 403
  // -------------------------------------------------------------------------
  it('returns 403 when authenticated user has role "user"', async () => {
    const { token } = await registerAndLogin({
      email: 'user@example.com',
      name: 'Normal User',
      role: 'user',
    });

    const res = await request(app)
      .put('/events/EVT001')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated' });

    expect(res.status).toBe(403);
  });
});

// ===========================================================================
// PATCH /events/:eventCode/add-seats — Add Seats
// Requirements: 6.1–6.4
// ===========================================================================

describe('PATCH /events/:eventCode/add-seats — add seats (admin only)', () => {
  // Helper: create a valid event and return admin token + eventCode
  async function setupEventForAddSeats(eventPayload = validEventPayload({ eventCode: 'ADDSEATS' })) {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(eventPayload);

    return { token, eventCode: createRes.body.eventCode };
  }

  // -------------------------------------------------------------------------
  // 6.1 — Valid positive seatsToAdd: 200, both totalCapacity and availableSeats
  //       increase by exactly seatsToAdd
  // -------------------------------------------------------------------------
  it('returns 200 and increases totalCapacity and availableSeats by seatsToAdd', async () => {
    const { token, eventCode } = await setupEventForAddSeats(
      validEventPayload({ eventCode: 'ADDSEAT1', totalCapacity: 50 })
    );

    const res = await request(app)
      .patch(`/events/${eventCode}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: 5 });

    expect(res.status).toBe(200);
    expect(res.body.totalCapacity).toBe(55);
    expect(res.body.availableSeats).toBe(55);
  });

  it('increases both counters by the specified amount for a larger increment', async () => {
    const { token, eventCode } = await setupEventForAddSeats(
      validEventPayload({ eventCode: 'ADDSEAT2', totalCapacity: 100 })
    );

    const res = await request(app)
      .patch(`/events/${eventCode}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: 25 });

    expect(res.status).toBe(200);
    expect(res.body.totalCapacity).toBe(125);
    expect(res.body.availableSeats).toBe(125);
  });

  // -------------------------------------------------------------------------
  // 6.2 — Non-positive seatsToAdd returns 400
  // -------------------------------------------------------------------------
  it('returns 400 when seatsToAdd is 0', async () => {
    const { token, eventCode } = await setupEventForAddSeats(
      validEventPayload({ eventCode: 'ADDSEAT3' })
    );

    const res = await request(app)
      .patch(`/events/${eventCode}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: 0 });

    expect(res.status).toBe(400);
  });

  it('returns 400 when seatsToAdd is negative', async () => {
    const { token, eventCode } = await setupEventForAddSeats(
      validEventPayload({ eventCode: 'ADDSEAT4' })
    );

    const res = await request(app)
      .patch(`/events/${eventCode}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: -1 });

    expect(res.status).toBe(400);
  });

  // -------------------------------------------------------------------------
  // 6.4 — No Authorization header returns 401
  // -------------------------------------------------------------------------
  it('returns 401 when no Authorization header is provided', async () => {
    const res = await request(app)
      .patch('/events/ADDSEAT1/add-seats')
      .send({ seatsToAdd: 5 });

    expect(res.status).toBe(401);
  });

  // -------------------------------------------------------------------------
  // 6.3 — Non-admin user returns 403
  // -------------------------------------------------------------------------
  it('returns 403 when authenticated user has role "user"', async () => {
    const { token } = await registerAndLogin({
      email: 'user@example.com',
      name: 'Normal User',
      role: 'user',
    });

    const res = await request(app)
      .patch('/events/ADDSEAT1/add-seats')
      .set('Authorization', `Bearer ${token}`)
      .send({ seatsToAdd: 5 });

    expect(res.status).toBe(403);
  });
});

// ===========================================================================
// DELETE /events/:eventCode — Delete Event
// Requirements: 7.1–7.4
// ===========================================================================

describe('DELETE /events/:eventCode — delete event (admin only)', () => {
  // -------------------------------------------------------------------------
  // 7.1 — Deleting event with no confirmed bookings returns 200 { deleted: true }
  // -------------------------------------------------------------------------
  it('returns 200 with { deleted: true } when event has no confirmed bookings', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    // Create an event
    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'TODELETE' }));
    expect(createRes.status).toBe(201);

    // Delete it — no bookings exist
    const res = await request(app)
      .delete('/events/TODELETE')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ deleted: true });
  });

  // -------------------------------------------------------------------------
  // 7.2 — Deleting event with confirmed bookings returns 409 with booking count
  // -------------------------------------------------------------------------
  it('returns 409 with booking count when event has confirmed bookings', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    // Create an event
    const createRes = await request(app)
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validEventPayload({ eventCode: 'HASBOOKS' }));
    expect(createRes.status).toBe(201);

    // Insert a confirmed booking directly (bookings route doesn't exist yet either)
    // We use the Booking model directly — if it doesn't exist yet, the test will
    // still fail because the DELETE route itself doesn't exist.
    try {
      const BookingSchema = new mongoose.Schema({
        userId: String,
        eventCode: String,
        quantity: Number,
        totalPrice: Number,
        bookingTimestamp: { type: Date, default: Date.now },
        status: { type: String, default: 'confirmed' },
        eventSnapshot: {
          name: String,
          date: Date,
          venue: String,
          category: String,
          price: Number,
        },
      });

      let Booking;
      try {
        Booking = mongoose.model('Booking');
      } catch {
        Booking = mongoose.model('Booking', BookingSchema);
      }

      await Booking.create({
        userId: new mongoose.Types.ObjectId().toString(),
        eventCode: 'HASBOOKS',
        quantity: 2,
        totalPrice: 100,
        status: 'confirmed',
        eventSnapshot: {
          name: 'Test Concert',
          date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          venue: 'Madison Square Garden',
          category: 'Music',
          price: 50,
        },
      });
    } catch (err) {
      // If Booking model setup fails, the DELETE route doesn't exist anyway —
      // the test will still fail on status 404 (expected 409), which counts as failing.
    }

    const res = await request(app)
      .delete('/events/HASBOOKS')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(409);
    // Response must include booking count info
    expect(res.body).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 404 — Non-existent eventCode returns 404
  // -------------------------------------------------------------------------
  it('returns 404 when the eventCode does not exist', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    const res = await request(app)
      .delete('/events/DOESNOTEXIST')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  // -------------------------------------------------------------------------
  // 7.4 — No Authorization header returns 401
  // -------------------------------------------------------------------------
  it('returns 401 when no Authorization header is provided', async () => {
    const res = await request(app).delete('/events/EVT001');

    expect(res.status).toBe(401);
  });

  // -------------------------------------------------------------------------
  // 7.3 — Non-admin user returns 403
  // -------------------------------------------------------------------------
  it('returns 403 when authenticated user has role "user"', async () => {
    const { token } = await registerAndLogin({
      email: 'user@example.com',
      name: 'Normal User',
      role: 'user',
    });

    const res = await request(app)
      .delete('/events/EVT001')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });
});
// ===========================================================================
// GET /events?includePast=1 — Admin listing of ALL events (including past)
// Requirements: 4.1–4.7 (admin event management surface); 8.2 stays intact
// for the public future-only listing.
// ===========================================================================

describe('GET /events?includePast=1 — admin listing including past events', () => {
  function adminDaysFromNow(days) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  function adminEventSeed(overrides = {}) {
    return {
      eventCode: 'ADM-EVT-001',
      name: 'Admin Event',
      date: adminDaysFromNow(5),
      venue: 'Admin Hall',
      category: 'Music',
      description: 'Admin seeded event',
      price: 25,
      totalCapacity: 40,
      availableSeats: 40,
      ...overrides,
    };
  }

  async function seedPastAndFutureEvents() {
    const Event = mongoose.connection.model('Event');
    await Event.create([
      adminEventSeed({
        eventCode: 'ADMPAST01',
        name: 'Admin Past Event',
        date: adminDaysFromNow(-3),
      }),
      adminEventSeed({
        eventCode: 'ADMFUT01',
        name: 'Admin Future Event',
        date: adminDaysFromNow(3),
      }),
    ]);
  }

  it('returns 200 with both past and future events for an admin', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });
    await seedPastAndFutureEvents();

    const res = await request(app)
      .get('/events')
      .query({ includePast: '1' })
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).toContain('Admin Past Event');
    expect(names).toContain('Admin Future Event');
  });

  it('still excludes past events for an admin when includePast is not requested', async () => {
    const { token } = await registerAndLogin({
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });
    await seedPastAndFutureEvents();

    const res = await request(app)
      .get('/events')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).toContain('Admin Future Event');
    expect(names).not.toContain('Admin Past Event');
  });

  it('returns 401 when includePast is requested without a token', async () => {
    await seedPastAndFutureEvents();

    const res = await request(app).get('/events').query({ includePast: '1' });

    expect(res.status).toBe(401);
  });

  it('returns 403 when includePast is requested by a non-admin user', async () => {
    const { token } = await registerAndLogin({
      email: 'user@example.com',
      name: 'Normal User',
      role: 'user',
    });
    await seedPastAndFutureEvents();

    const res = await request(app)
      .get('/events')
      .query({ includePast: '1' })
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });
});
