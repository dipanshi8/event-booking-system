import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let replSet;

/**
 * Start an in-memory MongoDB replica set and connect Mongoose to it.
 * A single-node replica set is required so that multi-document transactions work.
 * Call this in a vitest `beforeAll` hook.
 */
export async function setupTestDB() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await mongoose.connect(uri);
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
