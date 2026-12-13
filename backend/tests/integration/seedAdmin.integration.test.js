/**
 * Integration tests for the admin seed script
 *
 * RED step of the TDD cycle for task 9.2: `backend/scripts/seedAdmin.js` does
 * not exist yet, so importing it fails and every test in this file fails.
 *
 * Covered behaviour:
 *   - running the seed creates a user with role = 'admin' (Requirement 3.1)
 *   - the stored password is a bcrypt hash, not the plaintext (Requirement 3.2)
 *   - running the seed twice is idempotent — a single document, no duplicates,
 *     and the document keeps role 'admin' (Requirement 3.3)
 *
 * The seed's exported function is exercised against the shared in-memory
 * replica-set connection the same way the script itself uses a MONGO_URI
 * connection; the script is never exposed through any API route.
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';
// scripts/seedAdmin.js does not exist yet — this import throws, which is the
// expected RED-phase failure mode.
import { seedAdmin } from '../../scripts/seedAdmin.js';
import User from '../../src/models/User.js';

const ADMIN_EMAIL = 'seed-admin@example.com';
const ADMIN_PASSWORD = 'super-secret-1';
const ADMIN_NAME = 'Seed Admin';

beforeAll(async () => {
  await setupTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

describe('scripts/seedAdmin.js — admin seed', () => {
  // 3.1 — Seeding creates an admin user
  it('creates a user with role admin', async () => {
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });

    const user = await User.findOne({ email: ADMIN_EMAIL });
    expect(user).not.toBeNull();
    expect(user.role).toBe('admin');
    expect(user.name).toBe(ADMIN_NAME);
  });

  // 3.2 — Password is stored hashed, and verifiable against the plaintext
  it('stores a bcrypt hash that matches the given plaintext password', async () => {
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });

    const user = await User.findOne({ email: ADMIN_EMAIL });
    expect(user.password).not.toBe(ADMIN_PASSWORD);
    expect(await bcrypt.compare(ADMIN_PASSWORD, user.password)).toBe(true);
  });

  // 3.3 — Re-running the seed is idempotent
  it('is idempotent — running twice yields a single admin document', async () => {
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });

    expect(await User.countDocuments({ email: ADMIN_EMAIL })).toBe(1);

    const user = await User.findOne({ email: ADMIN_EMAIL });
    expect(user.role).toBe('admin');
    expect(await bcrypt.compare(ADMIN_PASSWORD, user.password)).toBe(true);
  });

  // Idempotency across password rotations: an updated password overwrites the hash
  it('updates the stored hash when re-seeded with a new password', async () => {
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });
    await seedAdmin({ email: ADMIN_EMAIL, password: 'rotated-secret-2', name: ADMIN_NAME });

    const user = await User.findOne({ email: ADMIN_EMAIL });
    expect(await bcrypt.compare('rotated-secret-2', user.password)).toBe(true);
    expect(await bcrypt.compare(ADMIN_PASSWORD, user.password)).toBe(false);
  });

  // Sanity: the seed target email never matches a normal user document
  it('upserts by email without touching other users', async () => {
    await User.create({
      email: 'someone-else@example.com',
      password: await bcrypt.hash('password123', 10),
      name: 'Someone Else',
    });
    await seedAdmin({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: ADMIN_NAME });

    expect(await User.countDocuments({})).toBe(2);
    expect(await User.countDocuments({ email: ADMIN_EMAIL, role: 'admin' })).toBe(1);
  });
});
