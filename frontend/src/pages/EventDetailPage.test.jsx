/**
 * Event detail page tests.
 * Requirements: 8.3, 16.5
 *
 * The shared axios client module is mocked so no real network calls happen;
 * assertions run against the outgoing GET /events/:eventCode request.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import EventDetailPage from './EventDetailPage.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

vi.mock('../api/client.js', () => ({
  TOKEN_STORAGE_KEY: 'auth_token',
  USER_STORAGE_KEY: 'auth_user',
  default: { post: vi.fn(), get: vi.fn(), delete: vi.fn() },
}));

import client from '../api/client.js';

const getMock = client.get;
const postMock = client.post;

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
  err.response = { status, data: { message } };
  return err;
}

function renderDetailPageAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/events/:eventCode" element={<EventDetailPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

function seedSession() {
  localStorage.setItem('auth_token', 'jwt-123');
  localStorage.setItem(
    'auth_user',
    JSON.stringify({ userId: 'u1', email: 'user@example.com', name: 'User', role: 'user' })
  );
}

beforeEach(() => {
  localStorage.clear();
  getMock.mockReset();
  postMock.mockReset();
});

describe('EventDetailPage', () => {
  it('fetches the event by its route param code and renders its details', async () => {
    getMock.mockResolvedValue({ status: 200, data: EVENT });
    renderDetailPageAt('/events/EVT001');

    await screen.findByText('Rock Night');
    expect(getMock).toHaveBeenCalled();
    expect(getMock.mock.calls[0][0]).toBe('/events/EVT001');
    expect(screen.getByText(/Main Arena/)).toBeInTheDocument();
    expect(screen.getByText(/Music/)).toBeInTheDocument();
    expect(screen.getByText(/\$50/)).toBeInTheDocument();
    expect(screen.getByText(/2030-05-01/)).toBeInTheDocument();
    expect(screen.getByText(/80/)).toBeInTheDocument();
  });

  it('renders a not-found message when the API responds with 404', async () => {
    getMock.mockRejectedValue(axiosError(404, 'Event not found'));
    renderDetailPageAt('/events/EVT404');

    expect(await screen.findByText(/event not found/i)).toBeInTheDocument();
  });

  it('shows a sign-in prompt instead of a booking form for unauthenticated visitors', async () => {
    getMock.mockResolvedValue({ status: 200, data: EVENT });
    renderDetailPageAt('/events/EVT001');

    await screen.findByText('Rock Night');
    expect(screen.queryByRole('button', { name: /book tickets/i })).not.toBeInTheDocument();
    expect(screen.getByText(/sign in to book/i)).toBeInTheDocument();
  });

  it('shows the booking form for authenticated users', async () => {
    seedSession();
    getMock.mockResolvedValue({ status: 200, data: EVENT });
    renderDetailPageAt('/events/EVT001');

    await screen.findByText('Rock Night');
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeInTheDocument();
  });

  it('books through POST /bookings and renders the confirmation after success', async () => {
    seedSession();
    getMock.mockResolvedValue({ status: 200, data: EVENT });
    postMock.mockResolvedValue({
      status: 201,
      data: {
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
      },
    });
    renderDetailPageAt('/events/EVT001');

    await screen.findByText('Rock Night');
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText(/quantity/i));
    await user.type(screen.getByLabelText(/quantity/i), '2');
    await user.click(screen.getByRole('button', { name: /book tickets/i }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith('/bookings', {
        eventCode: 'EVT001',
        quantity: 2,
      })
    );
    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/quantity: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/\$100/)).toBeInTheDocument();
    expect(screen.getAllByText(/Main Arena/).length).toBeGreaterThan(0);
  });
});
