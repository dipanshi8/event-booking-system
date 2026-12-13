/**
 * Booking history page.
 * Requirements: 13.1–13.7, 14.1–14.3
 *
 * Fetches GET /bookings/my-bookings on mount and renders each booking from
 * its denormalized eventSnapshot (name, date, venue) plus quantity, total
 * price, and status. Only confirmed bookings for future events can be
 * cancelled; cancelling goes through a confirmation modal that calls
 * DELETE /bookings/:bookingId and refreshes the list on success. 409/400
 * errors from the API render inline.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteBooking, getMyBookings } from '../api/bookings.js';

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

function isFutureEvent(booking) {
  const date = booking?.eventSnapshot?.date;
  if (!date) return false;
  const when = new Date(date);
  return !Number.isNaN(when.getTime()) && when.getTime() > Date.now();
}

function canCancel(booking) {
  return booking?.status === 'confirmed' && isFutureEvent(booking);
}

function getApiErrorMessage(err) {
  return (
    err?.response?.data?.message ||
    err?.message ||
    'Cancellation failed. Please try again.'
  );
}

export default function BookingHistoryPage() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelError, setCancelError] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    try {
      setError(null);
      const list = await getMyBookings();
      setBookings(Array.isArray(list) ? list : []);
    } catch {
      setError('Failed to load your bookings. Please try again.');
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await deleteBooking(cancelTarget._id ?? cancelTarget.id);
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      setCancelError(getApiErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="text-2xl font-bold text-center py-8">My Bookings</h1>

      <div className="max-w-2xl mx-auto pb-10">
        {error && (
          <p className="text-center text-red-600" role="alert">
            {error}
          </p>
        )}

        {bookings !== null && bookings.length === 0 && !error && (
          <p className="text-center text-gray-600">You have no bookings yet.</p>
        )}

        <ul className="grid gap-4">
          {(bookings ?? []).map((booking) => (
            <li
              key={booking._id ?? booking.id}
              className="bg-white rounded-lg shadow p-4"
              data-booking-id={booking._id ?? booking.id}
            >
              <h2 className="text-lg font-semibold">{booking.eventSnapshot?.name}</h2>
              <div className="mt-1 text-sm text-gray-700">
                <p>{formatDate(booking.eventSnapshot?.date)}</p>
                <p>{booking.eventSnapshot?.venue}</p>
                <p>Quantity: {booking.quantity}</p>
                <p>Total price: ${booking.totalPrice}</p>
                <p>Status: {booking.status}</p>
              </div>
              {canCancel(booking) && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(booking)}
                  className="mt-3 bg-red-600 text-white font-medium py-1.5 px-3 rounded hover:bg-red-700"
                >
                  Cancel Booking
                </button>
              )}
            </li>
          ))}
        </ul>

        {cancelTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="cancel booking confirmation"
            className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="bg-white rounded-lg shadow p-6 max-w-sm w-full">
              <h3 className="text-lg font-semibold">Cancel this booking?</h3>
              <p className="mt-2 text-sm text-gray-600">
                Cancelling frees your seats for{' '}
                {cancelTarget.eventSnapshot?.name}. This cannot be undone.
              </p>
              {cancelError && (
                <p className="mt-3 text-sm text-red-600" role="alert">
                  {cancelError}
                </p>
              )}
              <div className="mt-4 flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCancelTarget(null);
                    setCancelError(null);
                  }}
                  className="bg-gray-200 text-gray-800 font-medium py-1.5 px-3 rounded hover:bg-gray-300"
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  disabled={cancelling}
                  className="bg-red-600 text-white font-medium py-1.5 px-3 rounded hover:bg-red-700 disabled:opacity-50"
                >
                  Confirm Cancellation
                </button>
              </div>
            </div>
          </div>
        )}

        <p className="mt-6 text-sm text-center">
          <Link to="/events" className="text-blue-600 underline">
            Browse events
          </Link>
        </p>
      </div>
    </div>
  );
}
