/**
 * Auth controller
 *
 * Handles HTTP layer for registration and login.
 * Delegates all business logic to authService.
 *
 * Requirements: 1.1–1.5, 2.1–2.4
 */

import * as authService from '../services/authService.js';

/**
 * POST /auth/register
 * Body: { email, password, name }
 * Response 201: { userId }
 */
export async function register(req, res, next) {
  try {
    const { email, password, name } = req.body;
    const result = await authService.registerUser(email, password, name);
    res.status(201).json({ userId: String(result.userId) });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/login
 * Body: { email, password }
 * Response 200: { token, user }
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await authService.loginUser(email, password);
    res.status(200).json({
      token: result.token,
      user: {
        userId: String(result.user.userId),
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}
