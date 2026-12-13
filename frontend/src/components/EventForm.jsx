/**
 * Shared create/edit event form.
 * Requirements: 4.1–4.7, 5.1–5.6, 15.1
 *
 * Create mode (no `event` prop) submits POST /events via createEvent with all
 * required fields plus the optional description. Edit mode pre-populates every
 * field from the provided event and submits PUT /events/:eventCode via
 * updateEvent(eventCode, changes). Field-level rules are validated
 * client-side (no API call) and API errors render inline.
 */

import { useState } from 'react';
import { createEvent, updateEvent } from '../api/events.js';

function getApiErrorMessage(err) {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    'Saving the event failed. Please try again.'
  );
}

function toDateInputValue(date) {
  try {
    const iso = new Date(date).toISOString();
    return iso.slice(0, 16);
  } catch {
    return '';
  }
}

export default function EventForm({ event, onSaved, onCancel }) {
  const isEdit = Boolean(event);

  const [eventCode, setEventCode] = useState(event?.eventCode ?? '');
  const [name, setName] = useState(event?.name ?? '');
  const [date, setDate] = useState(event ? toDateInputValue(event.date) : '');
  const [venue, setVenue] = useState(event?.venue ?? '');
  const [category, setCategory] = useState(event?.category ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [price, setPrice] = useState(event?.price != null ? String(event.price) : '');
  const [totalCapacity, setTotalCapacity] = useState(
    event?.totalCapacity != null ? String(event.totalCapacity) : ''
  );

  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(formEvent) {
    formEvent.preventDefault();
    setFormError(null);

    // --- Client-side field validation (Requirement 15.1, no API call) ---
    if (!eventCode || !name || !date || !venue || !category) {
      setFormError('Event code, name, date, venue, and category are required.');
      return;
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError('Price must be a number of at least 0.');
      return;
    }

    const parsedCapacity = Number(totalCapacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setFormError('Total capacity must be a positive integer.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        const changes = {
          eventCode,
          name,
          date,
          venue,
          category,
          description,
          price: parsedPrice,
          totalCapacity: parsedCapacity,
        };
        const updated = await updateEvent(event.eventCode, changes);
        if (onSaved) onSaved(updated);
      } else {
        const created = await createEvent({
          eventCode,
          name,
          date,
          venue,
          category,
          description,
          price: parsedPrice,
          totalCapacity: parsedCapacity,
        });
        if (onSaved) onSaved(created);
      }
    } catch (err) {
      setFormError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="event form" className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-semibold mb-3">{isEdit ? 'Edit Event' : 'Create Event'}</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="event-code" className="block text-sm font-medium text-gray-700">
            Event code
          </label>
          <input
            id="event-code"
            type="text"
            value={eventCode}
            onChange={(e) => setEventCode(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-name" className="block text-sm font-medium text-gray-700">
            Name
          </label>
          <input
            id="event-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-date" className="block text-sm font-medium text-gray-700">
            Date
          </label>
          <input
            id="event-date"
            type="text"
            placeholder="YYYY-MM-DDTHH:mm"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-venue" className="block text-sm font-medium text-gray-700">
            Venue
          </label>
          <input
            id="event-venue"
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-category" className="block text-sm font-medium text-gray-700">
            Category
          </label>
          <input
            id="event-category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-price" className="block text-sm font-medium text-gray-700">
            Price
          </label>
          <input
            id="event-price"
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="event-capacity" className="block text-sm font-medium text-gray-700">
            Total capacity
          </label>
          <input
            id="event-capacity"
            type="number"
            min="1"
            step="1"
            value={totalCapacity}
            onChange={(e) => setTotalCapacity(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="event-description" className="block text-sm font-medium text-gray-700">
            Description (optional)
          </label>
          <textarea
            id="event-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
            rows={2}
          />
        </div>
      </div>

      {formError && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {formError}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white font-medium py-2 px-4 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          Save Event
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="bg-gray-200 text-gray-800 font-medium py-2 px-4 rounded hover:bg-gray-300"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
