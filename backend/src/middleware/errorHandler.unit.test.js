import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  InsufficientSeatsError,
  DuplicateRequestError,
  EventHasBookingsError,
} from '../errors/index.js';
import { errorHandler } from './errorHandler.js';

/**
 * Helper: build minimal Express-style req/res/next mocks.
 * res.status returns res so calls can be chained: res.status(x).json(y)
 */
function makeMocks() {
  const req = {
    url: '/test',
    method: 'GET',
    user: { id: 'user-123' },
  };

  const res = {
    _status: null,
    _body: null,
    status(code) {
      this._status = code;
      return this;
    },
    json(body) {
      this._body = body;
      return this;
    },
  };

  const next = vi.fn();

  return { req, res, next };
}

// ─── Status code routing ───────────────────────────────────────────────────

describe('errorHandler — HTTP status codes', () => {
  it('uses err.statusCode for 400 ValidationError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(res._status).toBe(400);
  });

  it('uses err.statusCode for 401 AuthenticationError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new AuthenticationError('Unauthorized'), req, res, next);
    expect(res._status).toBe(401);
  });

  it('uses err.statusCode for 403 AuthorizationError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new AuthorizationError('Forbidden'), req, res, next);
    expect(res._status).toBe(403);
  });

  it('uses err.statusCode for 404 NotFoundError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new NotFoundError('Not found'), req, res, next);
    expect(res._status).toBe(404);
  });

  it('uses err.statusCode for 409 ConflictError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ConflictError('Conflict'), req, res, next);
    expect(res._status).toBe(409);
  });

  it('uses err.statusCode for 409 InsufficientSeatsError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new InsufficientSeatsError(5, 2), req, res, next);
    expect(res._status).toBe(409);
  });

  it('uses err.statusCode for 409 DuplicateRequestError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new DuplicateRequestError(), req, res, next);
    expect(res._status).toBe(409);
  });

  it('uses err.statusCode for 409 EventHasBookingsError', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new EventHasBookingsError(3), req, res, next);
    expect(res._status).toBe(409);
  });

  it('defaults to 500 for plain Error (no statusCode)', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('Something broke'), req, res, next);
    expect(res._status).toBe(500);
  });

  it('defaults to 500 for AppError with no statusCode set', () => {
    const { req, res, next } = makeMocks();
    const err = new AppError('oops', 500, 'INTERNAL');
    errorHandler(err, req, res, next);
    expect(res._status).toBe(500);
  });
});

// ─── Response body shape ───────────────────────────────────────────────────

describe('errorHandler — response body shape', () => {
  it('response body has top-level error key', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(res._body).toHaveProperty('error');
  });

  it('error.code is set from err.code on AppError subclasses', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(res._body.error.code).toBe('VALIDATION_ERROR');
  });

  it('error.code falls back to INTERNAL_SERVER_ERROR for plain Error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('Something broke'), req, res, next);
    expect(res._body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });

  it('error.details is included when err.details is non-null and non-empty', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new InsufficientSeatsError(5, 2), req, res, next);
    expect(res._body.error.details).toBeDefined();
    expect(res._body.error.details).toMatchObject({ requested: 5, available: 2 });
  });

  it('error.details is omitted when err.details is null', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(res._body.error.details).toBeUndefined();
  });
});

// ─── 4xx message forwarding ────────────────────────────────────────────────

describe('errorHandler — 4xx responses forward err.message', () => {
  it('forwards err.message for 400 error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Password must be at least 8 characters'), req, res, next);
    expect(res._body.error.message).toBe('Password must be at least 8 characters');
  });

  it('forwards err.message for 401 error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new AuthenticationError('Invalid credentials'), req, res, next);
    expect(res._body.error.message).toBe('Invalid credentials');
  });

  it('forwards err.message for 403 error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new AuthorizationError('Admin access required'), req, res, next);
    expect(res._body.error.message).toBe('Admin access required');
  });

  it('forwards err.message for 404 error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new NotFoundError('Event not found'), req, res, next);
    expect(res._body.error.message).toBe('Event not found');
  });

  it('forwards err.message for 409 error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ConflictError('Email already registered'), req, res, next);
    expect(res._body.error.message).toBe('Email already registered');
  });
});

// ─── 5xx message sanitization ─────────────────────────────────────────────

describe('errorHandler — 5xx responses sanitize message', () => {
  it('replaces err.message with generic message for 500 plain Error', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('DB connection failed — internal details'), req, res, next);
    expect(res._body.error.message).toBe('An unexpected error occurred');
    expect(res._body.error.message).not.toContain('DB connection failed');
  });

  it('replaces err.message with generic message for a 500 AppError', () => {
    const { req, res, next } = makeMocks();
    const err = new AppError('Secret internal detail', 500, 'INTERNAL');
    errorHandler(err, req, res, next);
    expect(res._body.error.message).toBe('An unexpected error occurred');
  });

  it('generic message is exactly "An unexpected error occurred"', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('anything'), req, res, next);
    expect(res._body.error.message).toBe('An unexpected error occurred');
  });
});

// ─── Development mode: stack trace ────────────────────────────────────────

describe('errorHandler — development mode includes stack trace', () => {
  const ORIGINAL_ENV = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'development';
  });

  afterEach(() => {
    process.env.NODE_ENV = ORIGINAL_ENV;
  });

  it('includes error.stack for 500 error in development mode', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('Something broke'), req, res, next);
    expect(res._body.error.stack).toBeDefined();
  });

  it('error.stack is a non-empty string in development mode', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('Something broke'), req, res, next);
    expect(typeof res._body.error.stack).toBe('string');
    expect(res._body.error.stack.length).toBeGreaterThan(0);
  });
});

describe('errorHandler — production mode omits stack trace', () => {
  const ORIGINAL_ENV = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
  });

  afterEach(() => {
    process.env.NODE_ENV = ORIGINAL_ENV;
  });

  it('omits error.stack for 500 error in production mode', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new Error('Something broke'), req, res, next);
    expect(res._body.error.stack).toBeUndefined();
  });

  it('omits error.stack for 4xx error in production mode', () => {
    const { req, res, next } = makeMocks();
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(res._body.error.stack).toBeUndefined();
  });
});

// ─── Logging (Requirement 16.7) ────────────────────────────────────────────

describe('errorHandler — logs 500-level errors (Requirement 16.7)', () => {
  it('calls console.error for 500 errors', () => {
    const { req, res, next } = makeMocks();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    errorHandler(new Error('DB failure'), req, res, next);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('does NOT call console.error for 4xx errors', () => {
    const { req, res, next } = makeMocks();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    errorHandler(new ValidationError('Bad input'), req, res, next);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
