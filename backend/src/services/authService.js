/**
 * Authentication service
 *
 * Handles user registration and login.
 * Requirements: 1.1–1.5, 2.1–2.4, 17.1–17.4
 */

import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { ValidationError, ConflictError } from '../errors/index.js';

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
