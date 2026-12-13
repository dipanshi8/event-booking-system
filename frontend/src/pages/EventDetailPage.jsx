/**
 * Event detail page.
 * Requirements: 8.3, 10.1–10.8, 12.1, 16.5
 *
 * Fetches GET /events/:eventCode using the route param and renders the event
 * details including availableSeats; a 404 renders a not-found message.
 * Authenticated users get the real booking flow (BookingForm), which is
 * replaced by the BookingConfirmation view after a successful POST /bookings.
 * Unauthenticated visitors see a sign-in prompt instead of the form.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getEvent } from '../api/events.js';
import { useAuth } from '../context/AuthContext.jsx';
import BookingForm from '../components/BookingForm.jsx';
import BookingConfirmation from '../components/BookingConfirmation.jsx';

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

export default function EventDetailPage() {
  const { eventCode } = useParams();
  const { isAuthenticated } = useAuth();
  const [event, setEvent] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [booking, setBooking] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setEvent(null);
      setNotFound(false);
      setError(null);
      setBooking(null);
      try {
        const data = await getEvent(eventCode);
        if (cancelled) return;
        setEvent(data?.event ?? data);
      } catch (err) {
        if (cancelled) return;
        if (err?.response?.status === 404) {
          setNotFound(true);
        } else {
          setError('Failed to load event details. Please try again.');
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [eventCode]);

  const seatsAvailable = Number(event?.availableSeats) > 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="text-2xl font-bold text-center py-8">Event Details</h1>

      <div className="max-w-2xl mx-auto bg-white rounded-lg shadow p-6">
        {notFound && (
          <p className="text-center text-gray-700" role="alert">
            Event not found.
          </p>
        )}
        {error && (
          <p className="text-center text-red-600" role="alert">
            {error}
          </p>
        )}
        {event && (
          <div>
            <h2 className="text-xl font-semibold">{event.name}</h2>
            <div className="mt-2 text-gray-700">
              <p>Date: {formatDate(event.date)}</p>
              <p>Venue: {event.venue}</p>
              <p>Category: {event.category}</p>
              <p>Price: ${event.price}</p>
              <p>Available seats: {event.availableSeats}</p>
              {event.description && <p className="mt-2">{event.description}</p>}
            </div>

            {booking ? (
              <BookingConfirmation booking={booking} />
            ) : !isAuthenticated ? (
              <p className="mt-4 text-sm text-gray-600">
                <Link to="/login" className="text-blue-600 underline">
                  Sign in to book
                </Link>{' '}
                tickets for this event.
              </p>
            ) : seatsAvailable ? (
              <BookingForm event={event} onBooked={setBooking} />
            ) : (
              <p className="mt-4 text-sm text-gray-600">Sold out.</p>
            )}
          </div>
        )}
        <p className="mt-4 text-sm">
          <Link to="/events" className="text-blue-600 underline">
            Back to events
          </Link>
        </p>
      </div>
    </div>
  );
}
