/**
 * Express application
 *
 * Configures middleware and mounts route handlers.
 * Does NOT call app.listen — that belongs in server.js.
 *
 * Requirements: 1.1–1.5, 2.1–2.4
 */

import express from 'express';
import cors from 'cors';
import authRouter from './routes/auth.js';
import eventsRouter from './routes/events.js';
import bookingsRouter from './routes/bookings.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

// --- Global middleware ---
app.use(cors());
app.use(express.json());

// --- Routes ---
app.use('/auth', authRouter);
app.use('/events', eventsRouter);
app.use('/bookings', bookingsRouter);

// --- Error handler (must be last) ---
app.use(errorHandler);

export default app;
