import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
// Importing the models here registers them on the shared mongoose connection
// before any test runs, so the index sync below covers every suite that uses
// this helper — including suites that seed data through those models.
import '../../src/models/User.js';
import '../../src/models/Event.js';
import '../../src/models/Booking.js';
import '../../src/models/BookingRequest.js';

let replSet;

/**
 * Start an in-memory MongoDB replica set and connect Mongoose to it.
 * A single-node replica set is required so that multi-document transactions work.
 * Call this in a vitest `beforeAll` hook.
 *
 * After connecting, every registered model's indexes are synchronized
 * (awaited to completion). This is what makes unique-index assertions such as
 * the User duplicate-email (code 11000) tests deterministic: without an
 * awaited index build, Mongoose's background autoIndex creation can still be
 * in flight when the first documents are inserted, so a duplicate insert can
 * succeed instead of throwing E11000. Synchronizing here removes that race
 * for the whole suite, not just for isolated runs.
 */
export async function setupTestDB() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await mongoose.connect(uri);

  // Build all declared indexes (unique, compound, TTL) before any insert.
  for (const modelName of mongoose.connection.modelNames()) {
    const model = mongoose.connection.model(modelName);
    await model.syncIndexes();
  }
}

/**
 * Disconnect Mongoose and stop the in-memory replica set.
 * Call this in a vitest `afterAll` hook.
 */
export async function teardownTestDB() {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
}

/**
 * Delete every document in every collection without dropping the collections
 * themselves (preserving indexes). Call this in a vitest `beforeEach` hook to
 * start each test with a clean database.
 */
export async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}
