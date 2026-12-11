import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { setupTestDB, teardownTestDB } from '../helpers/db.js';

describe('MongoMemoryReplSet smoke test', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('replica set starts and mongoose connects successfully', () => {
    // readyState 1 = connected
    expect(mongoose.connection.readyState).toBe(1);
  });

  it('connection has a valid host URI', () => {
    const host = mongoose.connection.host;
    expect(typeof host).toBe('string');
    expect(host.length).toBeGreaterThan(0);
  });

  it('supports basic CRUD operations (transaction-ready collection)', async () => {
    // Create an ad-hoc model to verify the connection actually works
    const TestModel = mongoose.model(
      'SmokeTest',
      new mongoose.Schema({ value: String }),
    );

    const doc = await TestModel.create({ value: 'hello' });
    expect(doc._id).toBeDefined();

    const found = await TestModel.findById(doc._id);
    expect(found.value).toBe('hello');

    await TestModel.deleteMany({});
    // Clean up the registered model so it doesn't bleed into other tests
    delete mongoose.connection.models['SmokeTest'];
  });
});
