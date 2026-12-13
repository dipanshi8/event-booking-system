/**
 * Login page.
 * Requirements: 2.1–2.4, 15.1
 *
 * On success, stores the JWT and user via the auth context `login` and
 * navigates to the home route; 401 errors render inline.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { login as loginRequest } from '../api/auth.js';
import { useAuth } from '../context/AuthContext.jsx';

function getApiErrorMessage(err) {
  return err?.response?.data?.message || err?.message || 'Login failed. Please try again.';
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [apiError, setApiError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError(null);
    setSubmitting(true);
    try {
      const data = await loginRequest({ email: form.email, password: form.password });
      login(data.token, data.user);
      navigate('/');
    } catch (err) {
      setApiError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-full max-w-md bg-white rounded-lg shadow p-8">
        <h1 className="text-2xl font-bold mb-6">Login</h1>
        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-4">
            <label htmlFor="login-email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={form.email}
              onChange={onChange('email')}
              className="mt-1 w-full border border-gray-300 rounded px-3 py-2"
            />
          </div>
          <div className="mb-6">
            <label htmlFor="login-password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              value={form.password}
              onChange={onChange('password')}
              className="mt-1 w-full border border-gray-300 rounded px-3 py-2"
            />
          </div>
          {apiError && (
            <p className="mb-4 text-sm text-red-600" role="alert">
              {apiError}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 text-white font-medium py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            Sign In
          </button>
        </form>
        <p className="mt-4 text-sm text-gray-600">
          Need an account?{' '}
          <Link to="/register" className="text-blue-600 underline">
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
