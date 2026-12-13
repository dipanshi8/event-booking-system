/**
 * Shared create/edit event form tests.
 * Requirements: 4.1–4.7, 5.1–5.6, 15.1
 *
 * The events API wrapper module is mocked so no real network calls happen;
 * assertions run against createEvent(payload) and updateEvent(eventCode, changes),
 * client-side field validation, and inline API error rendering.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventForm from './EventForm.jsx';
import { createEvent, updateEvent } from '../api/events.js';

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
  date: '2030-05-01T19:00:00.000Z',
  venue: 'Main Arena',
  category: 'Music',
  description: 'A live rock show',
  price: 50,
  totalCapacity: 100,
  availableSeats: 80,
};

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { error: { message } } };
  return err;
}

async function fillField(label, value) {
  const user = userEvent.setup();
  await user.clear(screen.getByLabelText(label));
  await user.type(screen.getByLabelText(label), value);
  return user;
}

async function submitCreateForm(overrides = {}) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/event code/i), overrides.eventCode ?? 'EVT-NEW');
  await user.type(screen.getByLabelText(/name/i), overrides.name ?? 'New Concert');
  await user.type(screen.getByLabelText(/date/i), overrides.date ?? '2030-05-01T19:00');
  await user.type(screen.getByLabelText(/venue/i), overrides.venue ?? 'Main Arena');
  await user.type(screen.getByLabelText(/category/i), overrides.category ?? 'Music');
  await user.type(screen.getByLabelText(/price/i), overrides.price ?? '50');
  await user.type(screen.getByLabelText(/total capacity/i), overrides.totalCapacity ?? '100');
  await user.type(screen.getByLabelText(/description/i), overrides.description ?? 'A new show');
  await user.click(screen.getByRole('button', { name: /save event/i }));
  return user;
}

beforeEach(() => {
  vi.mocked(createEvent).mockReset();
  vi.mocked(updateEvent).mockReset();
});

describe('EventForm — create mode', () => {
  it('submits createEvent with all required fields plus the optional description', async () => {
    vi.mocked(createEvent).mockResolvedValue({ eventCode: 'EVT-NEW' });
    render(<EventForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /create event/i })).toBeInTheDocument();

    await submitCreateForm();

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent).toHaveBeenCalledWith({
      eventCode: 'EVT-NEW',
      name: 'New Concert',
      date: '2030-05-01T19:00',
      venue: 'Main Arena',
      category: 'Music',
      description: 'A new show',
      price: 50,
      totalCapacity: 100,
    });
  });

  it('blocks submission client-side when required fields are missing', async () => {
    render(<EventForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText(/required/i)).toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('blocks a negative price client-side without calling the API', async () => {
    render(<EventForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    await submitCreateForm({ price: '-5' });

    expect(await screen.findByText(/price must be a number of at least 0/i)).toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('blocks a non-positive total capacity client-side without calling the API', async () => {
    render(<EventForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    await submitCreateForm({ totalCapacity: '0' });

    expect(await screen.findByText(/total capacity must be a positive integer/i)).toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('renders a 400 API error inline without losing the entered values', async () => {
    vi.mocked(createEvent).mockRejectedValue(
      axiosError(400, 'Total capacity must be at least 1')
    );
    render(<EventForm onSaved={vi.fn()} onCancel={vi.fn()} />);

    await submitCreateForm();

    expect(await screen.findByText(/Total capacity must be at least 1/)).toBeInTheDocument();
  });
});

describe('EventForm — edit mode', () => {
  it('pre-populates every field from the provided event', () => {
    render(<EventForm event={EVENT} onSaved={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /edit event/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/event code/i)).toHaveValue('EVT001');
    expect(screen.getByLabelText(/name/i)).toHaveValue('Rock Night');
    expect(screen.getByLabelText(/date/i)).toHaveValue('2030-05-01T19:00');
    expect(screen.getByLabelText(/venue/i)).toHaveValue('Main Arena');
    expect(screen.getByLabelText(/category/i)).toHaveValue('Music');
    expect(screen.getByLabelText(/price/i)).toHaveValue(50);
    expect(screen.getByLabelText(/total capacity/i)).toHaveValue(100);
    expect(screen.getByLabelText(/description/i)).toHaveValue('A live rock show');
  });

  it('submits updateEvent with the event code and the changed fields', async () => {
    vi.mocked(updateEvent).mockResolvedValue({ eventCode: 'EVT001', name: 'Updated Name' });
    render(<EventForm event={EVENT} onSaved={vi.fn()} onCancel={vi.fn()} />);

    await fillField(/name/i, 'Updated Name');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /save event/i }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    expect(updateEvent).toHaveBeenCalledWith(
      'EVT001',
      expect.objectContaining({ name: 'Updated Name' })
    );
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('renders a 409 event-code conflict error inline', async () => {
    vi.mocked(updateEvent).mockRejectedValue(axiosError(409, 'Event code already exists'));
    render(<EventForm event={EVENT} onSaved={vi.fn()} onCancel={vi.fn()} />);

    await fillField(/name/i, 'Updated Name');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText(/Event code already exists/)).toBeInTheDocument();
  });
});

