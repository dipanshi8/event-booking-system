/**
 * Server entry point
 *
 * Loads environment variables, connects to MongoDB, then starts the Express
 * HTTP listener.  Handles graceful shutdown on SIGTERM/SIGINT and fatal
 * connection errors so the process exits with a non-zero code on failure.
 *
 * app.js is intentionally kept free of any listen() call so it can be
 * imported directly by integration-test suites without binding a port.
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';

const PORT = parseInt(process.env.PORT ?? '3000', 10);
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('[server] MONGODB_URI is not set. Check your .env file.');
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error('[server] JWT_SECRET is not set. Check your .env file.');
  process.exit(1);
}

// --- Connect to MongoDB ---
async function connectDB() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('[server] Connected to MongoDB');
  } catch (err) {
    console.error('[server] MongoDB connection failed:', err.message);
    process.exit(1);
  }
}

// Emit a warning on unexpected disconnection (Mongoose handles reconnect
// automatically; this just surfaces the event in logs).
mongoose.connection.on('disconnected', () => {
  console.warn('[server] MongoDB disconnected');
});

mongoose.connection.on('error', (err) => {
  console.error('[server] MongoDB error:', err.message);
});

// --- Start HTTP server ---
async function start() {
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log('[server] Listening on port ' + PORT + ' (' + (process.env.NODE_ENV ?? 'development') + ')');
  });

  // --- Graceful shutdown ---
  async function shutdown(signal) {
    console.log('[server] ' + signal + ' received — shutting down gracefully');
    server.close(async () => {
      try {
        await mongoose.disconnect();
        console.log('[server] MongoDB connection closed');
      } catch (err) {
        console.error('[server] Error closing MongoDB connection:', err.message);
      } finally {
        process.exit(0);
      }
    });

    // Force exit if still running after 10 s
    setTimeout(() => {
      console.error('[server] Forced exit after timeout');
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));
}

start();
