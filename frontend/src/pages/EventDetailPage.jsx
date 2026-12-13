/**
 * Event detail page.
 * Requirements: 8.3, 16.5
 *
 * Fetches GET /events/:eventCode using the route param and renders the event
 * details including availableSeats. A 404 renders a not-found message.
 * The Book button is a placeholder for the booking flow (task 13.1).
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getEvent } from '../api/events.js';

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

export default function EventDetailPage() {
  const { eventCode } = useParams();
  const [event, setEvent] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setEvent(null);
      setNotFound(false);
      setError(null);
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
            <button
              type="button"
              disabled={Number(event.availableSeats) <= 0}
              className="mt-4 bg-blue-600 text-white font-medium py-2 px-4 rounded hover:bg-blue-700 disabled:opacity-50"
            >
              Book Tickets
            </button>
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
