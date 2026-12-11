/**
 * Base error class for all application errors.
 * All custom errors extend this class and set statusCode, code, and details.
 */
export class AppError extends Error {
  /**
   * @param {string} message - Human-readable error message
   * @param {number} statusCode - HTTP status code
   * @param {string} code - Machine-readable error code
   * @param {object|null} details - Optional additional details
   */
  constructor(message, statusCode, code, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;

    // Maintains proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * 400 Bad Request — invalid input data.
 * Requirements: 15.1, 16.4
 */
export class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * 401 Unauthorized — authentication failed or missing token.
 * Requirements: 16.2, 17.1–17.4
 */
export class AuthenticationError extends AppError {
  constructor(message, details = null) {
    super(message, 401, 'AUTHENTICATION_ERROR', details);
  }
}

/**
 * 403 Forbidden — authenticated but insufficient privileges.
 * Requirements: 16.3, 4.6, 5.5, 6.3, 7.3
 */
export class AuthorizationError extends AppError {
  constructor(message, details = null) {
    super(message, 403, 'AUTHORIZATION_ERROR', details);
  }
}

/**
 * 404 Not Found — requested resource does not exist.
 * Requirements: 16.5
 */
export class NotFoundError extends AppError {
  constructor(message, details = null) {
    super(message, 404, 'NOT_FOUND', details);
  }
}

/**
 * 409 Conflict — general state conflict (e.g. duplicate email, duplicate event code).
 * Requirements: 16.6
 */
export class ConflictError extends AppError {
  constructor(message, details = null) {
    super(message, 409, 'CONFLICT', details);
  }
}

/**
 * 409 Conflict — not enough available seats to fulfil the requested quantity.
 * Requirements: 10.2, 11.2
 */
export class InsufficientSeatsError extends AppError {
  /**
   * @param {number} requested - Number of seats requested
   * @param {number} available - Number of seats currently available
   */
  constructor(requested, available) {
    super(
      `Insufficient seats: ${available} available, ${requested} requested`,
      409,
      'INSUFFICIENT_SEATS',
      { requested, available }
    );
  }
}

/**
 * 409 Conflict — identical booking request submitted within the 5-second deduplication window.
 * Requirements: 12.1–12.4
 */
export class DuplicateRequestError extends AppError {
  constructor(message = 'Duplicate booking request detected. Please wait before retrying.', details = null) {
    super(message, 409, 'DUPLICATE_REQUEST', details);
  }
}

/**
 * 409 Conflict — event cannot be deleted because it still has confirmed bookings.
 * Requirements: 7.2
 */
export class EventHasBookingsError extends AppError {
  /**
   * @param {number} bookingCount - Number of confirmed bookings preventing deletion
   */
  constructor(bookingCount) {
    super(
      `Cannot delete event: ${bookingCount} confirmed booking(s) exist`,
      409,
      'EVENT_HAS_BOOKINGS',
      { bookingCount }
    );
  }
}
