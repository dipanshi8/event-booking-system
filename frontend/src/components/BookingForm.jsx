/**
 * Booking form.
 * Requirements: 10.1–10.8, 12.1, 15.1
 *
 * Collects a ticket quantity for the given event and submits it through
 * POST /bookings via the bookings API wrapper. Non-positive quantities are
 * blocked client-side (no API call); 409 insufficient-seats and duplicate
 * request errors render inline.
 */

import { useState } from 'react';
import { createBooking } from '../api/bookings.js';

function getApiErrorMessage(err) {
  return err?.response?.data?.message || err?.message || 'Booking failed. Please try again.';
}

export default function BookingForm({ event, onBooked }) {
  const [quantity, setQuantity] = useState('1');
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(formEvent) {
    formEvent.preventDefault();
    setFormError(null);

    const parsed = Number(quantity);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setFormError('Quantity must be a positive integer.');
      return;
    }

    setSubmitting(true);
    try {
      const booking = await createBooking({
        eventCode: event.eventCode,
        quantity: parsed,
      });
      if (onBooked) onBooked(booking);
    } catch (err) {
      setFormError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4" aria-label="booking form">
      <div className="mb-2">
        <label htmlFor="booking-quantity" className="block text-sm font-medium text-gray-700">
          Quantity
        </label>
        <input
          id="booking-quantity"
          name="quantity"
          type="number"
          min="1"
          step="1"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="mt-1 w-24 border border-gray-300 rounded px-2 py-1"
        />
      </div>
      {formError && (
        <p className="mb-2 text-sm text-red-600" role="alert">
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting}
        className="bg-blue-600 text-white font-medium py-2 px-4 rounded hover:bg-blue-700 disabled:opacity-50"
      >
        Book Tickets
      </button>
    </form>
  );
}
