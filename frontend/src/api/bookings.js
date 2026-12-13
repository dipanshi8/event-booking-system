/**
 * Bookings API wrappers.
 * Requirements: 10.1–10.8, 12.1, 13.1–13.7, 14.1–14.3
 *
 * Thin functions over the shared axios client; each returns the response body.
 * The backend returns booking documents (or a plain bookings array for the
 * history endpoint); wrappers unwrap defensively for both shapes.
 */

import client from './client.js';

/**
 * POST /bookings with { eventCode, quantity }.
 * Resolves with the created booking (status 'confirmed', eventSnapshot).
 * Rejects with a 400/404/409 axios-style error otherwise.
 */
export function createBooking(data) {
  return client.post('/bookings', data).then((response) => {
    const body = response.data;
    return body?.booking ?? body;
  });
}

/**
 * DELETE /bookings/:bookingId
 * Resolves with the cancelled booking; rejects with a 400/403/404/409
 * axios-style error otherwise.
 */
export function deleteBooking(bookingId) {
  return client
    .delete(`/bookings/${encodeURIComponent(bookingId)}`)
    .then((response) => {
      const body = response.data;
      return body?.booking ?? body;
    });
}

/**
 * GET /bookings/my-bookings
 * Resolves with the requesting user's bookings (newest first), each carrying
 * its denormalized eventSnapshot. Rejects with a 401 axios-style error
 * without a valid JWT.
 */
export function getMyBookings() {
  return client.get('/bookings/my-bookings').then((response) => {
    const body = response.data;
    if (Array.isArray(body)) return body;
    return body?.bookings ?? [];
  });
}
