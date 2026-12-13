import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthenticationError, AuthorizationError } from '../errors/index.js';

// Mock authService before importing the middleware
vi.mock('../services/authService.js', () => ({
  verifyToken: vi.fn(),
}));

import * as authService from '../services/authService.js';
import { authenticateToken, requireAdmin } from './auth.js';

/**
 * Helper: build minimal Express-style req/res/next mocks.
 */
function makeMocks({ authorizationHeader } = {}) {
  const req = {
    headers: {},
  };

  if (authorizationHeader !== undefined) {
    req.headers['authorization'] = authorizationHeader;
  }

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

beforeEach(() => {
  vi.resetAllMocks();
});

// ─── Missing Authorization header ─────────────────────────────────────────

describe('authenticateToken — missing Authorization header', () => {
  it('responds with 401 when Authorization header is absent', async () => {
    const { req, res, next } = makeMocks();

    await authenticateToken(req, res, next);

    expect(res._status).toBe(401);
  });

  it('does not call next() when Authorization header is absent', async () => {
    const { req, res, next } = makeMocks();

    await authenticateToken(req, res, next);

    expect(next).not.toHaveBeenCalled();
  });
});

// ─── Non-Bearer Authorization header ──────────────────────────────────────

describe('authenticateToken — Authorization header present but not Bearer format', () => {
  it('responds with 401 for Basic auth scheme', async () => {
    const { req, res, next } = makeMocks({ authorizationHeader: 'Basic abc123' });

    await authenticateToken(req, res, next);

    expect(res._status).toBe(401);
  });

  it('does not call next() for Basic auth scheme', async () => {
    const { req, res, next } = makeMocks({ authorizationHeader: 'Basic abc123' });

    await authenticateToken(req, res, next);

    expect(next).not.toHaveBeenCalled();
  });

  it('responds with 401 for a header that is just a token with no scheme', async () => {
    const { req, res, next } = makeMocks({ authorizationHeader: 'rawtoken' });

    await authenticateToken(req, res, next);

    expect(res._status).toBe(401);
  });
});

// ─── Expired token ─────────────────────────────────────────────────────────

describe('authenticateToken — expired token', () => {
  it('responds with 401 when verifyToken throws AuthenticationError for expired token', async () => {
    authService.verifyToken.mockImplementation(() => {
      throw new AuthenticationError('Invalid or expired token');
    });

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer expiredtoken123' });

    await authenticateToken(req, res, next);

    expect(res._status).toBe(401);
  });

  it('does not call next() when token is expired', async () => {
    authService.verifyToken.mockImplementation(() => {
      throw new AuthenticationError('Invalid or expired token');
    });

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer expiredtoken123' });

    await authenticateToken(req, res, next);

    expect(next).not.toHaveBeenCalled();
  });
});

// ─── Malformed / invalid token ─────────────────────────────────────────────

describe('authenticateToken — malformed or invalid token', () => {
  it('responds with 401 when verifyToken throws AuthenticationError for malformed token', async () => {
    authService.verifyToken.mockImplementation(() => {
      throw new AuthenticationError('Invalid or expired token');
    });

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer notavalidjwt' });

    await authenticateToken(req, res, next);

    expect(res._status).toBe(401);
  });

  it('does not call next() for malformed token', async () => {
    authService.verifyToken.mockImplementation(() => {
      throw new AuthenticationError('Invalid or expired token');
    });

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer notavalidjwt' });

    await authenticateToken(req, res, next);

    expect(next).not.toHaveBeenCalled();
  });
});

// ─── Valid token ───────────────────────────────────────────────────────────

describe('authenticateToken — valid token', () => {
  it('attaches decoded userId and role to req.user on valid token', async () => {
    const payload = { userId: 'user-abc-123', role: 'user' };
    authService.verifyToken.mockReturnValue(payload);

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer validtoken123' });

    await authenticateToken(req, res, next);

    expect(req.user).toEqual({ userId: 'user-abc-123', role: 'user' });
  });

  it('calls next() with no arguments on valid token', async () => {
    const payload = { userId: 'user-abc-123', role: 'user' };
    authService.verifyToken.mockReturnValue(payload);

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer validtoken123' });

    await authenticateToken(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it('calls verifyToken with the extracted Bearer token string', async () => {
    const payload = { userId: 'admin-456', role: 'admin' };
    authService.verifyToken.mockReturnValue(payload);

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer mytoken.abc.def' });

    await authenticateToken(req, res, next);

    expect(authService.verifyToken).toHaveBeenCalledWith('mytoken.abc.def');
  });

  it('attaches correct role for admin user', async () => {
    const payload = { userId: 'admin-456', role: 'admin' };
    authService.verifyToken.mockReturnValue(payload);

    const { req, res, next } = makeMocks({ authorizationHeader: 'Bearer admintoken' });

    await authenticateToken(req, res, next);

    expect(req.user.role).toBe('admin');
  });
});

// ─── requireAdmin ──────────────────────────────────────────────────────────

describe('requireAdmin — non-admin role: user', () => {
  it('calls next() with an AuthorizationError when req.user.role is "user"', () => {
    const req = { user: { userId: 'u1', role: 'user' } };
    const res = {};
    const next = vi.fn();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AuthorizationError);
    expect(err.statusCode).toBe(403);
  });
});

describe('requireAdmin — non-admin role: arbitrary string', () => {
  it('calls next() with an AuthorizationError when req.user.role is "moderator"', () => {
    const req = { user: { userId: 'u2', role: 'moderator' } };
    const res = {};
    const next = vi.fn();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AuthorizationError);
    expect(err.statusCode).toBe(403);
  });
});

describe('requireAdmin — no req.user (unauthenticated)', () => {
  it('calls next() with an AuthorizationError when req.user is undefined', () => {
    const req = {};
    const res = {};
    const next = vi.fn();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(AuthorizationError);
    expect(err.statusCode).toBe(403);
  });
});

describe('requireAdmin — admin role', () => {
  it('calls next() with no arguments when req.user.role is "admin"', () => {
    const req = { user: { userId: 'admin-1', role: 'admin' } };
    const res = {};
    const next = vi.fn();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it('does not call next() with an error when req.user.role is "admin"', () => {
    const req = { user: { userId: 'admin-1', role: 'admin' } };
    const res = {};
    const next = vi.fn();

    requireAdmin(req, res, next);

    const err = next.mock.calls[0]?.[0];
    expect(err).toBeUndefined();
  });
});
