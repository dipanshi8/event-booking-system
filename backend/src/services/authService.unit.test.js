/**
 * Unit tests for authService.registerUser
 *
 * TDD Red Phase — these tests are written BEFORE the service exists.
 * They will all fail until `src/services/authService.js` is implemented (task 2.5).
 *
 * Requirements: 1.1–1.5
 * Testing approach: Mock User model and bcryptjs to keep these as true unit tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidationError, ConflictError } from '../errors/index.js';

// ---------------------------------------------------------------------------
// Mock setup for User model and bcryptjs
// ---------------------------------------------------------------------------
const mockUser = {
  findOne: vi.fn(),
  create: vi.fn(),
};

const mockBcrypt = {
  hash: vi.fn(),
};

// Mock the modules before importing authService
vi.mock('../models/User.js', () => ({
  default: mockUser,
}));

vi.mock('bcryptjs', () => ({
  default: mockBcrypt,
  hash: mockBcrypt.hash,
}));

// Lazy import of authService — will fail in red phase
let authService;
try {
  authService = await import('./authService.js');
} catch {
  authService = null;
}

// ---------------------------------------------------------------------------
// Helper: fail fast if the service module could not be loaded.
// ---------------------------------------------------------------------------
function requireAuthService() {
  if (!authService) {
    throw new Error(
      'authService not found — implement src/services/authService.js to make these tests pass.'
    );
  }
  return authService;
}

// ---------------------------------------------------------------------------
// Reset mocks before each test
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// 1. Happy path — valid registration (Requirement 1.1)
// ---------------------------------------------------------------------------
describe('authService.registerUser — happy path', () => {
  it('returns an object with userId when registration succeeds', async () => {
    const service = requireAuthService();

    const mockUserId = 'mock-user-id-12345';
    mockBcrypt.hash.mockResolvedValue('$2b$10$hashedpassword');
    mockUser.create.mockResolvedValue({ _id: mockUserId, role: 'user' });

    const result = await service.registerUser(
      'alice@example.com',
      'password123',
      'Alice'
    );

    expect(result).toEqual({ userId: mockUserId });
  });

  it('creates a user with role "user" by default', async () => {
    const service = requireAuthService();

    const mockUserId = 'mock-user-id-67890';
    mockBcrypt.hash.mockResolvedValue('$2b$10$hashedpassword');
    mockUser.create.mockResolvedValue({ _id: mockUserId, role: 'user' });

    await service.registerUser('bob@example.com', 'password123', 'Bob');

    expect(mockUser.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'bob@example.com',
        name: 'Bob',
        // Note: We don't set role in the call; it defaults to 'user' in the model
      })
    );
  });

  it('hashes the password before saving (Requirement 1.5)', async () => {
    const service = requireAuthService();

    const mockUserId = 'mock-user-id-99999';
    mockBcrypt.hash.mockResolvedValue('$2b$10$hashedpassword');
    mockUser.create.mockResolvedValue({ _id: mockUserId, role: 'user' });

    await service.registerUser('charlie@example.com', 'plaintext123', 'Charlie');

    // Verify bcrypt.hash was called with the plaintext password
    expect(mockBcrypt.hash).toHaveBeenCalledWith('plaintext123', 10);

    // Verify the user was created with the hashed password
    expect(mockUser.create).toHaveBeenCalledWith(
      expect.objectContaining({
        password: '$2b$10$hashedpassword',
      })
    );
  });

  it('persists the user to the database', async () => {
    const service = requireAuthService();

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockResolvedValue({ _id: 'user-id-abc', role: 'user' });

    await service.registerUser('dave@example.com', 'password123', 'Dave');

    expect(mockUser.create).toHaveBeenCalledTimes(1);
    expect(mockUser.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'dave@example.com',
        password: '$2b$10$hashed',
        name: 'Dave',
      })
    );
  });
});

// ---------------------------------------------------------------------------
// 2. Property 2: Duplicate email → 409 ConflictError (Requirement 1.2)
// ---------------------------------------------------------------------------
describe('authService.registerUser — duplicate email rejection', () => {
  it('throws ConflictError (409) when email already exists', async () => {
    const service = requireAuthService();

    // Simulate MongoDB duplicate key error (code 11000)
    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockRejectedValue(duplicateKeyError);

    await expect(
      service.registerUser('existing@example.com', 'password123', 'Existing')
    ).rejects.toThrow(ConflictError);
  });

  it('ConflictError has statusCode 409', async () => {
    const service = requireAuthService();

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockRejectedValue(duplicateKeyError);

    try {
      await service.registerUser('dup@example.com', 'password123', 'Dup');
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err.statusCode).toBe(409);
    }
  });

  it('ConflictError has code "CONFLICT"', async () => {
    const service = requireAuthService();

    const duplicateKeyError = new Error('E11000 duplicate key error');
    duplicateKeyError.code = 11000;

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockRejectedValue(duplicateKeyError);

    try {
      await service.registerUser('dup2@example.com', 'password123', 'Dup2');
      throw new Error('Expected ConflictError to be thrown');
    } catch (err) {
      expect(err.code).toBe('CONFLICT');
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Property 3: Invalid email format → 400 ValidationError (Requirement 1.3)
// ---------------------------------------------------------------------------
describe('authService.registerUser — invalid email format', () => {
  it('throws ValidationError (400) for email missing "@"', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('notanemail', 'password123', 'Invalid')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) for email missing domain', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('missing@', 'password123', 'Invalid')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) for email missing local part', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('@example.com', 'password123', 'Invalid')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) for email with spaces', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('invalid email@example.com', 'password123', 'Invalid')
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('bademail', 'password123', 'Bad');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR"', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('nope', 'password123', 'Nope');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('accepts a valid email format (sanity check)', async () => {
    const service = requireAuthService();

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockResolvedValue({ _id: 'valid-id', role: 'user' });

    // Should not throw
    await expect(
      service.registerUser('valid@example.com', 'password123', 'Valid')
    ).resolves.toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 4. Property 4: Password < 8 chars → 400 ValidationError (Requirement 1.4)
// ---------------------------------------------------------------------------
describe('authService.registerUser — password length validation', () => {
  it('throws ValidationError (400) when password has 7 characters', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', 'short12', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when password is empty', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', '', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError (400) when password has 1 character', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', 'x', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for short password', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('alice@example.com', '1234567', 'Alice');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" for short password', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('alice@example.com', 'short', 'Alice');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  it('accepts a password with exactly 8 characters (boundary)', async () => {
    const service = requireAuthService();

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockResolvedValue({ _id: 'boundary-id', role: 'user' });

    // Should not throw
    await expect(
      service.registerUser('alice@example.com', '12345678', 'Alice')
    ).resolves.toBeDefined();
  });

  it('accepts a password with 9 characters', async () => {
    const service = requireAuthService();

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockResolvedValue({ _id: 'nine-char-id', role: 'user' });

    // Should not throw
    await expect(
      service.registerUser('alice@example.com', '123456789', 'Alice')
    ).resolves.toBeDefined();
  });

  it('accepts a long password (> 8 characters)', async () => {
    const service = requireAuthService();

    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockResolvedValue({ _id: 'long-id', role: 'user' });

    // Should not throw
    await expect(
      service.registerUser(
        'alice@example.com',
        'thisIsAReallyLongPassword123',
        'Alice'
      )
    ).resolves.toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 5. Missing required fields → 400 ValidationError
// ---------------------------------------------------------------------------
describe('authService.registerUser — missing required fields', () => {
  it('throws ValidationError when email is missing', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser(undefined, 'password123', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when email is null', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser(null, 'password123', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when email is an empty string', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('', 'password123', 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when password is missing', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', undefined, 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when password is null', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', null, 'Alice')
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when name is missing', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', 'password123', undefined)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when name is null', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', 'password123', null)
    ).rejects.toThrow(ValidationError);
  });

  it('throws ValidationError when name is an empty string', async () => {
    const service = requireAuthService();

    await expect(
      service.registerUser('alice@example.com', 'password123', '')
    ).rejects.toThrow(ValidationError);
  });

  it('ValidationError has statusCode 400 for missing fields', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('', 'password123', 'Alice');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.statusCode).toBe(400);
    }
  });

  it('ValidationError has code "VALIDATION_ERROR" for missing fields', async () => {
    const service = requireAuthService();

    try {
      await service.registerUser('alice@example.com', 'password123', '');
      throw new Error('Expected ValidationError to be thrown');
    } catch (err) {
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Edge cases and error propagation
// ---------------------------------------------------------------------------
describe('authService.registerUser — edge cases', () => {
  it('propagates unexpected database errors', async () => {
    const service = requireAuthService();

    const unexpectedError = new Error('Database connection lost');
    mockBcrypt.hash.mockResolvedValue('$2b$10$hashed');
    mockUser.create.mockRejectedValue(unexpectedError);

    await expect(
      service.registerUser('alice@example.com', 'password123', 'Alice')
    ).rejects.toThrow('Database connection lost');
  });

  it('handles bcrypt hashing errors gracefully', async () => {
    const service = requireAuthService();

    const bcryptError = new Error('Bcrypt internal error');
    mockBcrypt.hash.mockRejectedValue(bcryptError);

    await expect(
      service.registerUser('alice@example.com', 'password123', 'Alice')
    ).rejects.toThrow('Bcrypt internal error');
  });
});
