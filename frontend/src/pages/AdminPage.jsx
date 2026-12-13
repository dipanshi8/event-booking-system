/**
 * Admin event management dashboard.
 * Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4
 *
 * Lists ALL events (past included) via the admin includePast listing, with a
 * Create Event section and per-event Edit, Add Seats, and Delete actions.
 * Deletion failures (e.g. 409 with a confirmed-booking count) render inline
 * next to the affected row while the event stays listed; successful deletions
 * remove the event from the list.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  getAllEvents,
  deleteEvent,
} from '../api/events.js';
import EventForm from '../components/EventForm.jsx';
import AddSeatsForm from '../components/AddSeatsForm.jsx';

function getApiErrorMessage(err) {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    'The request failed. Please try again.'
  );
}

function getApiErrorDetails(err) {
  return err?.response?.data?.error?.details ?? null;
}

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

export default function AdminPage() {
  const [events, setEvents] = useState(null);
  const [listError, setListError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [activeForm, setActiveForm] = useState(null);

  const fetchEvents = useCallback(async () => {
    try {
      setListError(null);
      const data = await getAllEvents();
      setEvents(Array.isArray(data) ? data : []);
    } catch {
      setListError('Failed to load events. Please try again.');
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  function closeForm() {
    setActiveForm(null);
  }

  async function handleSaved() {
    setActiveForm(null);
    await fetchEvents();
  }

  async function handleDelete(event) {
    setActionError(null);
    try {
      await deleteEvent(event.eventCode);
      setEvents((prev) => (prev ?? []).filter((e) => e.eventCode !== event.eventCode));
    } catch (err) {
      let message = getApiErrorMessage(err);
      const details = getApiErrorDetails(err);
      const bookingCount = details?.bookingCount;
      if (bookingCount != null && !message.includes(String(bookingCount))) {
        message = `${message} (${bookingCount} confirmed booking(s))`;
      }
      setActionError({ eventCode: event.eventCode, message });
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="text-2xl font-bold text-center py-8">Admin Dashboard</h1>

      <div className="max-w-4xl mx-auto mb-6">
        <button
          type="button"
          onClick={() => setActiveForm(activeForm?.type === 'create' ? null : { type: 'create' })}
          className="bg-blue-600 text-white font-medium py-2 px-4 rounded hover:bg-blue-700"
        >
          Create Event
        </button>
      </div>

      {activeForm?.type === 'create' && (
        <div className="max-w-4xl mx-auto mb-6">
          <EventForm onSaved={handleSaved} onCancel={closeForm} />
        </div>
      )}

      {activeForm?.type === 'edit' && (
        <div className="max-w-4xl mx-auto mb-6">
          <EventForm event={activeForm.event} onSaved={handleSaved} onCancel={closeForm} />
        </div>
      )}

      {activeForm?.type === 'addSeats' && (
        <div className="max-w-4xl mx-auto mb-6">
          <AddSeatsForm event={activeForm.event} onSaved={handleSaved} onCancel={closeForm} />
        </div>
      )}

      {listError && (
        <p className="max-w-4xl mx-auto text-center text-red-600" role="alert">
          {listError}
        </p>
      )}

      {events !== null && events.length === 0 && !listError && (
        <p className="max-w-4xl mx-auto text-center text-gray-600">No events yet.</p>
      )}

      <ul className="max-w-4xl mx-auto grid gap-4 pb-10">
        {(events ?? []).map((event) => (
          <li
            key={event.eventCode}
            aria-label={event.name}
            className="bg-white rounded-lg shadow p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="text-sm text-gray-700">
                <h2 className="text-lg font-semibold text-gray-900">{event.name}</h2>
                <p>{event.eventCode}</p>
                <p>{formatDate(event.date)}</p>
                <p>{event.venue}</p>
                <p>{event.category}</p>
                <p className="font-medium">${event.price}</p>
                <p>
                  Capacity: {event.totalCapacity} — Available: {event.availableSeats}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveForm({ type: 'edit', event })}
                  className="bg-blue-600 text-white text-sm font-medium py-1.5 px-3 rounded hover:bg-blue-700"
                >
                  Edit Event
                </button>
                <button
                  type="button"
                  onClick={() => setActiveForm({ type: 'addSeats', event })}
                  className="bg-green-600 text-white text-sm font-medium py-1.5 px-3 rounded hover:bg-green-700"
                >
                  Add Seats
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(event)}
                  className="bg-red-600 text-white text-sm font-medium py-1.5 px-3 rounded hover:bg-red-700"
                >
                  Delete Event
                </button>
              </div>
            </div>

            {actionError?.eventCode === event.eventCode && (
              <p className="mt-2 text-sm text-red-600" role="alert">
                {actionError.message}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
