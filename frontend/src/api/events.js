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
