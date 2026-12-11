/**
 * Unit tests for the User Mongoose model.
 *
 * TDD Red Phase — these tests are written BEFORE the model exists.
 * They will all fail until `src/models/User.js` is implemented (task 2.2).
 *
 * Requirements: 1.1, 1.2, 1.5
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB, clearTestDB } from '../../tests/helpers/db.js';

// The model does not exist yet — importing it will throw during the red phase.
// We use a lazy import inside each describe block so that the import error is
// reported as a test failure rather than crashing the entire suite.
let User;

beforeAll(async () => {
  await setupTestDB();
  try {
    // Dynamic import so a missing file causes test failures, not a suite crash.
    const mod = await import('./User.js');
    User = mod.default;
  } catch {
    // Model not yet implemented — tests that rely on `User` will fail individually.
    User = null;
  }
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

// ---------------------------------------------------------------------------
// Helper: build a minimal valid user payload.
// ---------------------------------------------------------------------------
function validUserData(overrides = {}) {
  return {
    email: 'alice@example.com',
    password: 'hashedpassword123',
    name: 'Alice',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Guard: fail fast if the model module could not be loaded.
// ---------------------------------------------------------------------------
function requireUser() {
  if (!User) {
    throw new Error(
      'User model not found — implement src/models/User.js to make these tests pass.'
    );
  }
  return User;
}

// ---------------------------------------------------------------------------
// 1. Required fields
// ---------------------------------------------------------------------------
describe('User model — required fields', () => {
  it('saves successfully when all required fields are present', async () => {
    const UserModel = requireUser();
    const user = new UserModel(validUserData());
    const saved = await user.save();
    expect(saved._id).toBeDefined();
  });

  it('throws a ValidationError when email is missing', async () => {
    const UserModel = requireUser();
    const user = new UserModel(validUserData({ email: undefined }));
    await expect(user.save()).rejects.toThrow();
  });

  it('throws a ValidationError when password is missing', async () => {
    const UserModel = requireUser();
    const user = new UserModel(validUserData({ password: undefined }));
    await expect(user.save()).rejects.toThrow();
  });

  it('throws a ValidationError when name is missing', async () => {
    const UserModel = requireUser();
    const user = new UserModel(validUserData({ name: undefined }));
    await expect(user.save()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. Email transforms — lowercase and trim
// ---------------------------------------------------------------------------
describe('User model — email transform (lowercase + trim)', () => {
  it('stores email in lowercase', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ email: 'ALICE@EXAMPLE.COM' })
    ).save();
    expect(user.email).toBe('alice@example.com');
  });

  it('trims leading whitespace from email', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ email: '  alice@example.com' })
    ).save();
    expect(user.email).toBe('alice@example.com');
  });

  it('trims trailing whitespace from email', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ email: 'alice@example.com   ' })
    ).save();
    expect(user.email).toBe('alice@example.com');
  });

  it('lowercases and trims email together', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ email: '  ALICE@EXAMPLE.COM  ' })
    ).save();
    expect(user.email).toBe('alice@example.com');
  });
});

// ---------------------------------------------------------------------------
// 3. Default role
// ---------------------------------------------------------------------------
describe('User model — default role', () => {
  it('defaults role to "user" when not supplied', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(validUserData()).save();
    expect(user.role).toBe('user');
  });

  it('accepts role "admin" when explicitly set', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ role: 'admin' })
    ).save();
    expect(user.role).toBe('admin');
  });
});

// ---------------------------------------------------------------------------
// 4. Role enum constraint
// ---------------------------------------------------------------------------
describe('User model — role enum', () => {
  it('rejects an invalid role value', async () => {
    const UserModel = requireUser();
    const user = new UserModel(validUserData({ role: 'superuser' }));
    await expect(user.save()).rejects.toThrow();
  });

  it('accepts role "user"', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(
      validUserData({ role: 'user' })
    ).save();
    expect(user.role).toBe('user');
  });
});

// ---------------------------------------------------------------------------
// 5. Password is stored as provided (not re-hashed by the model)
//    The model stores whatever string is passed; hashing is done in authService.
//    Requirement 1.5: "The Authentication_Service SHALL hash the password before
//    storing it."  The model itself must NOT apply its own hashing.
// ---------------------------------------------------------------------------
describe('User model — password storage', () => {
  it('stores the password field exactly as provided', async () => {
    const UserModel = requireUser();
    const rawHash = '$2b$10$examplehashabcdefghij';
    const user = await new UserModel(
      validUserData({ password: rawHash })
    ).save();
    expect(user.password).toBe(rawHash);
  });
});

// ---------------------------------------------------------------------------
// 6. Duplicate email — unique index (Requirement 1.2)
// ---------------------------------------------------------------------------
describe('User model — duplicate email rejection', () => {
  it('throws a MongoDB duplicate key error (code 11000) on duplicate email insert', async () => {
    const UserModel = requireUser();

    // Insert first user
    await new UserModel(validUserData({ email: 'dup@example.com' })).save();

    // Attempt to insert second user with the same email
    const duplicate = new UserModel(
      validUserData({ email: 'dup@example.com' })
    );

    let caughtError;
    try {
      await duplicate.save();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    // Mongoose wraps the driver error; the original MongoDB code is on err.code
    // for MongoServerError, or on err.keyPattern for a Mongoose duplicate key error.
    const isDuplicateKey =
      caughtError.code === 11000 ||
      (caughtError.keyPattern && caughtError.keyPattern.email === 1);
    expect(isDuplicateKey).toBe(true);
  });

  it('allows two users with different emails', async () => {
    const UserModel = requireUser();
    await new UserModel(validUserData({ email: 'alice@example.com' })).save();
    const second = await new UserModel(
      validUserData({ email: 'bob@example.com' })
    ).save();
    expect(second._id).toBeDefined();
  });

  it('unique index treats emails case-insensitively after lowercasing', async () => {
    const UserModel = requireUser();
    // Both addresses lowercase to the same value, so the second should conflict.
    await new UserModel(validUserData({ email: 'alice@example.com' })).save();

    const duplicate = new UserModel(
      validUserData({ email: 'ALICE@EXAMPLE.COM' })
    );

    let caughtError;
    try {
      await duplicate.save();
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeDefined();
    const isDuplicateKey =
      caughtError.code === 11000 ||
      (caughtError.keyPattern && caughtError.keyPattern.email === 1);
    expect(isDuplicateKey).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 7. Timestamps
// ---------------------------------------------------------------------------
describe('User model — timestamps', () => {
  it('sets createdAt when a user is saved', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(validUserData()).save();
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it('sets updatedAt when a user is saved', async () => {
    const UserModel = requireUser();
    const user = await new UserModel(validUserData()).save();
    expect(user.updatedAt).toBeInstanceOf(Date);
  });
});
