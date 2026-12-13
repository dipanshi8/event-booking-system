/**
 * Booking history and cancellation tests.
 * Requirements: 13.1–13.7, 14.1–14.3
 *
 * The bookings API wrapper module is mocked so no real network calls happen;
 * assertions run against getMyBookings()/deleteBooking() and the rendered
 * history cards (eventSnapshot details) and cancel confirmation modal.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import BookingHistoryPage from './BookingHistoryPage.jsx';
import { getMyBookings, deleteBooking } from '../api/bookings.js';

vi.mock('../api/bookings.js', () => ({
  createBooking: vi.fn(),
  deleteBooking: vi.fn(),
  getMyBookings: vi.fn(),
}));

// Typing-heavy interaction tests need more headroom than the 5s default.
vi.setConfig({ testTimeout: 20000 });

const FUTURE_DATE = '2030-06-01T18:00:00.000Z';
const PAST_DATE = '2020-01-01T18:00:00.000Z';

function booking(id, name, date, quantity, totalPrice, status) {
  return {
    _id: id,
    eventCode: 'EVT001',
    quantity,
    totalPrice,
    status,
    bookingTimestamp: '2030-01-01T10:00:00.000Z',
    eventSnapshot: {
      name,
      date,
      venue: 'Main Arena',
      category: 'Music',
      price: 50,
    },
  };
}

const BOOKINGS = [
  booking('b1', 'Rock Night', FUTURE_DATE, 2, 100, 'confirmed'),
  booking('b2', 'Old Gala', PAST_DATE, 1, 20, 'confirmed'),
  booking('b3', 'Jazz Fest', FUTURE_DATE, 3, 60, 'cancelled'),
];

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { message } };
  return err;
}

function renderHistoryPage() {
  return render(
    <MemoryRouter initialEntries={['/bookings']}>
      <Routes>
        <Route path="/bookings" element={<BookingHistoryPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.mocked(getMyBookings).mockReset();
  vi.mocked(deleteBooking).mockReset();
});

describe('BookingHistoryPage', () => {
  it('fetches my bookings on mount and renders each booking’s snapshot details, quantity, total price, and status', async () => {
    vi.mocked(getMyBookings).mockResolvedValue(BOOKINGS);
    renderHistoryPage();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(getMyBookings).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('2030-06-01').length).toBeGreaterThan(0);
    expect(screen.getByText(/quantity: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/\$100/)).toBeInTheDocument();
    expect(screen.getAllByText(/status: confirmed/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Old Gala')).toBeInTheDocument();
    expect(screen.getByText(/status: cancelled/i)).toBeInTheDocument();
  });

  it('shows a cancel control only for confirmed bookings of future events', async () => {
    vi.mocked(getMyBookings).mockResolvedValue(BOOKINGS);
    renderHistoryPage();

    await screen.findByText('Rock Night');
    const cancelButtons = screen.queryAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);
  });

  it('renders an empty state when the user has no bookings', async () => {
    vi.mocked(getMyBookings).mockResolvedValue([]);
    renderHistoryPage();

    expect(await screen.findByText(/no bookings/i)).toBeInTheDocument();
  });
});

describe('cancellation flow', () => {
  it('asks for confirmation, calls deleteBooking with the booking id, and refreshes the list', async () => {
    vi.mocked(getMyBookings).mockResolvedValue(BOOKINGS);
    vi.mocked(deleteBooking).mockResolvedValue({ status: 'cancelled' });
    renderHistoryPage();

    const user = userEvent.setup();
    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));

    expect(await screen.findByText(/cancel this booking\?/i)).toBeInTheDocument();
    expect(deleteBooking).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() => expect(deleteBooking).toHaveBeenCalledWith('b1'));
    await waitFor(() => expect(getMyBookings).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/cancel this booking\?/i)).not.toBeInTheDocument();
  });

  it('renders the 409 already-cancelled error inline', async () => {
    vi.mocked(getMyBookings).mockResolvedValue(BOOKINGS);
    vi.mocked(deleteBooking).mockRejectedValue(
      axiosError(409, 'Booking is already cancelled')
    );
    renderHistoryPage();

    const user = userEvent.setup();
    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByText(/Booking is already cancelled/)).toBeInTheDocument();
  });

  it('renders the 400 past-event error inline', async () => {
    vi.mocked(getMyBookings).mockResolvedValue(BOOKINGS);
    vi.mocked(deleteBooking).mockRejectedValue(
      axiosError(400, 'Event has already taken place')
    );
    renderHistoryPage();

    const user = userEvent.setup();
    await screen.findByText('Rock Night');
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByText(/Event has already taken place/)).toBeInTheDocument();
  });
});
