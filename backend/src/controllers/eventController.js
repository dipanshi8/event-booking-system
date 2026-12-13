/**
 * Event controller
 *
 * Thin HTTP layer: extracts request data, delegates to eventService,
 * and formats the response.
 *
 * Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4, 8.1–8.3, 9.1–9.8
 */

import * as eventService from '../services/eventService.js';

/**
 * GET /events
 * Returns upcoming events, optionally filtered by query params.
 * With ?includePast=1 (admin only) returns ALL events, past included.
 */
export async function getEvents(req, res, next) {
  try {
    const { search, venue, category, startDate, endDate, minPrice, maxPrice } = req.query;

    const filters = {};
    if (search) filters.search = search;
    if (venue) filters.venue = venue;
    if (category) filters.category = category;
    if (startDate) filters.startDate = startDate;
    if (endDate) filters.endDate = endDate;
    if (minPrice !== undefined) filters.minPrice = Number(minPrice);
    if (maxPrice !== undefined) filters.maxPrice = Number(maxPrice);

    // Admin-only full listing (guarded by requireIncludePastAdmin middleware)
    const includePast = req.query.includePast === '1' || req.query.includePast === 'true';

    const events = await eventService.getUpcomingEvents(filters, { includePast });
    res.status(200).json(events);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /events/:eventCode
 * Returns a single event by its eventCode.
 */
export async function getEventByCode(req, res, next) {
  try {
    const event = await eventService.getEventByCode(req.params.eventCode);
    res.status(200).json(event);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /events
 * Creates a new event (admin only).
 */
export async function createEvent(req, res, next) {
  try {
    const event = await eventService.createEvent(req.body);
    res.status(201).json(event);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /events/:eventCode
 * Updates an existing event (admin only).
 */
export async function updateEvent(req, res, next) {
  try {
    const event = await eventService.updateEvent(req.params.eventCode, req.body);
    res.status(200).json(event);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /events/:eventCode/add-seats
 * Adds seats to an existing event (admin only).
 */
export async function addSeats(req, res, next) {
  try {
    const event = await eventService.addSeatsToEvent(req.params.eventCode, req.body.seatsToAdd);
    res.status(200).json(event);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /events/:eventCode
 * Deletes an event (admin only).
 */
export async function deleteEvent(req, res, next) {
  try {
    const result = await eventService.deleteEvent(req.params.eventCode);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
