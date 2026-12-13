/**
 * Register page tests.
 * Requirements: 1.1–1.5, 15.1
 *
 * The shared axios client module is mocked so no real network calls happen;
 * assertions run against the outgoing POST /auth/register request.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RegisterPage from './RegisterPage.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

vi.mock('../api/client.js', () => ({
  TOKEN_STORAGE_KEY: 'auth_token',
  USER_STORAGE_KEY: 'auth_user',
  default: { post: vi.fn(), get: vi.fn() },
}));

import client from '../api/client.js';

const postMock = client.post;

// Typing-heavy interaction tests need more headroom than the 5s default.
vi.setConfig({ testTimeout: 20000 });

function axiosError(status, message) {
  const err = new Error('Request failed');
  err.response = { status, data: { message } };
  return err;
}

function renderRegisterPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

async function fillValidForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/name/i), 'Test User');
  await user.type(screen.getByLabelText(/email/i), 'user@example.com');
  await user.type(screen.getByLabelText(/password/i), 'password123');
  return user;
}

beforeEach(() => {
  localStorage.clear();
  postMock.mockReset();
});

describe('RegisterPage', () => {
  it('submits registration data to POST /auth/register and navigates to /login', async () => {
    postMock.mockResolvedValue({ status: 201, data: { userId: 'u1' } });
    renderRegisterPage();

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith('/auth/register', {
        email: 'user@example.com',
        password: 'password123',
        name: 'Test User',
      })
    );
    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it('shows an inline error for an invalid email format without calling the API', async () => {
    renderRegisterPage();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/name/i), 'Test User');
    await user.type(screen.getByLabelText(/email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('shows an inline error for a password shorter than 8 characters without calling the API', async () => {
    renderRegisterPage();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/name/i), 'Test User');
    await user.type(screen.getByLabelText(/email/i), 'user@example.com');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('renders the 409 conflict message inline when the email already exists', async () => {
    postMock.mockRejectedValue(axiosError(409, 'Email already registered'));
    renderRegisterPage();

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Email already registered')).toBeInTheDocument();
  });
});
