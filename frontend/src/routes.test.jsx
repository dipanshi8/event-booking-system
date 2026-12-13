import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

function renderAppAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

function seedSession(role) {
  localStorage.setItem(TOKEN_KEY, 'jwt-token');
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({ userId: 'u1', email: 'user@example.com', name: 'User', role })
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('app routing', () => {
  it('redirects an unauthenticated visit to /bookings to the login page', () => {
    renderAppAt('/bookings');
    expect(screen.getByText('Login')).toBeInTheDocument();
    expect(screen.queryByText('My Bookings')).not.toBeInTheDocument();
  });

  it('renders the booking history page for an authenticated user', () => {
    seedSession('user');
    renderAppAt('/bookings');
    expect(screen.getByText('My Bookings')).toBeInTheDocument();
    expect(screen.queryByText('Login')).not.toBeInTheDocument();
  });

  it('redirects a non-admin user away from /admin to the home page', () => {
    seedSession('user');
    renderAppAt('/admin');
    expect(screen.getByText('Event Booking System')).toBeInTheDocument();
    expect(screen.queryByText('Admin Dashboard')).not.toBeInTheDocument();
  });

  it('renders the admin dashboard for an admin user', () => {
    seedSession('admin');
    renderAppAt('/admin');
    expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
  });

  it('renders the register page at /register', () => {
    renderAppAt('/register');
    expect(screen.getByText('Register')).toBeInTheDocument();
  });

  it('renders the event detail page at /events/:eventCode', () => {
    renderAppAt('/events/EVT001');
    expect(screen.getByText('Event Details')).toBeInTheDocument();
  });
});
