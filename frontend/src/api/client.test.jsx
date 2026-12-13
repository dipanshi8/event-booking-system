import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Storage keys mirrored from the implementation contract
const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

async function importClient() {
  vi.resetModules();
  return import('./client.js');
}

beforeEach(() => {
  localStorage.clear();
  window.history.pushState(null, '', '/');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('api client', () => {
  it('creates an axios instance whose baseURL comes from VITE_API_BASE_URL', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://api.test.local');
    const { default: api } = await importClient();
    expect(api.defaults.baseURL).toBe('http://api.test.local');
  });

  it('attaches Authorization: Bearer <token> when a token is stored', async () => {
    localStorage.setItem(TOKEN_KEY, 'jwt-abc');
    const { default: api } = await importClient();

    let captured;
    api.defaults.adapter = async (config) => {
      captured = config;
      return { status: 200, statusText: 'OK', data: {}, headers: {}, config };
    };

    await api.get('/events');
    expect(captured.headers.Authorization).toBe('Bearer jwt-abc');
  });

  it('omits the Authorization header when no token is stored', async () => {
    const { default: api } = await importClient();

    let captured;
    api.defaults.adapter = async (config) => {
      captured = config;
      return { status: 200, statusText: 'OK', data: {}, headers: {}, config };
    };

    await api.get('/events');
    expect(captured.headers.Authorization).toBeUndefined();
  });

  it('on a 401 response removes stored token/user and redirects to /login', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired-token');
    localStorage.setItem(USER_KEY, JSON.stringify({ userId: 'u1', role: 'user' }));

    const pushSpy = vi.spyOn(window.history, 'pushState');

    const { default: api } = await importClient();
    api.defaults.adapter = async (config) => {
      const err = new Error('Request failed with status code 401');
      err.config = config;
      err.response = {
        status: 401,
        statusText: 'Unauthorized',
        data: { message: 'Invalid or expired token' },
        headers: {},
        config,
      };
      throw err;
    };

    await expect(api.get('/bookings/my-bookings')).rejects.toThrow();

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
    expect(pushSpy).toHaveBeenCalled();
    const calls = pushSpy.mock.calls;
    expect(calls[calls.length - 1][2]).toBe('/login');
  });
});
