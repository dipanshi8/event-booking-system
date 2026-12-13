/**
 * Events API wrappers.
 * Requirements: 8.1–8.3, 9.1–9.8
 *
 * Thin functions over the shared axios client; each returns the response body.
 * Query-parameter mapping mirrors the backend GET /events contract:
 * search, venue, category, startDate, endDate, minPrice, maxPrice.
 */

import client from './client.js';

function toNumberOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * GET /events with optional filters.
 * Filters: { search, venue, category, startDate, endDate, minPrice, maxPrice }
 * Only provided (non-empty) filters are sent as query parameters.
 */
export function getEvents(filters = {}) {
  const params = {};

  const { search, venue, category, startDate, endDate, minPrice, maxPrice } = filters;

  if (search) params.search = search;
  if (venue) params.venue = venue;
  if (category) params.category = category;
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;

  const min = toNumberOrNull(minPrice);
  if (min !== null) params.minPrice = min;
  const max = toNumberOrNull(maxPrice);
  if (max !== null) params.maxPrice = max;

  return client.get('/events', { params }).then((response) => response.data);
}

/**
 * GET /events/:eventCode
 * Resolves with the event document; rejects with a 404 axios-style error if missing.
 */
export function getEvent(eventCode) {
  return client
    .get(`/events/${encodeURIComponent(eventCode)}`)
    .then((response) => response.data);
}

/**
 * GET /events?includePast=1 — admin listing of ALL events, past included.
 * The backend enforces admin-only access for includePast requests; resolves
 * with the full event list or rejects with a 401/403 axios-style error.
 */
export function getAllEvents() {
  return client
    .get('/events', { params: { includePast: 1 } })
    .then((response) => {
      const body = response.data;
      if (Array.isArray(body)) return body;
      return body?.events ?? [];
    });
}

/**
 * POST /events (admin only).
 * Resolves with the created event (availableSeats initialized server-side);
 * rejects with a 400/401/403/409 axios-style error otherwise.
 */
export function createEvent(data) {
  return client.post('/events', data).then((response) => response.data);
}

/**
 * PUT /events/:eventCode (admin only).
 * Resolves with the updated event; rejects with a 400/401/403/404/409
 * axios-style error otherwise.
 */
export function updateEvent(eventCode, data) {
  return client
    .put(`/events/${encodeURIComponent(eventCode)}`, data)
    .then((response) => response.data);
}

/**
 * PATCH /events/:eventCode/add-seats (admin only).
 * Resolves with the updated event (both seat counters incremented);
 * rejects with a 400/401/403/404 axios-style error otherwise.
 */
export function addSeats(eventCode, seatsToAdd) {
  return client
    .patch(`/events/${encodeURIComponent(eventCode)}/add-seats`, { seatsToAdd })
    .then((response) => response.data);
}

/**
 * DELETE /events/:eventCode (admin only).
 * Resolves with { deleted: true }; rejects with a 401/403/404 error, or a
 * 409 carrying the confirmed-booking count when bookings still exist.
 */
export function deleteEvent(eventCode) {
  return client
    .delete(`/events/${encodeURIComponent(eventCode)}`)
    .then((response) => response.data);
}
