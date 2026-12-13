/**
 * Registration page.
 * Requirements: 1.1–1.5, 15.1
 *
 * Client-side inline validation mirrors the backend rules (email format,
 * password >= 8 chars) so invalid input never reaches the API. API errors
 * (409 duplicate email, 400 invalid data) render inline.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { register } from '../api/auth.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getApiErrorMessage(err) {
  return err?.response?.data?.message || err?.message || 'Registration failed. Please try again.';
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  function validate() {
    const next = {};
    if (!form.name.trim()) {
      next.name = 'Name is required.';
    }
    if (!EMAIL_PATTERN.test(form.email)) {
      next.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) {
      next.password = 'Password must be at least 8 characters long.';
    }
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validate();
    setErrors(validation);
    setApiError(null);
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      await register({ email: form.email, password: form.password, name: form.name.trim() });
      navigate('/login');
    } catch (err) {
      setApiError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-full max-w-md bg-white rounded-lg shadow p-8">
        <h1 className="text-2xl font-bold mb-6">Register</h1>
        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-4">
            <label htmlFor="register-name" className="block text-sm font-medium text-gray-700">
              Name
            </label>
            <input
              id="register-name"
              type="text"
              value={form.name}
              onChange={onChange('name')}
              className="mt-1 w-full border border-gray-300 rounded px-3 py-2"
            />
            {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
          </div>
          <div className="mb-4">
            <label htmlFor="register-email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              value={form.email}
              onChange={onChange('email')}
              className="mt-1 w-full border border-gray-300 rounded px-3 py-2"
            />
            {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email}</p>}
          </div>
          <div className="mb-6">
            <label htmlFor="register-password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="register-password"
              type="password"
              value={form.password}
              onChange={onChange('password')}
              className="mt-1 w-full border border-gray-300 rounded px-3 py-2"
            />
            {errors.password && <p className="mt-1 text-sm text-red-600">{errors.password}</p>}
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
            Create Account
          </button>
        </form>
        <p className="mt-4 text-sm text-gray-600">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-600 underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
