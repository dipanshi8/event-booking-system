/**
 * Events listing page tests.
 * Requirements: 8.1–8.3, 9.1–9.8
 *
 * The shared axios client module is mocked so no real network calls happen;
 * assertions run against the outgoing GET /events request and its query params.
 * The page renders whatever the (backend-filtered) response returns.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import EventsPage from './EventsPage.jsx';
import EventDetailPage from './EventDetailPage.jsx';

vi.mock('../api/client.js', () => ({
  TOKEN_STORAGE_KEY: 'auth_token',
  USER_STORAGE_KEY: 'auth_user',
  default: { post: vi.fn(), get: vi.fn() },
}));

import client from '../api/client.js';

const getMock = client.get;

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
];

function renderEventsPage() {
  return render(
    <MemoryRouter initialEntries={['/events']}>
      <Routes>
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:eventCode" element={<EventDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  getMock.mockReset();
});

describe('EventsPage', () => {
  it('fetches GET /events on mount and renders upcoming events from the response', async () => {
    getMock.mockResolvedValue({ status: 200, data: EVENTS });
    renderEventsPage();

    await screen.findByText('Rock Night');
    expect(getMock).toHaveBeenCalled();
    expect(getMock.mock.calls[0][0]).toBe('/events');
    expect(screen.getByText('Main Arena')).toBeInTheDocument();
    expect(screen.getByText('2030-05-01')).toBeInTheDocument();
    expect(screen.getByText('$50')).toBeInTheDocument();
    expect(screen.getByText('Art Expo')).toBeInTheDocument();
    expect(screen.getByText('City Gallery')).toBeInTheDocument();
    expect(screen.getByText('$20')).toBeInTheDocument();
  });

  it('renders an empty-state message when the response contains no events', async () => {
    getMock.mockResolvedValue({ status: 200, data: [] });
    renderEventsPage();

    expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
  });

  it('maps filter inputs to query parameters and re-fetches on submit', async () => {
    getMock.mockResolvedValue({ status: 200, data: EVENTS });
    renderEventsPage();
    await screen.findByText('Rock Night');
    expect(getMock).toHaveBeenCalledTimes(1);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/search/i), 'rock');
    await user.type(screen.getByLabelText(/venue/i), 'Main Arena');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    await user.type(screen.getByLabelText(/start date/i), '2030-01-01');
    await user.type(screen.getByLabelText(/end date/i), '2030-12-31');
    await user.type(screen.getByLabelText(/min price/i), '10');
    await user.type(screen.getByLabelText(/max price/i), '99');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    expect(getMock).toHaveBeenLastCalledWith('/events', {
      params: {
        search: 'rock',
        venue: 'Main Arena',
        category: 'Music',
        startDate: '2030-01-01',
        endDate: '2030-12-31',
        minPrice: 10,
        maxPrice: 99,
      },
    });
  });
});
