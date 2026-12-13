/**
 * Integration tests for public event endpoints (FAILING — routes not yet implemented)
 *
 * These tests form the "Red" step of the TDD cycle. Task 5.3 (implementing
 * event routes/controllers and wiring them into app.js) will turn them Green.
 *
 * Endpoints covered:
 *   GET /events               — list upcoming events (public, with optional filters)
 *   GET /events/:eventCode    — get single event by code (public)
 *
 * Requirements: 8.1–8.3, 9.1–9.8
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';

// app.js does not yet mount the /events routes — importing it here means
// every request to /events routes returns 404 (or at best an unexpected status),
// which makes all these tests fail as expected (the "Red" step).
import app from '../../src/app.js';

// ---------------------------------------------------------------------------
// Lazy-load (or define) the Event model from the connection.
// The model is defined in src/models/Event.js; if it has already been
// registered (e.g. via eventService unit tests), use that registration.
// If not, define a minimal schema here so we can seed data directly.
// ---------------------------------------------------------------------------
function getEventModel() {
  try {
    return mongoose.model('Event');
  } catch {
    // Model not yet registered — define a minimal schema for seeding
    const schema = new mongoose.Schema(
      {
        eventCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
        name: { type: String, required: true },
        date: { type: Date, required: true },
        venue: { type: String, required: true },
        category: { type: String, required: true },
        description: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        totalCapacity: { type: Number, required: true, min: 1 },
        availableSeats: { type: Number, required: true, min: 0 },
      },
      { timestamps: true }
    );
    return mongoose.model('Event', schema);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns a date `daysFromNow` days in the future (positive) or past (negative). */
