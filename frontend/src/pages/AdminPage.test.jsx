/**
 * Admin event management dashboard tests.
 * Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4
 *
 * The events API wrapper module is mocked so no real network calls happen;
 * assertions run against getAllEvents()/deleteEvent() and the rendered event
 * rows (including past events) with their per-row management actions.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminPage from './AdminPage.jsx';
import {
  getAllEvents,
  createEvent,
  updateEvent,
  addSeats,
  deleteEvent,
} from '../api/events.js';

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

const EVENTS = [
  {
    eventCode: 'EVT001',
    name: 'Rock Night',
    date: '2030-05-01T19:00:00.000Z',
    venue: 'Main Arena',
    category: 'Music',
    description: 'A live rock show',
    price: 50,
    totalCapacity: 100,
    availableSeats: 80,
  },
  {
    eventCode: 'EVT002',
    name: 'Art Expo',
    date: '2030-06-10T10:00:00.000Z',
    venue: 'City Gallery',
    category: 'Art',
    description: 'Modern art exhibition',
    price: 20,
    totalCapacity: 200,
    availableSeats: 200,
  },
  {
    eventCode: 'EVTPAST',
    name: 'Old Gala',
    date: '2020-01-01T18:00:00.000Z',
    venue: 'Grand Hall',
    category: 'Gala',
    description: 'A past gala evening',
    price: 10,
    totalCapacity: 50,
    availableSeats: 0,
  },
];

function axiosError(status, message, details = null) {
  const err = new Error('Request failed');
  err.response = {
    status,
    data: { error: { code: 'EVENT_HAS_BOOKINGS', message, details } },
  };
  return err;
}

function renderAdminPage() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function rowFor(name) {
  return screen.getByRole('listitem', { name });
}

beforeEach(() => {
  vi.mocked(getAllEvents).mockReset();
  vi.mocked(createEvent).mockReset();
  vi.mocked(updateEvent).mockReset();
  vi.mocked(addSeats).mockReset();
  vi.mocked(deleteEvent).mockReset();
});

describe('AdminPage', () => {
  it('fetches all events on mount and renders them, including a past-dated event', async () => {
    vi.mocked(getAllEvents).mockResolvedValue(EVENTS);
    renderAdminPage();

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(getAllEvents).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Art Expo')).toBeInTheDocument();
    // Past events must appear in the admin listing (public listing excludes them)
    expect(screen.getByText('Old Gala')).toBeInTheDocument();
    expect(screen.getByText('2020-01-01')).toBeInTheDocument();
  });

  it('shows a Create Event control and per-row Edit, Add Seats, and Delete controls for every event', async () => {
    vi.mocked(getAllEvents).mockResolvedValue(EVENTS);
    renderAdminPage();

    await screen.findByText('Old Gala');

    expect(screen.getByRole('button', { name: 'Create Event' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /edit event/i })).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: /add seats/i })).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: /delete event/i })).toHaveLength(3);

    const pastRow = rowFor('Old Gala');
    expect(within(pastRow).getByRole('button', { name: /edit event/i })).toBeInTheDocument();
    expect(within(pastRow).getByRole('button', { name: /add seats/i })).toBeInTheDocument();
    expect(within(pastRow).getByRole('button', { name: /delete event/i })).toBeInTheDocument();
  });

  it('opens the create form and an edit form from the row actions', async () => {
    vi.mocked(getAllEvents).mockResolvedValue(EVENTS);
    renderAdminPage();
    const user = userEvent.setup();

    await screen.findByText('Old Gala');

    await user.click(screen.getByRole('button', { name: 'Create Event' }));
    expect(await screen.findByRole('heading', { name: /create event/i })).toBeInTheDocument();

    await user.click(within(rowFor('Rock Night')).getByRole('button', { name: /edit event/i }));
    expect(await screen.findByRole('heading', { name: /edit event/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/event code/i)).toHaveValue('EVT001');
  });

  it('renders the 409 confirmed-booking error inline and keeps the event listed', async () => {
    vi.mocked(getAllEvents).mockResolvedValue(EVENTS);
    vi.mocked(deleteEvent).mockRejectedValue(
      axiosError(409, 'Cannot delete event: 3 confirmed booking(s) exist', { bookingCount: 3 })
    );
    renderAdminPage();
    const user = userEvent.setup();

    await screen.findByText('Rock Night');
    await user.click(within(rowFor('Rock Night')).getByRole('button', { name: /delete event/i }));

    expect(await screen.findByText(/3 confirmed booking/)).toBeInTheDocument();
    // The event stays listed after the blocked deletion
    expect(rowFor('Rock Night')).toBeInTheDocument();
  });

  it('removes the event from the list after a successful deletion', async () => {
    vi.mocked(getAllEvents).mockResolvedValue(EVENTS);
    vi.mocked(deleteEvent).mockResolvedValue({ deleted: true });
    renderAdminPage();
    const user = userEvent.setup();

    await screen.findByText('Rock Night');
    await user.click(within(rowFor('Rock Night')).getByRole('button', { name: /delete event/i }));

    await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith('EVT001'));
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Rock Night' })).toBeNull());
    expect(screen.getByRole('listitem', { name: 'Art Expo' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Old Gala' })).toBeInTheDocument();
  });
});

