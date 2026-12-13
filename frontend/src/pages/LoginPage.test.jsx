/**
 * Login page tests.
 * Requirements: 2.1–2.4, 15.1
 *
 * The shared axios client module is mocked so no real network calls happen;
 * assertions run against the outgoing POST /auth/login request.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import LoginPage from './LoginPage.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

vi.mock('../api/client.js', () => ({
  TOKEN_STORAGE_KEY: 'auth_token',
  USER_STORAGE_KEY: 'auth_user',
  default: { post: vi.fn(), get: vi.fn() },
}));

import client from '../api/client.js';

const postMock = client.post;
const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

// Typing-heavy interaction tests need more headroom than the 5s default.
vi.setConfig({ testTimeout: 20000 });

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { message } };
  return err;
}

function renderLoginPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Home Page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

async function fillCredentials() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/email/i), 'user@example.com');
  await user.type(screen.getByLabelText(/password/i), 'password123');
  return user;
}

beforeEach(() => {
  localStorage.clear();
  postMock.mockReset();
});

describe('LoginPage', () => {
  it('submits credentials to POST /auth/login', async () => {
    postMock.mockResolvedValue({
      status: 200,
      data: { token: 'jwt-123', user: { userId: 'u1', role: 'user' } },
    });
    renderLoginPage();

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith('/auth/login', {
        email: 'user@example.com',
        password: 'password123',
      })
    );
  });

  it('stores the JWT via the auth context and navigates away from /login on success', async () => {
    const userDto = { userId: 'u1', email: 'user@example.com', name: 'Test User', role: 'user' };
    postMock.mockResolvedValue({ status: 200, data: { token: 'jwt-123', user: userDto } });
    renderLoginPage();

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt-123'));
    expect(JSON.parse(localStorage.getItem(USER_KEY))).toEqual(userDto);
    expect(await screen.findByText('Home Page')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument();
  });

  it('renders the 401 error message for invalid credentials', async () => {
    postMock.mockRejectedValue(axiosError(401, 'Invalid email or password'));
    renderLoginPage();

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