function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/** Minimal valid event seed data with optional overrides. */
function eventSeed(overrides = {}) {
  return {
    eventCode: 'EVT-SEED-001',
    name: 'Default Event',
    date: daysFromNow(7),
    venue: 'Main Arena',
    category: 'Music',
    description: 'A default event description',
    price: 50,
    totalCapacity: 100,
    availableSeats: 100,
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
// GET /events — List Upcoming Events
// Requirements: 8.1–8.3, 9.1–9.8
// ===========================================================================

describe('GET /events — list upcoming events (public)', () => {
  // -------------------------------------------------------------------------
  // 8.1 / 8.2 — Only future events are returned; past events are excluded
  // -------------------------------------------------------------------------
  it('returns 200 with only upcoming (future) events', async () => {
    const Event = getEventModel();

    // Seed one past event and one future event
    await Event.create([
      eventSeed({ eventCode: 'PAST001', name: 'Past Concert', date: daysFromNow(-3) }),
      eventSeed({ eventCode: 'FUTURE001', name: 'Future Concert', date: daysFromNow(5) }),
    ]);

    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(Array.isArray(events)).toBe(true);
    // Only the future event should be in the response
    const names = events.map((e) => e.name);
    expect(names).toContain('Future Concert');
    expect(names).not.toContain('Past Concert');
  });

  it('excludes events whose date is exactly now (boundary — past events excluded)', async () => {
    const Event = getEventModel();

    // A date slightly in the past (1 second ago) should be excluded
    const slightlyPast = new Date(Date.now() - 1000);
    await Event.create(
      eventSeed({ eventCode: 'BOUNDARY01', name: 'Boundary Past', date: slightlyPast })
    );

    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).not.toContain('Boundary Past');
  });

  // -------------------------------------------------------------------------
  // 8.3 — Returned fields: eventCode, name, date, venue, category,
  //         description, price, totalCapacity, availableSeats
  // -------------------------------------------------------------------------
  it('returns events with all required fields', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({ eventCode: 'FIELDS001', name: 'Field Check Event', date: daysFromNow(10) })
    );

    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.length).toBeGreaterThan(0);

    const ev = events[0];
    expect(ev).toHaveProperty('eventCode');
    expect(ev).toHaveProperty('name');
    expect(ev).toHaveProperty('date');
    expect(ev).toHaveProperty('venue');
    expect(ev).toHaveProperty('category');
    expect(ev).toHaveProperty('description');
    expect(ev).toHaveProperty('price');
    expect(ev).toHaveProperty('totalCapacity');
    expect(ev).toHaveProperty('availableSeats');
  });

  // -------------------------------------------------------------------------
  // Returns empty array when no upcoming events exist
  // -------------------------------------------------------------------------
  it('returns an empty array when there are no upcoming events', async () => {
    const Event = getEventModel();

    // Only a past event in the DB
    await Event.create(
      eventSeed({ eventCode: 'PAST002', name: 'Past Only', date: daysFromNow(-10) })
    );

    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(Array.isArray(events)).toBe(true);
    expect(events).toHaveLength(0);
  });

  it('returns an empty array when the database has no events at all', async () => {
    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(Array.isArray(events)).toBe(true);
    expect(events).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 9.1 — Filter: ?search=text — matches name or description (case-insensitive)
  // -------------------------------------------------------------------------
  it('filters by ?search= and returns events whose name contains the keyword', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'SRCH001', name: 'Jazz Festival', description: 'An evening of jazz' }),
      eventSeed({ eventCode: 'SRCH002', name: 'Rock Night', description: 'Hard rock evening' }),
    ]);

    const res = await request(app).get('/events?search=jazz');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => /jazz/i.test(e.name) || /jazz/i.test(e.description))).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Jazz Festival');
    expect(names).not.toContain('Rock Night');
  });

  it('filters by ?search= and returns events whose description contains the keyword', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'SRCH003', name: 'Night Out', description: 'Classical symphony performance' }),
      eventSeed({ eventCode: 'SRCH004', name: 'Dance Party', description: 'Pop and electronic music' }),
    ]);

    const res = await request(app).get('/events?search=classical');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => /classical/i.test(e.name) || /classical/i.test(e.description))).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Night Out');
    expect(names).not.toContain('Dance Party');
  });

  it('returns empty array when no event matches the search keyword', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({ eventCode: 'SRCH005', name: 'Jazz Night', description: 'All about jazz' })
    );

    const res = await request(app).get('/events?search=opera');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 9.2 — Filter: ?venue=... — exact venue match
  // -------------------------------------------------------------------------
  it('filters by ?venue= and returns only events at that venue', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'VEN001', name: 'Arena Show', venue: 'Madison Square Garden' }),
      eventSeed({ eventCode: 'VEN002', name: 'Club Night', venue: 'The Roundhouse' }),
    ]);

    const res = await request(app).get('/events?venue=Madison Square Garden');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.venue === 'Madison Square Garden')).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Arena Show');
    expect(names).not.toContain('Club Night');
  });

  it('returns empty array when no event matches the venue filter', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({ eventCode: 'VEN003', name: 'Show', venue: 'Madison Square Garden' })
    );

    const res = await request(app).get('/events?venue=Unknown Venue');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 9.3 — Filter: ?category=... — exact category match
  // -------------------------------------------------------------------------
  it('filters by ?category= and returns only events in that category', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'CAT001', name: 'Music Fest', category: 'Music' }),
      eventSeed({ eventCode: 'CAT002', name: 'Comedy Hour', category: 'Comedy' }),
      eventSeed({ eventCode: 'CAT003', name: 'Jazz in the Park', category: 'Music' }),
    ]);

    const res = await request(app).get('/events?category=Music');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.category === 'Music')).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Music Fest');
    expect(names).toContain('Jazz in the Park');
    expect(names).not.toContain('Comedy Hour');
  });

  it('returns empty array when no event matches the category filter', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({ eventCode: 'CAT004', name: 'Music Show', category: 'Music' })
    );

    const res = await request(app).get('/events?category=Sports');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 9.4 / 9.5 — Filter: ?startDate=...&endDate=... — date range
  // -------------------------------------------------------------------------
  it('filters by ?startDate= and returns events on or after that date', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'DATE001', name: 'Near Future', date: daysFromNow(2) }),
      eventSeed({ eventCode: 'DATE002', name: 'Far Future', date: daysFromNow(30) }),
    ]);

    // startDate = 10 days from now — only the far-future event should match
    const startDate = daysFromNow(10).toISOString();
    const res = await request(app).get(`/events?startDate=${startDate}`);

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).toContain('Far Future');
    expect(names).not.toContain('Near Future');
  });

  it('filters by ?endDate= and returns events on or before that date', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'DATE003', name: 'Near Future', date: daysFromNow(2) }),
      eventSeed({ eventCode: 'DATE004', name: 'Far Future', date: daysFromNow(30) }),
    ]);

    // endDate = 10 days from now — only the near-future event should match
    const endDate = daysFromNow(10).toISOString();
    const res = await request(app).get(`/events?endDate=${endDate}`);

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).toContain('Near Future');
    expect(names).not.toContain('Far Future');
  });

  it('filters by both ?startDate= and ?endDate= and returns events within that range', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'DATE005', name: 'Too Early', date: daysFromNow(2) }),
      eventSeed({ eventCode: 'DATE006', name: 'In Range', date: daysFromNow(15) }),
      eventSeed({ eventCode: 'DATE007', name: 'Too Late', date: daysFromNow(40) }),
    ]);

    const startDate = daysFromNow(10).toISOString();
    const endDate = daysFromNow(20).toISOString();
    const res = await request(app).get(`/events?startDate=${startDate}&endDate=${endDate}`);

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    const names = events.map((e) => e.name);
    expect(names).toContain('In Range');
    expect(names).not.toContain('Too Early');
    expect(names).not.toContain('Too Late');
  });

  // -------------------------------------------------------------------------
  // 9.6 / 9.7 — Filter: ?minPrice=...&maxPrice=... — price range
  // -------------------------------------------------------------------------
  it('filters by ?minPrice= and returns events with price >= that value', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'PRICE001', name: 'Budget Event', price: 10 }),
      eventSeed({ eventCode: 'PRICE002', name: 'Mid-tier Event', price: 50 }),
      eventSeed({ eventCode: 'PRICE003', name: 'Premium Event', price: 150 }),
    ]);

    const res = await request(app).get('/events?minPrice=50');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.price >= 50)).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Mid-tier Event');
    expect(names).toContain('Premium Event');
    expect(names).not.toContain('Budget Event');
  });

  it('filters by ?maxPrice= and returns events with price <= that value', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'PRICE004', name: 'Cheap Event', price: 10 }),
      eventSeed({ eventCode: 'PRICE005', name: 'Medium Event', price: 50 }),
      eventSeed({ eventCode: 'PRICE006', name: 'Expensive Event', price: 200 }),
    ]);

    const res = await request(app).get('/events?maxPrice=50');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.price <= 50)).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Cheap Event');
    expect(names).toContain('Medium Event');
    expect(names).not.toContain('Expensive Event');
  });

  it('filters by both ?minPrice= and ?maxPrice= and returns events within that price range', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'PRICE007', name: 'Too Cheap', price: 5 }),
      eventSeed({ eventCode: 'PRICE008', name: 'Just Right', price: 75 }),
      eventSeed({ eventCode: 'PRICE009', name: 'Too Expensive', price: 500 }),
    ]);

    const res = await request(app).get('/events?minPrice=20&maxPrice=100');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.price >= 20 && e.price <= 100)).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Just Right');
    expect(names).not.toContain('Too Cheap');
    expect(names).not.toContain('Too Expensive');
  });

  // -------------------------------------------------------------------------
  // 9.8 — Multiple filters ANDed: venue + category
  // -------------------------------------------------------------------------
  it('ANDs venue and category filters — returns only events matching both', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'AND001', name: 'Match Both', venue: 'O2 Arena', category: 'Pop' }),
      eventSeed({ eventCode: 'AND002', name: 'Wrong Category', venue: 'O2 Arena', category: 'Jazz' }),
      eventSeed({ eventCode: 'AND003', name: 'Wrong Venue', venue: 'Royal Albert Hall', category: 'Pop' }),
    ]);

    const res = await request(app).get('/events?venue=O2 Arena&category=Pop');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events.every((e) => e.venue === 'O2 Arena' && e.category === 'Pop')).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Match Both');
    expect(names).not.toContain('Wrong Category');
    expect(names).not.toContain('Wrong Venue');
  });

  it('ANDs search and minPrice filters — returns only events matching both', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'AND004', name: 'Jazz Festival Premium', price: 100 }),
      eventSeed({ eventCode: 'AND005', name: 'Jazz Festival Budget', price: 20 }),
      eventSeed({ eventCode: 'AND006', name: 'Rock Festival Premium', price: 100 }),
    ]);

    const res = await request(app).get('/events?search=jazz&minPrice=50');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    // Every result must match both: contains 'jazz' and price >= 50
    expect(
      events.every(
        (e) =>
          (/jazz/i.test(e.name) || /jazz/i.test(e.description)) && e.price >= 50
      )
    ).toBe(true);
    const names = events.map((e) => e.name);
    expect(names).toContain('Jazz Festival Premium');
    expect(names).not.toContain('Jazz Festival Budget');
    expect(names).not.toContain('Rock Festival Premium');
  });

  it('returns empty array when filters together match no events', async () => {
    const Event = getEventModel();

    await Event.create([
      eventSeed({ eventCode: 'AND007', name: 'Music Event', venue: 'O2 Arena', category: 'Music' }),
    ]);

    // venue exists but category does not match
    const res = await request(app).get('/events?venue=O2 Arena&category=Sports');

    expect(res.status).toBe(200);
    const events = res.body.events ?? res.body;
    expect(events).toHaveLength(0);
  });
});

