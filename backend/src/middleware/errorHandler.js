/**
 * Centralized error handler middleware.
 *
 * Handles all errors thrown in route handlers and other middleware.
 * - 5xx errors: returns a sanitized generic message to avoid leaking internals
 * - 4xx errors: forwards err.message as the response body
 * - Development mode (NODE_ENV=development): includes stack trace in the response
 * - Logs all 500-level errors with sufficient detail for debugging (Requirement 16.7)
 *
 * Response envelope:
 *   { error: { code, message, details?, stack? } }
 *
 * Requirements: 16.1–16.7
 */

/**
 * Express error handler middleware.
 *
 * @param {Error} err - The error that was thrown
 * @param {import('express').Request} req - Express request object
 * @param {import('express').Response} res - Express response object
 * @param {import('express').NextFunction} next - Express next middleware function
 */
export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const isServerError = statusCode >= 500;

  // Requirement 16.7 — log all 500-level errors with sufficient detail for debugging
  if (isServerError) {
    console.error('Internal Server Error:', {
      message: err.message,
      stack: err.stack,
      url: req.url,
      method: req.method,
      userId: req.user?.id,
    });
  }

  // 5xx: sanitize the message; 4xx: forward err.message directly
  const message = isServerError ? 'An unexpected error occurred' : err.message;

  const errorBody = {
    code: err.code || 'INTERNAL_SERVER_ERROR',
    message,
  };

  // Include details only when present and non-null
  if (err.details != null) {
    errorBody.details = err.details;
  }

  // Include stack trace in development mode for all errors
  if (process.env.NODE_ENV === 'development' && isServerError) {
    errorBody.stack = err.stack;
  }

  res.status(statusCode).json({ error: errorBody });
}
