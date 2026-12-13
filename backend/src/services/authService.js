/**
 * Authentication service
 *
 * Handles user registration and login.
 * Requirements: 1.1–1.5, 2.1–2.4, 17.1–17.4
 */

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { ValidationError, ConflictError, AuthenticationError } from '../errors/index.js';

// Regex: local@domain.tld — requires non-empty local part, @, non-empty domain, dot, non-empty TLD
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;

/**
 * Register a new user with normal privileges.
 *
 * @param {string} email
 * @param {string} password
 * @param {string} name
 * @returns {{ userId: string }}
 * @throws {ValidationError} 400 — invalid/missing fields
 * @throws {ConflictError}   409 — email already registered
 */
export async function registerUser(email, password, name) {
  // --- Required field presence ---
  if (!email) {
    throw new ValidationError('Email is required');
  }
  if (password === undefined || password === null) {
    throw new ValidationError('Password is required');
  }
  if (!name) {
    throw new ValidationError('Name is required');
  }

  // --- Email format ---
  if (!EMAIL_REGEX.test(email)) {
    throw new ValidationError('Invalid email format');
  }

  // --- Password length ---
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ValidationError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
    );
  }

  // --- Hash password ---
  const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  // --- Persist user ---
  try {
    const user = await User.create({
      email,
      password: hashedPassword,
      name,
    });

    return { userId: user._id };
  } catch (err) {
    if (err.code === 11000) {
      throw new ConflictError('Email already registered');
    }
    throw err;
  }
}

/**
 * Authenticate an existing user and return a signed JWT.
 *
 * @param {string} email
 * @param {string} password
 * @returns {{ token: string, user: { userId: string, email: string, name: string, role: string } }}
 * @throws {ValidationError}      400 — missing/empty email or password
 * @throws {AuthenticationError}  401 — user not found or password mismatch
 */
export async function loginUser(email, password) {
  // --- Required field presence ---
  if (!email) {
    throw new ValidationError('Email is required');
  }
  if (password === undefined || password === null || password === '') {
    throw new ValidationError('Password is required');
  }

  // --- Look up user ---
  const user = await User.findOne({ email });
  if (!user) {
    throw new AuthenticationError('Invalid email or password');
  }

  // --- Verify password ---
  const passwordMatch = await bcrypt.compare(password, user.password);
  if (!passwordMatch) {
    throw new AuthenticationError('Invalid email or password');
  }

  // --- Sign JWT ---
  const token = jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  return {
    token,
    user: {
      userId: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  };
}

/**
 * Verify a JWT and return its decoded payload.
 *
 * @param {string} token
 * @returns {{ userId: string, role: string }}
 * @throws {AuthenticationError} 401 — missing, expired, or malformed token
 */
export function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return { userId: decoded.userId, role: decoded.role };
  } catch {
    throw new AuthenticationError('Invalid or expired token');
  }
}
