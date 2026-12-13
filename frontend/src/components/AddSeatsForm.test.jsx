/**
 * Add-seats form tests.
 * Requirements: 6.1–6.4, 15.1
 *
 * The events API wrapper module is mocked so no real network calls happen;
 * assertions run against addSeats(eventCode, seatsToAdd), client-side
 * validation of the seat increment, and inline API error rendering.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddSeatsForm from './AddSeatsForm.jsx';
import { addSeats } from '../api/events.js';

vi.mock('../api/events.js', () => ({
  getEvents: vi.fn(),
  getEvent: vi.fn(),
  getAllEvents: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  addSeats: vi.fn(),
  deleteEvent: vi.fn(),
}));

// Typing-heavy interaction tests need more headroom than the 5s default.
vi.setConfig({ testTimeout: 20000 });

const EVENT = {
  eventCode: 'EVT001',
  name: 'Rock Night',
  totalCapacity: 100,
  availableSeats: 80,
};

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { error: { message } } };
  return err;
}

async function submitSeats(rawSeats) {
  const user = userEvent.setup();
  await user.clear(screen.getByLabelText(/seats to add/i));
  await user.type(screen.getByLabelText(/seats to add/i), rawSeats);
  await user.click(screen.getByRole('button', { name: /add seats/i }));
  return user;
}

beforeEach(() => {
  vi.mocked(addSeats).mockReset();
});

describe('AddSeatsForm', () => {
  it('submits addSeats with the event code and a positive integer seat increment', async () => {
    vi.mocked(addSeats).mockResolvedValue({ eventCode: 'EVT001', totalCapacity: 105 });
    render(<AddSeatsForm event={EVENT} onAdded={vi.fn()} onCancel={vi.fn()} />);

    await submitSeats('5');

    await waitFor(() => expect(addSeats).toHaveBeenCalledTimes(1));
    expect(addSeats).toHaveBeenCalledWith('EVT001', 5);
  });

  it('blocks a seat increment of 0 client-side without calling the API', async () => {
    render(<AddSeatsForm event={EVENT} onAdded={vi.fn()} onCancel={vi.fn()} />);

    await submitSeats('0');

    expect(await screen.findByText(/positive integer/i)).toBeInTheDocument();
    expect(addSeats).not.toHaveBeenCalled();
  });

  it('blocks a negative seat increment client-side without calling the API', async () => {
    render(<AddSeatsForm event={EVENT} onAdded={vi.fn()} onCancel={vi.fn()} />);

    await submitSeats('-1');

    expect(await screen.findByText(/positive integer/i)).toBeInTheDocument();
    expect(addSeats).not.toHaveBeenCalled();
  });

  it('blocks a decimal seat increment client-side without calling the API', async () => {
    render(<AddSeatsForm event={EVENT} onAdded={vi.fn()} onCancel={vi.fn()} />);

    await submitSeats('2.5');

    expect(await screen.findByText(/positive integer/i)).toBeInTheDocument();
    expect(addSeats).not.toHaveBeenCalled();
  });

  it('renders a 400 API error inline', async () => {
    vi.mocked(addSeats).mockRejectedValue(
      axiosError(400, 'seatsToAdd must be a positive integer')
    );
    render(<AddSeatsForm event={EVENT} onAdded={vi.fn()} onCancel={vi.fn()} />);

    await submitSeats('5');

    expect(await screen.findByText(/seatsToAdd must be a positive integer/)).toBeInTheDocument();
  });
});

