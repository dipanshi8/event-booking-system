/**
 * Admin seed script
 *
 * Creates (or refreshes) the bootstrap admin user. Safe to run repeatedly:
 * the write is an upsert keyed on email, so a second run updates the
 * existing document in place instead of creating a duplicate (Requirement 3.3).
 *
 * Configuration precedence (highest first):
 *   1. Explicit options passed programmatically (used by tests)
 *   2. CLI arguments:  node scripts/seedAdmin.js <email> <password> <name>
 *   3. Environment variables: ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME
 *
 * The password is hashed with bcrypt before persistence (Requirement 3.2),
 * and the seeded account always gets role 'admin' (Requirement 3.1).
 * This script is command-line/tooling only — it is never mounted on any
 * API route.
 *
 * Requirements: 3.1–3.3
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../src/models/User.js';

const BCRYPT_SALT_ROUNDS = 10;

/**
 * Read the CLI positional arguments (email, password, name).
 * Returns an object with only the arguments that were actually provided.
 */
function readCliArgs() {
  const [email, password, name] = process.argv.slice(2);
  const args = {};
  if (email) args.email = email;
  if (password) args.password = password;
  if (name) args.name = name;
  return args;
}

/**
 * Resolve the seed configuration from the available sources.
 * @param {object} [overrides] - Explicit values (used by tests / programmatic callers)
 * @returns {{ email: string, password: string, name: string }}
 * @throws {Error} when no email/password can be resolved at all
 */
export function resolveSeedConfig(overrides = {}) {
  const cli = readCliArgs();

  const email = overrides.email || cli.email || process.env.ADMIN_EMAIL;
  const password =
    overrides.password || cli.password || process.env.ADMIN_PASSWORD;
  const name = overrides.name || cli.name || process.env.ADMIN_NAME || 'Admin';

  if (!email || !password) {
    throw new Error(
      'Admin email and password are required: pass them as CLI arguments ' +
        '(node scripts/seedAdmin.js <email> <password> [name]) or set the ' +
        'ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME environment variables.'
    );
  }

  return { email, password, name };
}

/**
 * Upsert the admin user keyed on email.
 *
 * Uses findOneAndUpdate with upsert so repeated runs converge on a single
 * document (idempotent — Requirement 3.3) while refreshing the password
 * hash, name, and role each time.
 *
 * @param {object} [options] - Optional explicit { email, password, name }
 * @returns {Promise<object>} The persisted admin user document
 */
export async function seedAdmin(options = {}) {
  const { email, password, name } = resolveSeedConfig(options);

  const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  return User.findOneAndUpdate(
    { email },
    { $set: { email, password: hashedPassword, name, role: 'admin' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

/**
 * Standalone entry point: connect to MongoDB, seed, disconnect.
 */
export async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI must be set to run the admin seed script');
  }

  await mongoose.connect(uri);
  try {
    const admin = await seedAdmin();
    console.log(`Seeded admin user: ${admin.email} (role: ${admin.role})`);
    return admin;
  } finally {
    await mongoose.disconnect();
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
