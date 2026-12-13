/**
 * Add-seats form.
 * Requirements: 6.1–6.4, 15.1
 *
 * Collects a seat increment for the given event and submits it through
 * PATCH /events/:eventCode/add-seats via the events API wrapper.
 * Zero, negative, and decimal increments are blocked client-side
 * (no API call); API errors render inline.
 */

import { useState } from 'react';
import { addSeats } from '../api/events.js';

function getApiErrorMessage(err) {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    'Adding seats failed. Please try again.'
  );
}

export default function AddSeatsForm({ event, onAdded, onCancel }) {
  const [seatsToAdd, setSeatsToAdd] = useState('1');
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(formEvent) {
    formEvent.preventDefault();
    setFormError(null);

    const parsed = Number(seatsToAdd);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setFormError('Seats to add must be a positive integer.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await addSeats(event.eventCode, parsed);
      if (onAdded) onAdded(updated);
    } catch (err) {
      setFormError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="add seats form" className="bg-white rounded-lg shadow p-4">
      <h2 className="text-lg font-semibold mb-1">Add Seats</h2>
      <p className="text-sm text-gray-600 mb-3">
        {event.name} — capacity {event.totalCapacity}, {event.availableSeats} available
      </p>

      <div className="mb-2">
        <label htmlFor="seats-to-add" className="block text-sm font-medium text-gray-700">
          Seats to add
        </label>
        <input
          id="seats-to-add"
          type="number"
          min="1"
          step="1"
          value={seatsToAdd}
          onChange={(e) => setSeatsToAdd(e.target.value)}
          className="mt-1 w-32 border border-gray-300 rounded px-2 py-1"
        />
      </div>

      {formError && (
        <p className="mb-2 text-sm text-red-600" role="alert">
          {formError}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white font-medium py-2 px-4 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          Add Seats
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
