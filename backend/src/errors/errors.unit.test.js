import { describe, it, expect } from 'vitest';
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
} from './index.js';

describe('AppError', () => {
  it('extends Error', () => {
    const err = new AppError('Something went wrong', 500, 'APP_ERROR');
    expect(err).toBeInstanceOf(Error);
  });

  it('sets message, statusCode, code, and details', () => {
    const details = { field: 'email' };
    const err = new AppError('Bad input', 400, 'SOME_CODE', details);
    expect(err.message).toBe('Bad input');
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('SOME_CODE');
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new AppError('Error', 500, 'CODE');
    expect(err.details).toBeNull();
  });

  it('has a stack trace', () => {
    const err = new AppError('Error', 500, 'CODE');
    expect(err.stack).toBeDefined();
  });
});

describe('ValidationError', () => {
  it('extends AppError', () => {
    const err = new ValidationError('Invalid input');
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 400', () => {
    const err = new ValidationError('Invalid input');
    expect(err.statusCode).toBe(400);
  });

  it('sets code to VALIDATION_ERROR', () => {
    const err = new ValidationError('Invalid input');
    expect(err.code).toBe('VALIDATION_ERROR');
  });

  it('sets the message correctly', () => {
    const err = new ValidationError('Email is invalid');
    expect(err.message).toBe('Email is invalid');
  });

  it('accepts optional details', () => {
    const details = { field: 'email', constraint: 'format' };
    const err = new ValidationError('Email is invalid', details);
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new ValidationError('Invalid');
    expect(err.details).toBeNull();
  });
});

describe('AuthenticationError', () => {
  it('extends AppError', () => {
    const err = new AuthenticationError('Unauthorized');
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 401', () => {
    const err = new AuthenticationError('Unauthorized');
    expect(err.statusCode).toBe(401);
  });

  it('sets code to AUTHENTICATION_ERROR', () => {
    const err = new AuthenticationError('Unauthorized');
    expect(err.code).toBe('AUTHENTICATION_ERROR');
  });

  it('sets the message correctly', () => {
    const err = new AuthenticationError('Invalid credentials');
    expect(err.message).toBe('Invalid credentials');
  });

  it('accepts optional details', () => {
    const details = { reason: 'token_expired' };
    const err = new AuthenticationError('Token expired', details);
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new AuthenticationError('Unauthorized');
    expect(err.details).toBeNull();
  });
});

describe('AuthorizationError', () => {
  it('extends AppError', () => {
    const err = new AuthorizationError('Forbidden');
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 403', () => {
    const err = new AuthorizationError('Forbidden');
    expect(err.statusCode).toBe(403);
  });

  it('sets code to AUTHORIZATION_ERROR', () => {
    const err = new AuthorizationError('Forbidden');
    expect(err.code).toBe('AUTHORIZATION_ERROR');
  });

  it('sets the message correctly', () => {
    const err = new AuthorizationError('Admin access required');
    expect(err.message).toBe('Admin access required');
  });

  it('accepts optional details', () => {
    const details = { requiredRole: 'admin' };
    const err = new AuthorizationError('Forbidden', details);
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new AuthorizationError('Forbidden');
    expect(err.details).toBeNull();
  });
});

describe('NotFoundError', () => {
  it('extends AppError', () => {
    const err = new NotFoundError('Resource not found');
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 404', () => {
    const err = new NotFoundError('Resource not found');
    expect(err.statusCode).toBe(404);
  });

  it('sets code to NOT_FOUND', () => {
    const err = new NotFoundError('Resource not found');
    expect(err.code).toBe('NOT_FOUND');
  });

  it('sets the message correctly', () => {
    const err = new NotFoundError('Event not found');
    expect(err.message).toBe('Event not found');
  });

  it('accepts optional details', () => {
    const details = { resource: 'Event', id: 'EVT001' };
    const err = new NotFoundError('Event not found', details);
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new NotFoundError('Not found');
    expect(err.details).toBeNull();
  });
});

describe('ConflictError', () => {
  it('extends AppError', () => {
    const err = new ConflictError('Conflict');
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 409', () => {
    const err = new ConflictError('Conflict');
    expect(err.statusCode).toBe(409);
  });

  it('sets code to CONFLICT', () => {
    const err = new ConflictError('Conflict');
    expect(err.code).toBe('CONFLICT');
  });

  it('sets the message correctly', () => {
    const err = new ConflictError('Email already exists');
    expect(err.message).toBe('Email already exists');
  });

  it('accepts optional details', () => {
    const details = { field: 'email' };
    const err = new ConflictError('Email already exists', details);
    expect(err.details).toEqual(details);
  });

  it('defaults details to null when not provided', () => {
    const err = new ConflictError('Conflict');
    expect(err.details).toBeNull();
  });
});

describe('InsufficientSeatsError', () => {
  it('extends AppError', () => {
    const err = new InsufficientSeatsError(5, 2);
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 409', () => {
    const err = new InsufficientSeatsError(5, 2);
    expect(err.statusCode).toBe(409);
  });

  it('sets code to INSUFFICIENT_SEATS', () => {
    const err = new InsufficientSeatsError(5, 2);
    expect(err.code).toBe('INSUFFICIENT_SEATS');
  });

  it('sets message mentioning available seats', () => {
    const err = new InsufficientSeatsError(5, 2);
    expect(err.message).toContain('2');
  });

  it('stores requested and available quantities in details', () => {
    const err = new InsufficientSeatsError(5, 2);
    expect(err.details).toMatchObject({ requested: 5, available: 2 });
  });
});

describe('DuplicateRequestError', () => {
  it('extends AppError', () => {
    const err = new DuplicateRequestError();
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 409', () => {
    const err = new DuplicateRequestError();
    expect(err.statusCode).toBe(409);
  });

  it('sets code to DUPLICATE_REQUEST', () => {
    const err = new DuplicateRequestError();
    expect(err.code).toBe('DUPLICATE_REQUEST');
  });

  it('has a meaningful default message', () => {
    const err = new DuplicateRequestError();
    expect(err.message).toBeTruthy();
    expect(err.message.length).toBeGreaterThan(0);
  });

  it('accepts optional custom message', () => {
    const err = new DuplicateRequestError('Duplicate booking request');
    expect(err.message).toBe('Duplicate booking request');
  });

  it('accepts optional details', () => {
    const details = { windowSeconds: 5 };
    const err = new DuplicateRequestError('Duplicate', details);
    expect(err.details).toEqual(details);
  });
});

describe('EventHasBookingsError', () => {
  it('extends AppError', () => {
    const err = new EventHasBookingsError(3);
    expect(err).toBeInstanceOf(AppError);
  });

  it('sets statusCode to 409', () => {
    const err = new EventHasBookingsError(3);
    expect(err.statusCode).toBe(409);
  });

  it('sets code to EVENT_HAS_BOOKINGS', () => {
    const err = new EventHasBookingsError(3);
    expect(err.code).toBe('EVENT_HAS_BOOKINGS');
  });

  it('includes the booking count in the message', () => {
    const err = new EventHasBookingsError(3);
    expect(err.message).toContain('3');
  });

  it('stores the booking count in details', () => {
    const err = new EventHasBookingsError(7);
    expect(err.details).toMatchObject({ bookingCount: 7 });
  });

  it('works with a count of 1', () => {
    const err = new EventHasBookingsError(1);
    expect(err.message).toContain('1');
    expect(err.details).toMatchObject({ bookingCount: 1 });
  });
});
