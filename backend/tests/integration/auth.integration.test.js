/**
 * Integration tests for POST /auth/register
 *
 * These tests are intentionally FAILING because the route doesn't exist yet.
 * They form the "Red" step of the TDD cycle. Task 3.7 (implementing the
 * routes/controllers/app.js) is what will turn them Green.
 *
 * Requirements: 1.1–1.5
 */

import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearTestDB } from '../helpers/db.js';

// app.js does not exist yet — importing it will cause this module to throw,
// making every test in this file fail as expected.
import app from '../../src/app.js';

describe('POST /auth/register', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  // ------------------------------------------------------------------ //
  // 1.1 — Valid registration returns 201 with userId                     //
  // ------------------------------------------------------------------ //
  it('returns 201 and a userId on valid input', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'alice@example.com', password: 'password123', name: 'Alice' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('userId');
    // userId must be a non-empty string (MongoDB ObjectId serialized to string)
    expect(typeof res.body.userId).toBe('string');
    expect(res.body.userId.length).toBeGreaterThan(0);
  });

  // ------------------------------------------------------------------ //
  // 1.2 — Duplicate email returns 409 Conflict                          //
  // ------------------------------------------------------------------ //
  it('returns 409 when the email is already registered', async () => {
    const payload = { email: 'bob@example.com', password: 'password123', name: 'Bob' };

    // First registration — must succeed
    const first = await request(app).post('/auth/register').send(payload);
    expect(first.status).toBe(201);

    // Second registration with the same email — must conflict
    const second = await request(app).post('/auth/register').send(payload);
    expect(second.status).toBe(409);
  });

  // ------------------------------------------------------------------ //
  // 1.3 — Invalid email format returns 400 Bad Request                  //
  // ------------------------------------------------------------------ //
  it('returns 400 for an invalid email format', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'password123', name: 'Carol' });

    expect(res.status).toBe(400);
  });

  // ------------------------------------------------------------------ //
  // 1.4 — Password shorter than 8 characters returns 400                //
  // ------------------------------------------------------------------ //
  it('returns 400 when the password is shorter than 8 characters', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'dave@example.com', password: 'short', name: 'Dave' });

    expect(res.status).toBe(400);
  });

  // ------------------------------------------------------------------ //
  // Missing required fields — all return 400                            //
  // ------------------------------------------------------------------ //
  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ password: 'password123', name: 'Eve' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when password is missing', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'eve@example.com', name: 'Eve' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'frank@example.com', password: 'password123' });

    expect(res.status).toBe(400);
  });
});

/**
 * Integration tests for POST /auth/login
 *
 * These tests are intentionally FAILING because the route doesn't exist yet.
 * They form the "Red" step of the TDD cycle. Task 3.7 (implementing the
 * routes/controllers/app.js) is what will turn them Green.
 *
 * Requirements: 2.1–2.4
 */

import jwt from 'jsonwebtoken';

describe('POST /auth/login', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  // Helper: register a user so we have valid credentials to log in with
  async function registerUser(email = 'alice@example.com', password = 'password123', name = 'Alice') {
    const res = await request(app)
      .post('/auth/register')
      .send({ email, password, name });
    return res;
  }

  // ------------------------------------------------------------------ //
  // 2.1 — Valid credentials return 200 with token and user object        //
  // ------------------------------------------------------------------ //
  it('returns 200 with a token and user object on correct credentials', async () => {
    await registerUser();

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(typeof res.body.token).toBe('string');
    expect(res.body.token.length).toBeGreaterThan(0);

    expect(res.body).toHaveProperty('user');
    expect(res.body.user).toHaveProperty('userId');
    expect(res.body.user).toHaveProperty('email', 'alice@example.com');
    expect(res.body.user).toHaveProperty('name', 'Alice');
    expect(res.body.user).toHaveProperty('role');
    expect(typeof res.body.user.userId).toBe('string');
  });

  // ------------------------------------------------------------------ //
  // 2.4 — JWT payload contains userId and role                          //
  // ------------------------------------------------------------------ //
  it('returns a JWT that decodes to include userId and role', async () => {
    await registerUser();

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' });

    expect(res.status).toBe(200);

    const decoded = jwt.decode(res.body.token);
    expect(decoded).not.toBeNull();
    expect(decoded).toHaveProperty('userId');
    expect(decoded).toHaveProperty('role');
    expect(typeof decoded.userId).toBe('string');
    expect(typeof decoded.role).toBe('string');
  });

  // ------------------------------------------------------------------ //
  // 2.2 — Unregistered email returns 401 Unauthorized                   //
  // ------------------------------------------------------------------ //
  it('returns 401 when the email is not registered', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });

    expect(res.status).toBe(401);
  });

  // ------------------------------------------------------------------ //
  // 2.3 — Wrong password returns 401 Unauthorized                       //
  // ------------------------------------------------------------------ //
  it('returns 401 when the password is incorrect', async () => {
    await registerUser();

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'wrongpassword' });

    expect(res.status).toBe(401);
  });

  // ------------------------------------------------------------------ //
  // Missing required fields — all return 400                            //
  // ------------------------------------------------------------------ //
  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ password: 'password123' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when password is missing', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'alice@example.com' });

    expect(res.status).toBe(400);
  });
});
