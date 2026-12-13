/**
 * Booking form and confirmation tests.
 * Requirements: 10.1–10.8, 12.1
 *
 * The bookings API wrapper module is mocked so no real network calls happen;
 * assertions run against createBooking({ eventCode, quantity }) and the
 * rendered confirmation view (eventSnapshot details).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import BookingForm from './BookingForm.jsx';
import BookingConfirmation from './BookingConfirmation.jsx';
import { createBooking } from '../api/bookings.js';

vi.mock('../api/bookings.js', () => ({
  createBooking: vi.fn(),
  deleteBooking: vi.fn(),
  getMyBookings: vi.fn(),
}));

// Typing-heavy interaction tests need more headroom than the 5s default.
vi.setConfig({ testTimeout: 20000 });

const EVENT = {
  eventCode: 'EVT001',
  name: 'Rock Night',
  price: 50,
  availableSeats: 80,
};

const BOOKING = {
  _id: 'b1',
  eventCode: 'EVT001',
  quantity: 2,
  totalPrice: 100,
  status: 'confirmed',
  eventSnapshot: {
    name: 'Rock Night',
    date: '2030-05-01T19:00:00.000Z',
    venue: 'Main Arena',
    category: 'Music',
    price: 50,
  },
};

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { message } };
  return err;
}

/**
 * Mirrors how EventDetailPage hosts the form: the confirmation view replaces
 * the form once a booking comes back from the API.
 */
function BookingFlow() {
  const [booking, setBooking] = useState(null);
  if (booking) return <BookingConfirmation booking={booking} />;
  return <BookingForm event={EVENT} onBooked={setBooking} />;
}

function renderFlow() {
  return render(<BookingFlow />);
}

async function submitWithQuantity(rawQuantity) {
  const user = userEvent.setup();
  await user.clear(screen.getByLabelText(/quantity/i));
  await user.type(screen.getByLabelText(/quantity/i), rawQuantity);
  await user.click(screen.getByRole('button', { name: /book tickets/i }));
  return user;
}

beforeEach(() => {
  vi.mocked(createBooking).mockReset();
});

describe('BookingForm', () => {
  it('submits createBooking with the event code and the entered quantity', async () => {
    vi.mocked(createBooking).mockResolvedValue(BOOKING);
    renderFlow();

    await submitWithQuantity('2');

    await waitFor(() =>
      expect(createBooking).toHaveBeenCalledWith({
        eventCode: 'EVT001',
        quantity: 2,
      })
    );
  });

  it('blocks a quantity of 0 client-side without calling the API', async () => {
    renderFlow();

    await submitWithQuantity('0');

    expect(await screen.findByText(/positive integer/i)).toBeInTheDocument();
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('blocks a negative quantity client-side without calling the API', async () => {
    renderFlow();

    await submitWithQuantity('-1');

    expect(await screen.findByText(/positive integer/i)).toBeInTheDocument();
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('renders the 409 insufficient-seats message inline', async () => {
    vi.mocked(createBooking).mockRejectedValue(
      axiosError(409, 'Insufficient seats: 80 available, 200 requested')
    );
    renderFlow();

    await submitWithQuantity('2');

    expect(
      await screen.findByText(/Insufficient seats: 80 available, 200 requested/)
    ).toBeInTheDocument();
  });

  it('renders the 409 duplicate-request message inline', async () => {
    vi.mocked(createBooking).mockRejectedValue(
      axiosError(409, 'Duplicate booking request detected. Please wait before retrying.')
    );
    renderFlow();

    await submitWithQuantity('2');

    expect(
      await screen.findByText(/Duplicate booking request detected/)
    ).toBeInTheDocument();
  });

  it('renders the confirmation view with eventSnapshot details after success', async () => {
    vi.mocked(createBooking).mockResolvedValue(BOOKING);
    renderFlow();

    await submitWithQuantity('2');

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/Rock Night/)).toBeInTheDocument();
    expect(screen.getByText(/2030-05-01/)).toBeInTheDocument();
    expect(screen.getByText(/Main Arena/)).toBeInTheDocument();
    expect(screen.getByText(/\$50/)).toBeInTheDocument();
    expect(screen.getByText(/quantity: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/\$100/)).toBeInTheDocument();
  });
});
