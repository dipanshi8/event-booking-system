/**
 * Shared axios instance for the backend API.
 * Requirements: 17.1–17.4 (frontend side of JWT handling)
 *
 * - Base URL comes from VITE_API_BASE_URL
 * - Attaches `Authorization: Bearer <token>` when a JWT is stored
 * - On a 401 response, clears stored credentials and redirects to /login
 */

import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'auth_token';
export const USER_STORAGE_KEY = 'auth_user';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000',
});

// --- Request: attach stored JWT ---
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// --- Response: clear session and go to login on 401 ---
function redirectToLogin() {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/login') return;
  // History API keeps this a client-side navigation that react-router observes.
  window.history.pushState(null, '', '/login');
  window.dispatchEvent(new PopStateEvent('popstate'));
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      redirectToLogin();
    }
    return Promise.reject(error);
  }
);

export default api;