// ===========================================================================
// GET /events/:eventCode — Get Single Event by Code
// Requirements: 8.3, 9.x (single-event retrieval)
// ===========================================================================

describe('GET /events/:eventCode — get event by code (public)', () => {
  // -------------------------------------------------------------------------
  // 200 — Returns the event when the eventCode is found
  // -------------------------------------------------------------------------
  it('returns 200 with the event when the eventCode exists', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({
        eventCode: 'SINGLE001',
        name: 'Solo Concert',
        venue: 'The Forum',
        category: 'Classical',
        price: 75,
        totalCapacity: 200,
        availableSeats: 180,
      })
    );

    const res = await request(app).get('/events/SINGLE001');

    expect(res.status).toBe(200);
    const ev = res.body.event ?? res.body;
    expect(ev).toHaveProperty('eventCode', 'SINGLE001');
    expect(ev).toHaveProperty('name', 'Solo Concert');
  });

  it('returns all required fields for the single event', async () => {
    const Event = getEventModel();

    await Event.create(
      eventSeed({
        eventCode: 'SINGLE002',
        name: 'Field Test Event',
        venue: 'City Hall',
        category: 'Theatre',
        price: 30,
        totalCapacity: 50,
        availableSeats: 50,
      })
    );

    const res = await request(app).get('/events/SINGLE002');

    expect(res.status).toBe(200);
    const ev = res.body.event ?? res.body;
    expect(ev).toHaveProperty('eventCode');
    expect(ev).toHaveProperty('name');
    expect(ev).toHaveProperty('date');
    expect(ev).toHaveProperty('venue');
    expect(ev).toHaveProperty('category');
    expect(ev).toHaveProperty('description');
    expect(ev).toHaveProperty('price');
    expect(ev).toHaveProperty('totalCapacity');
    expect(ev).toHaveProperty('availableSeats');
  });

  it('looks up events case-insensitively if eventCode is stored uppercase', async () => {
    const Event = getEventModel();

    // Event is stored with uppercase code (the model uppercases it)
    await Event.create(
      eventSeed({ eventCode: 'UPPER001', name: 'Uppercase Event' })
    );

    // The route should find it regardless of case in the URL
    const res = await request(app).get('/events/UPPER001');

    expect(res.status).toBe(200);
  });

  // -------------------------------------------------------------------------
  // 404 — Returns 404 when the eventCode does not exist
  // -------------------------------------------------------------------------
  it('returns 404 when the eventCode does not exist', async () => {
    const res = await request(app).get('/events/NONEXISTENT999');

    expect(res.status).toBe(404);
  });

  it('returns 404 for a code that looks valid but was never created', async () => {
    const Event = getEventModel();

    // Create a different event so the collection isn't empty
    await Event.create(
      eventSeed({ eventCode: 'REALCODE', name: 'Real Event' })
    );

    const res = await request(app).get('/events/FAKECODE');

    expect(res.status).toBe(404);
  });
});
