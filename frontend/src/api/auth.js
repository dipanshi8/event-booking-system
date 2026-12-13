/**
 * Auth API wrappers.
 * Requirements: 1.1–1.5, 2.1–2.4
 *
 * Thin functions over the shared axios client; each returns the response body.
 */

import client from './client.js';

/**
 * POST /auth/register with { email, password, name }.
 * Resolves with { userId }; rejects with a 400/409 axios-style error otherwise.
 */
export function register(data) {
  return client.post('/auth/register', data).then((response) => response.data);
}

/**
 * POST /auth/login with { email, password }.
 * Resolves with { token, user }; rejects with a 401 axios-style error otherwise.
 */
export function login(data) {
  return client.post('/auth/login', data).then((response) => response.data);
}
