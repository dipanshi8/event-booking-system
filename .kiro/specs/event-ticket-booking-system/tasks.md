# Implementation Plan: Event Ticket Booking System

## Overview

Implement a full-stack event ticket booking system using Node.js/Express (backend), React/Vite/Tailwind (frontend), and MongoDB with replica set transactions. Every implementation subtask is preceded by a failing-test subtask, enforcing strict TDD: Red → Green → Refactor throughout.

## Tasks

- [ ] 1. Project scaffolding and infrastructure
  - [x] 1.1 Initialize backend project structure
    - Create `backend/` directory with `package.json` for Node.js/Express
    - Install dependencies: `express`, `mongoose`, `bcryptjs`, `jsonwebtoken`, `dotenv`, `cors`
    - Install dev dependencies: `vitest`, `supertest`, `fast-check`, `mongodb-memory-server`, `@types/*`
    - Create directory structure: `src/routes/`, `src/controllers/`, `src/services/`, `src/models/`, `src/middleware/`, `src/errors/`
    - Add `vitest.config.js` with separate configs for unit, property, and integration test suites
    - Add npm scripts: `test:unit`, `test:property`, `test:integration`, `test:coverage`
    - _Requirements: 18.4_

  - [x] 1.2 Create Docker Compose file for MongoDB replica set
    - Write `docker-compose.yml` with `mongo` service (`mongod --replSet rs0`) and `mongo-init` service that runs `rs.initiate()`
    - Add health check on `mongo` and `depends_on` condition on `mongo-init`
    - Document connection string `mongodb://localhost:27017/?replicaSet=rs0` in `.env.example`
    - _Requirements: 18.4_

  - [x] 1.3 Create shared error classes
    - Write failing unit tests for each error class: `AppError`, `ValidationError`, `AuthenticationError`, `AuthorizationError`, `NotFoundError`, `ConflictError`, `InsufficientSeatsError`, `DuplicateRequestError`, `EventHasBookingsError`
    - Verify each class sets `statusCode`, `code`, and `details` correctly
    - Implement all custom error classes in `src/errors/index.js`
    - _Requirements: 15.1, 16.1–16.7_

  - [x] 1.4 Create centralized error handler middleware
    - Write failing unit tests for `errorHandler`: 500 response sanitizes message, 4xx responses forward `err.message`, development mode includes stack trace
    - Implement `src/middleware/errorHandler.js`
    - _Requirements: 16.1–16.7_

  - [ ] 1.5 Set up integration test helpers (MongoMemoryReplSet)
    - Create `tests/helpers/db.js` with `beforeAll`/`afterAll`/`beforeEach` hooks using `MongoMemoryReplSet` for transaction support
    - Verify replica set is started and `mongoose.connect` succeeds in a smoke test
    - _Requirements: 18.4_

  - [ ] 1.6 Initialize frontend project structure
    - Scaffold `frontend/` with Vite + React template: `npm create vite@latest frontend -- --template react`
    - Install Tailwind CSS and configure `tailwind.config.js` and `postcss.config.js`
    - Install `react-router-dom` and `axios`
    - Install dev dependencies for testing: `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`
    - Configure `vitest.config.js` with `environment: 'jsdom'` and `setupFiles` pointing to a test setup file that imports `@testing-library/jest-dom`
    - Add npm test scripts: `"test": "vitest --run"` and `"test:coverage": "vitest --run --coverage"`
    - Create directory structure: `src/pages/`, `src/components/`, `src/api/`, `src/context/`
    - _Requirements: (frontend baseline)_

- [ ] 2. User model and authentication service
  - [ ] 2.1 Write failing unit tests for User model
    - Test schema enforcement: unique email, lowercase/trim transform, password stored as hash, default role `'user'`, required fields
    - Test that duplicate email insert throws a MongoDB unique index error
    - _Requirements: 1.1, 1.2, 1.5_

  - [ ] 2.2 Implement User Mongoose model
    - Define schema with fields: `email` (unique, lowercase, trimmed), `password` (bcrypt hash), `name`, `role` (enum `['user','admin']`, default `'user'`), timestamps
    - Add unique index on `email`
    - Implement in `src/models/User.js`
    - _Requirements: 1.1, 1.2, 1.5_

  - [ ]* 2.3 Write property test for user registration (Property 1)
    - **Property 1: User Registration Creates Normal User**
    - For any valid `(email, password ≥ 8 chars, name)`, `registerUser` creates a user with `role = 'user'` and a hashed password ≠ the plaintext
    - **Validates: Requirements 1.1, 1.5**

  - [ ] 2.4 Write failing unit tests for `authService.registerUser`
    - Test happy path: returns `{ userId }`, user persisted with `role = 'user'`
    - Test 409 on duplicate email (Property 2)
    - Test 400 on invalid email format (Property 3)
    - Test 400 on password < 8 chars (Property 4)
    - Test 400 on missing required fields
    - _Requirements: 1.1–1.5_

  - [ ] 2.5 Implement `authService.registerUser`
    - Validate email format (regex `local@domain.tld`) and password length ≥ 8
    - Hash password with `bcryptjs`
    - Insert user; catch MongoDB code 11000 and throw `ConflictError`
    - Return `{ userId }`
    - Implement in `src/services/authService.js`
    - _Requirements: 1.1–1.5_

  - [ ]* 2.6 Write property test for login JWT (Property 5)
    - **Property 5: Login Returns Valid JWT Containing User Data**
    - For any registered user, `loginUser` returns a JWT that decodes to include `userId` and `role`
    - **Validates: Requirements 2.1, 2.4**

  - [ ] 2.7 Write failing unit tests for `authService.loginUser`
    - Test happy path: returns `{ token, user }` with correct JWT payload
    - Test 401 on unregistered email (Property 6)
    - Test 401 on wrong password (Property 7)
    - Test 400 on missing fields
    - _Requirements: 2.1–2.4_

  - [ ] 2.8 Implement `authService.loginUser` and `authService.verifyToken`
    - Look up user by email; throw `AuthenticationError` if not found
    - Compare password with `bcrypt.compare`; throw `AuthenticationError` if mismatch
    - Sign JWT with `userId` and `role` in payload
    - Implement `verifyToken` to decode and return `{ userId, role }`; throw `AuthenticationError` on failure
    - _Requirements: 2.1–2.4, 17.1–17.4_

  - [ ] 2.9 Checkpoint — Ensure all auth service tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 3. Auth API endpoints and JWT middleware
  - [ ] 3.1 Write failing unit tests for `authenticateToken` middleware
    - Test 401 on missing `Authorization` header
    - Test 401 on expired token
    - Test 401 on malformed token
    - Test that valid token attaches `{ userId, role }` to `req.user`
    - _Requirements: 17.1–17.4_

  - [ ] 3.2 Implement `authenticateToken` middleware
    - Extract Bearer token from `Authorization` header
    - Call `authService.verifyToken`; on error return 401
    - Attach decoded payload to `req.user`
    - Implement in `src/middleware/auth.js`
    - _Requirements: 17.1–17.4_

  - [ ] 3.3 Write failing unit tests for `requireAdmin` middleware
    - Test 403 when `req.user.role !== 'admin'`
    - Test pass-through when `req.user.role === 'admin'`
    - _Requirements: 4.6, 5.5, 6.3, 7.3, 16.3_

  - [ ] 3.4 Implement `requireAdmin` middleware
    - Check `req.user.role`; throw `AuthorizationError` if not `'admin'`
    - Implement in `src/middleware/auth.js`
    - _Requirements: 4.6, 5.5, 6.3, 7.3, 16.3_

  - [ ] 3.5 Write failing integration tests for `POST /auth/register`
    - Test 201 on valid input
    - Test 409 on duplicate email
    - Test 400 on invalid email format, short password, missing fields
    - _Requirements: 1.1–1.5_

  - [ ] 3.6 Write failing integration tests for `POST /auth/login`
    - Test 200 with valid JWT on correct credentials
    - Test 401 on wrong email or wrong password
    - Test 400 on missing fields
    - _Requirements: 2.1–2.4_

  - [ ] 3.7 Implement auth routes and controllers
    - Create `src/routes/auth.js` with `POST /auth/register` and `POST /auth/login`
    - Create `src/controllers/authController.js` delegating to `authService`
    - Add `validateRequest` middleware for request body schema checks
    - Wire routes into Express app in `src/app.js`
    - _Requirements: 1.1–1.5, 2.1–2.4_

  - [ ] 3.8 Checkpoint — Ensure all auth endpoint and middleware tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Event model and event service
  - [ ] 4.1 Write failing unit tests for Event model
    - Test schema: `eventCode` unique and uppercase, required fields, `price ≥ 0`, `totalCapacity > 0`, `availableSeats` between 0 and `totalCapacity`
    - Test duplicate `eventCode` insert throws unique index error
    - _Requirements: 4.1–4.5_

  - [ ] 4.2 Implement Event Mongoose model
    - Define schema with fields: `eventCode` (unique, uppercase, trimmed), `name`, `date`, `venue`, `category`, `description`, `price` (≥ 0), `totalCapacity` (positive integer), `availableSeats` (non-negative integer), timestamps
    - Add indexes: `{ eventCode: 1 }` unique; `{ date: 1 }`; `{ category: 1 }`; `{ venue: 1 }`; `{ price: 1 }`; compound `{ date: 1, category: 1, venue: 1 }`
    - Implement in `src/models/Event.js`
    - _Requirements: 4.1–4.5_

  - [ ]* 4.3 Write property test for event creation (Property 8)
    - **Property 8: Event Creation Initializes Available Seats**
    - For any valid event data with any positive integer `totalCapacity`, `createEvent` sets `availableSeats = totalCapacity`
    - **Validates: Requirements 4.1, 4.5**

  - [ ]* 4.4 Write property test for duplicate event code (Property 9)
    - **Property 9: Duplicate Event Code Rejection**
    - For any `eventCode` already in use, creating another event with that code returns a 409 Conflict
    - **Validates: Requirements 4.2**

  - [ ] 4.5 Write failing unit tests for `eventService.createEvent`
    - Test happy path: event created with `availableSeats = totalCapacity`
    - Test 409 on duplicate `eventCode`
    - Test 400 on non-positive `totalCapacity`
    - Test 400 on negative `price`
    - Test 400 on missing required fields
    - _Requirements: 4.1–4.5_

  - [ ] 4.6 Implement `eventService.createEvent`
    - Validate inputs; throw `ValidationError` on invalid data
    - Set `availableSeats = totalCapacity` on creation
    - Catch MongoDB code 11000 on `eventCode` and throw `ConflictError`
    - Implement in `src/services/eventService.js`
    - _Requirements: 4.1–4.5_

  - [ ]* 4.7 Write property test for capacity reduction guard (Property 22)
    - **Property 22: Capacity Reduction Below Confirmed Sales is Rejected**
    - For any event update where new `totalCapacity < confirmedSold`, `updateEvent` returns a 400 Bad Request with minimum allowed value
    - **Validates: Requirements 5.3_

  - [ ] 4.8 Write failing unit tests for `eventService.updateEvent`
    - Test happy path: fields updated, `availableSeats` adjusted correctly when `totalCapacity` changes
    - Test 409 on `eventCode` conflict
    - Test 400 when new `totalCapacity < confirmedSold` (capacity reduction rule)
    - Test that updating `totalCapacity` to exactly the number of confirmed sold seats is accepted (boundary)
    - Test that updating `totalCapacity` to one less than confirmed sold seats is rejected with 400
    - Test that a concurrent booking and capacity update do not produce `availableSeats` outside [0, totalCapacity]
    - Test 404 on nonexistent event
    - _Requirements: 5.1–5.6_

  - [ ] 4.9 Implement `eventService.updateEvent`
    - Accept partial updates of `{ name, date, venue, category, description, price, eventCode, totalCapacity }`
    - When updating `totalCapacity`: wrap the read + validate + update in a MongoDB transaction with a session
      - Fetch the event inside the transaction (session-locked read) to get the current `totalCapacity` and `availableSeats`
      - Compute `confirmedSold = currentTotalCapacity - currentAvailableSeats`
      - Reject with 400 if `newTotalCapacity < confirmedSold`, indicating the minimum allowed value
      - Adjust `availableSeats = newTotalCapacity - confirmedSold` on success
      - Note: without a transaction, a concurrent booking could decrement `availableSeats` between reading `confirmedSold` and writing the new `totalCapacity`, causing the invariant `0 ≤ availableSeats ≤ totalCapacity` to be violated
    - Catch MongoDB code 11000 on `eventCode` change and throw `ConflictError`
    - _Requirements: 5.1–5.6_

  - [ ]* 4.10 Write property test for seat addition (Property 10)
    - **Property 10: Seat Addition Increases Both Counters Exactly**
    - For any event and positive integer `seatsToAdd`, after `addSeatsToEvent` both `totalCapacity` and `availableSeats` increase by exactly `seatsToAdd`
    - **Validates: Requirements 6.1**

  - [ ] 4.11 Write failing unit tests for `eventService.addSeatsToEvent`
    - Test happy path: `totalCapacity` and `availableSeats` both increase by `seatsToAdd`
    - Test 400 on `seatsToAdd = 0`
    - Test 400 on `seatsToAdd = -1` (negative)
    - Test 400 on `seatsToAdd = 1.5` (non-integer / decimal)
    - Test 404 on nonexistent event
    - _Requirements: 6.1–6.4_

  - [ ] 4.12 Implement `eventService.addSeatsToEvent`
    - Validate `seatsToAdd > 0`; throw `ValidationError` otherwise
    - Use `findOneAndUpdate` with `$inc` on both `totalCapacity` and `availableSeats`
    - _Requirements: 6.1–6.4_

  - [ ] 4.13 Write failing unit tests for `eventService.deleteEvent`
    - Test happy path: event deleted when no confirmed bookings
    - Test 409 when confirmed bookings exist (returns count)
    - Test 404 on nonexistent event
    - Test that a concurrent booking creation and event deletion do not leave the system in an inconsistent state (event deleted but booking created, or vice versa)
    - _Requirements: 7.1–7.4_

  - [ ] 4.14 Implement `eventService.deleteEvent`
    - Open a MongoDB session and start a transaction
    - Use `Booking.countDocuments({ eventCode, status: 'confirmed' }, { session })` inside the transaction to count confirmed bookings
    - If count > 0, abort transaction and throw `EventHasBookingsError(count)`
    - Use `Event.deleteOne({ eventCode }, { session })` inside the transaction and commit
    - Note: using a transaction ensures that a booking creation that starts concurrently cannot insert between the count check and the delete, preventing silent over-deletion
    - _Requirements: 7.1–7.4_

  - [ ]* 4.15 Write property test for upcoming events filter (Property 11)
    - **Property 11: Upcoming Events Are Future-Only**
    - For any set of events with varying dates, `getUpcomingEvents` returns only events where `date > now`
    - **Validates: Requirements 8.1, 8.2**

  - [ ]* 4.16 Write property test for multi-criteria filtering (Property 12)
    - **Property 12: Multi-Criteria Filtering Uses AND Logic**
    - For any combination of active filters, every event in the result satisfies all filters simultaneously
    - **Validates: Requirements 9.6 (9.8)**

  - [ ] 4.17 Write failing unit tests for `eventService.getUpcomingEvents` and `eventService.getEventByCode`
    - Test that only future events are returned
    - Test each filter parameter individually (search text, venue, category, date range, price range)
    - Test multiple filters are ANDed together
    - Test 404 for `getEventByCode` on nonexistent event
    - _Requirements: 8.1–8.3, 9.1–9.8_

  - [ ] 4.18 Implement `eventService.getUpcomingEvents` and `eventService.getEventByCode`
    - Build MongoDB query: always filter `{ date: { $gt: new Date() } }`
    - Add optional filters: `$regex` for search, exact match for venue/category, `$gte/$lte` for date range, `$gte/$lte` for price range
    - `getEventByCode`: find by `eventCode`; throw `NotFoundError` if missing
    - _Requirements: 8.1–8.3, 9.1–9.8_

  - [ ] 4.19 Checkpoint — Ensure all event service tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Event API endpoints
  - [ ] 5.1 Write failing integration tests for admin event endpoints
    - `POST /events`: 201 on valid input, 409 on duplicate code, 400 on invalid fields, 401 without token, 403 for non-admin
    - `PUT /events/:eventCode`: 200 on valid update, 400 on capacity reduction below sold seats, 409 on code conflict, 404 on missing event
    - `PATCH /events/:eventCode/add-seats`: 200 on positive increment, 400 on non-positive, 401/403 checks
    - `DELETE /events/:eventCode`: 200 on empty event, 409 with booking count on event with confirmed bookings, 401/403 checks
    - _Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4_

  - [ ] 5.2 Write failing integration tests for public event endpoints
    - `GET /events`: returns only future events, filters work correctly for each parameter, multiple filters ANDed
    - `GET /events/:eventCode`: 200 with event data, 404 on missing code
    - _Requirements: 8.1–8.3, 9.1–9.8_

  - [ ] 5.3 Implement event routes and controllers
    - Create `src/routes/events.js` with all six event endpoints
    - Create `src/controllers/eventController.js` delegating to `eventService`
    - Apply `authenticateToken` + `requireAdmin` to `POST`, `PUT`, `PATCH`, `DELETE` routes
    - Apply `validateRequest` middleware for request body and query parameter validation
    - Wire routes into `src/app.js`
    - _Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4, 8.1–8.3, 9.1–9.8_

  - [ ] 5.4 Checkpoint — Ensure all event endpoint tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Booking and BookingRequest models
  - [ ] 6.1 Write failing unit tests for Booking model
    - Test schema: required fields (`userId`, `eventCode`, `quantity`, `totalPrice`, `bookingTimestamp`, `status`, `eventSnapshot`), status enum `['confirmed','cancelled']`, default status `'confirmed'`
    - Test `eventSnapshot` sub-schema: required fields `name`, `date`, `venue`, `category`, `price`
    - _Requirements: 10.4, 10.5, 14.2, 14.3_

  - [ ] 6.2 Implement Booking Mongoose model
    - Define schema with all fields including `eventSnapshot` sub-document
    - Add indexes: `{ userId: 1 }`, `{ eventCode: 1 }`, compound `{ userId: 1, bookingTimestamp: -1 }`
    - Implement in `src/models/Booking.js`
    - _Requirements: 10.4, 10.5, 14.2, 14.3_

  - [ ] 6.3 Write failing unit tests for BookingRequest model
    - Test schema: required fields (`userId`, `eventCode`, `quantity`, `expiresAt`)
    - Test compound unique index on `{ userId, eventCode, quantity }` rejects duplicate insert
    - Test TTL index defined on `expiresAt` with `expireAfterSeconds: 0`
    - _Requirements: 12.2, 12.3_

  - [ ] 6.4 Implement BookingRequest Mongoose model
    - Define schema with fields: `userId`, `eventCode`, `quantity`, `expiresAt`, `createdAt`
    - Add compound unique index `{ userId: 1, eventCode: 1, quantity: 1 }` unique
    - Add TTL index `{ expiresAt: 1 }` with `expireAfterSeconds: 0`
    - Implement in `src/models/BookingRequest.js`
    - _Requirements: 12.2, 12.3_

- [ ] 7. Booking service — creation
  - [ ]* 7.1 Write property test for seat decrement (Property 13)
    - **Property 13: Booking Decreases Available Seats by Exactly Quantity**
    - For any successful booking with quantity `Q`, `availableSeats` decreases by exactly `Q`
    - **Validates: Requirements 10.3**

  - [ ]* 7.2 Write property test for concurrent booking safety (Property 15)
    - **Property 15: Concurrent Bookings Never Produce Negative Available Seats**
    - Spawn up to 20 parallel `createBooking` calls on the same event; after all settle, `availableSeats >= 0`
    - **Validates: Requirements 11.1, 11.2**

  - [ ]* 7.3 Write property test for capacity equation (Property 16)
    - **Property 16: Capacity Equation Invariant**
    - After any sequence of bookings: `sum(confirmedBooking.quantity) = totalCapacity - availableSeats`
    - **Validates: Requirements 11.3**

  - [ ]* 7.4 Write property test for available seats bounds (Property 17)
    - **Property 17: Available Seats Bounded by Capacity**
    - At any point: `0 ≤ availableSeats ≤ totalCapacity`
    - **Validates: Requirements 11.1, 11.3, 6.1**

  - [ ]* 7.5 Write property test for duplicate booking rejection (Property 18)
    - **Property 18: Duplicate Booking Request Rejection**
    - For any `(userId, eventCode, quantity)`, submitting an identical request within 5 seconds returns a 409 Conflict
    - **Validates: Requirements 12.1**

  - [ ] 7.6 Write failing unit tests for `bookingService.createBooking`
    - Test happy path: booking created, `availableSeats` decremented, `eventSnapshot` captured at booking time
    - Test 404 on nonexistent `eventCode`
    - Test 409 on insufficient seats
    - Test 409 on duplicate request within 5 seconds
    - Test that a stale BookingRequest (expiresAt in the past, TTL not yet deleted) is treated as expired and the booking proceeds
    - Test that two simultaneous identical requests (simulated with Promise.all) result in exactly one success and one DuplicateRequestError
    - Test 400 on `quantity = 0`
    - Test 400 on `quantity = -1` (negative)
    - Test 400 on `quantity = 2.5` (non-integer / decimal)
    - Test that a failed booking (insufficient seats) does NOT leave a stale BookingRequest
    - _Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5_

  - [ ] 7.7 Implement `bookingService.createBooking`
    - Open MongoDB session and start transaction
    - Attempt to insert `BookingRequest` with `expiresAt = Date.now() + 5000` inside the transaction
    - On MongoDB error code 11000 (duplicate key): fetch the existing `BookingRequest` document by `{ userId, eventCode, quantity }`
      - If the existing document's `expiresAt > now`: throw `DuplicateRequestError` (active duplicate)
      - If the existing document's `expiresAt <= now`: delete it and re-insert a fresh `BookingRequest` (atomic reclaim — the unique index prevents any concurrent request from inserting between the delete and re-insert within the same transaction)
      - This handles stale records left by TTL's ~60s async sweep without relying on TTL timing
    - All duplicate guard operations (delete + re-insert of stale record OR the initial insert) happen inside the transaction; if seat allocation or booking creation subsequently fails, everything rolls back
    - `findOneAndUpdate` on Event `{ eventCode, availableSeats: { $gte: quantity } }` → `{ $inc: { availableSeats: -quantity } }`; if null throw `InsufficientSeatsError`
    - Insert Booking with `status: 'confirmed'` and captured `eventSnapshot`
    - Commit transaction; on any error abort transaction (rolls back all writes including any BookingRequest insert)
    - Implement in `src/services/bookingService.js`
    - _Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5, 18.1, 18.3_

  - [ ] 7.8 Checkpoint — Ensure all booking creation tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Booking service — cancellation and history
  - [ ]* 8.1 Write property test for cancellation atomicity (Property 19)
    - **Property 19: Cancellation Atomically Restores Seats**
    - For any confirmed booking with quantity `Q`, cancelling it increases `availableSeats` by exactly `Q` and sets `status = 'cancelled'` atomically
    - **Validates: Requirements 13.1, 13.2**

  - [ ]* 8.2 Write property test for booking history isolation (Property 20)
    - **Property 20: Booking History Isolation**
    - For any two distinct users A and B, `getUserBookings(B._id)` never returns bookings belonging to A
    - **Validates: Requirements 14.4 (14.5)**

  - [ ] 8.3 Write failing unit tests for `bookingService.cancelBooking`
    - Test happy path: booking status set to `'cancelled'`, `cancellationTimestamp` set, `availableSeats` restored
    - Test 404 on nonexistent booking
    - Test 403 when `userId` does not own the booking
    - Test 400 when event date is in the past
    - Test 409 when booking is already cancelled
    - _Requirements: 13.1–13.7_

  - [ ] 8.4 Implement `bookingService.cancelBooking`
    - Open MongoDB session and start transaction
    - Fetch booking; throw `NotFoundError` if missing; throw `AuthorizationError` if `userId` mismatch
    - Check event date > now; throw `ValidationError` if past event
    - `findOneAndUpdate` on Booking `{ _id, status: 'confirmed' }` → `{ status: 'cancelled', cancellationTimestamp: now }`; if null throw `ConflictError` (already cancelled)
    - `findOneAndUpdate` on Event `{ eventCode }` → `{ $inc: { availableSeats: +quantity } }`
    - Commit transaction; on error abort
    - _Requirements: 13.1–13.7, 18.2, 18.3_

  - [ ] 8.5 Write failing unit tests for `bookingService.getUserBookings`
    - Test returns all bookings for the user ordered by `bookingTimestamp` descending
    - Test that `eventSnapshot` fields are present in each returned booking
    - Test returns empty array when user has no bookings
    - Test does not return other users' bookings
    - _Requirements: 14.1–14.5_

  - [ ] 8.6 Implement `bookingService.getUserBookings`
    - Query `Booking.find({ userId }).sort({ bookingTimestamp: -1 })`
    - Return bookings with all fields including `eventSnapshot`
    - _Requirements: 14.1–14.5_

  - [ ] 8.7 Checkpoint — Ensure all booking service tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Booking API endpoints
  - [ ]* 9.1 Write property test for non-admin access (Property 21)
    - **Property 21: Non-Admin Access Returns 403**
    - For any request where a user with `role = 'user'` targets an admin-only endpoint, response is 403
    - **Validates: Requirements 4.6, 5.5, 6.3, 7.3, 16.3**

  - [ ] 9.2 Write failing integration tests for `POST /bookings`
    - Test 201 on successful booking (verify `availableSeats` decremented)
    - Test 404 on nonexistent event
    - Test 409 on insufficient seats
    - Test 409 on duplicate request within 5 seconds
    - Test 400 on `quantity = 0`, `quantity = -1`, and `quantity = 2.5`
    - Test 401 without JWT
    - _Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5_

  - [ ] 9.3 Write failing integration tests for `DELETE /bookings/:bookingId`
    - Test 200 with refunded seats on valid cancellation
    - Test 403 when cancelling another user's booking
    - Test 400 on past event
    - Test 409 on already-cancelled booking
    - Test 404 on nonexistent booking
    - Test 401 without JWT
    - _Requirements: 13.1–13.7_

  - [ ] 9.4 Write failing integration tests for `GET /bookings/my-bookings`
    - Test 200 returns only the requesting user's bookings with `eventSnapshot` fields
    - Test returns empty array when no bookings
    - Test 401 without JWT
    - _Requirements: 14.1–14.5_

  - [ ] 9.5 Implement booking routes and controllers
    - Create `src/routes/bookings.js` with `POST /bookings`, `DELETE /bookings/:bookingId`, `GET /bookings/my-bookings`
    - Create `src/controllers/bookingController.js` delegating to `bookingService`
    - Apply `authenticateToken` to all booking routes
    - Add `validateRequest` middleware for `POST /bookings` body
    - Wire routes into `src/app.js`
    - _Requirements: 10.1–10.8, 13.1–13.7, 14.1–14.5_

  - [ ] 9.6 Checkpoint — Ensure all booking endpoint tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Admin seed script
  - [ ] 10.1 Write a test that verifies the seed script creates an admin account
    - Test that running the script creates a user with `role = 'admin'`
    - Test that the script is idempotent (running twice does not create a duplicate)
    - _Requirements: 3.1_

  - [ ] 10.2 Implement admin seed script
    - Create `backend/scripts/seedAdmin.js`
    - Accept admin email, password, and name from environment variables or CLI arguments
    - Use `User.findOneAndUpdate` with `upsert: true` so the script is idempotent
    - Script must NOT be callable through any API endpoint
    - _Requirements: 3.1–3.3_

- [ ] 11. Frontend — project setup and routing
  - [ ] 11.1 Write failing tests for API client module
    - Test that `axios` instance uses `VITE_API_BASE_URL` base URL
    - Test that request interceptor attaches `Authorization: Bearer <token>` when token is in storage
    - Test that 401 responses trigger token removal and redirect to login
    - _Requirements: 17.1–17.4_

  - [ ] 11.2 Implement API client and auth context
    - Create `src/api/client.js` with `axios` instance and interceptors for auth header injection and 401 handling
    - Create `src/context/AuthContext.jsx` with `AuthProvider` storing JWT and user data, exposing `login`, `logout`, `user`, `isAdmin`
    - _Requirements: 17.1–17.4_

  - [ ] 11.3 Write failing tests for routing and protected route components
    - Write failing tests for `ProtectedRoute` component: renders children when JWT is present in context; redirects to `/login` when no JWT
    - Write failing tests for `AdminRoute` component: renders children when user role is `'admin'`; redirects to `/` when role is `'user'`
    - Write failing test: navigating to a protected route without auth redirects to `/login`
    - _Requirements: (frontend routing)_

  - [ ] 11.4 Implement routing and protected routes
    - Set up `react-router-dom` routes in `src/App.jsx`
    - Create `ProtectedRoute` component: redirects to `/login` if no JWT
    - Create `AdminRoute` component: redirects to `/` if user is not admin
    - Define routes: `/`, `/login`, `/register`, `/events/:eventCode`, `/bookings`, `/admin`
    - _Requirements: (frontend routing)_

- [ ] 12. Frontend — authentication pages
  - [ ] 12.1 Write failing tests for Register page
    - Test form submission calls `POST /auth/register`
    - Test validation errors display inline (email format, password length)
    - Test 409 conflict message displays correctly
    - _Requirements: 1.1–1.5, 15.1_

  - [ ] 12.2 Write failing tests for Login page
    - Test form submission calls `POST /auth/login` and stores JWT
    - Test 401 error displays appropriate message
    - _Requirements: 2.1–2.4_

  - [ ] 12.3 Implement Register and Login pages
    - Create `src/pages/RegisterPage.jsx` with form, inline validation, and error display
    - Create `src/pages/LoginPage.jsx` with form, error display, and redirect on success
    - Create `src/api/auth.js` with `register(data)` and `login(data)` functions
    - _Requirements: 1.1–1.5, 2.1–2.4_

- [ ] 13. Frontend — event listing and filtering
  - [ ] 13.1 Write failing tests for Events listing page
    - Test that `GET /events` is called on mount and upcoming events are rendered
    - Test that filter inputs update query parameters and re-fetch
    - Test that past events are not shown (backend-enforced, verify UI renders response correctly)
    - _Requirements: 8.1–8.3, 9.1–9.8_

  - [ ] 13.2 Write failing tests for Event detail page
    - Test that `GET /events/:eventCode` is called with the correct code
    - Test that event details are displayed including `availableSeats`
    - Test 404 handling displays appropriate message
    - _Requirements: 8.3_

  - [ ] 13.3 Implement Events listing and Event detail pages
    - Create `src/pages/EventsPage.jsx` with event cards and filter sidebar (search, venue, category, date range, price range)
    - Create `src/pages/EventDetailPage.jsx` showing full event details and book button
    - Create `src/api/events.js` with `getEvents(filters)` and `getEvent(eventCode)` functions
    - _Requirements: 8.1–8.3, 9.1–9.8_

- [ ] 14. Frontend — booking flow
  - [ ] 14.1 Write failing tests for Booking form
    - Test that submitting the form calls `POST /bookings` with correct `eventCode` and `quantity`
    - Test 409 insufficient seats message is displayed
    - Test 409 duplicate request message is displayed
    - Test 400 non-positive quantity is blocked by form validation
    - _Requirements: 10.1–10.8, 12.1_

  - [ ] 14.2 Implement Booking form component and confirmation
    - Create `src/components/BookingForm.jsx` with quantity input, submit button, and inline error display
    - On success, navigate to booking confirmation view showing booking details and `eventSnapshot`
    - Create `src/api/bookings.js` with `createBooking(data)` function
    - _Requirements: 10.1–10.8_

- [ ] 15. Frontend — booking history and cancellation
  - [ ] 15.1 Write failing tests for Booking History page
    - Test that `GET /bookings/my-bookings` is called on mount
    - Test that each booking shows `eventSnapshot` name, date, quantity, totalPrice, status
    - Test that cancel button appears only for confirmed bookings of future events
    - _Requirements: 14.1–14.3_

  - [ ] 15.2 Write failing tests for cancellation flow
    - Test that clicking cancel calls `DELETE /bookings/:bookingId`
    - Test that 409 (already cancelled) and 400 (past event) errors display correctly
    - _Requirements: 13.1–13.7_

  - [ ] 15.3 Implement Booking History page
    - Create `src/pages/BookingHistoryPage.jsx` displaying user's bookings with `eventSnapshot` fields
    - Conditionally render cancel button only for confirmed + upcoming event bookings
    - Add cancel confirmation modal; on confirm call `deleteBooking(bookingId)`
    - Add `deleteBooking(bookingId)` to `src/api/bookings.js`
    - _Requirements: 13.1–13.7, 14.1–14.3_

- [ ] 16. Frontend — admin dashboard
  - [ ] 16.1 Write failing tests for Admin dashboard event list
    - Test that all events (past and future) are shown to admins
    - Test that Create Event, Edit, Add Seats, and Delete buttons are present
    - _Requirements: 4.1, 5.1, 6.1, 7.1_

  - [ ] 16.2 Write failing tests for admin event forms
    - Test Create Event form submits to `POST /events` with all required fields
    - Test Edit Event form pre-populates fields and submits to `PUT /events/:eventCode`
    - Test Add Seats form submits to `PATCH /events/:eventCode/add-seats` with positive integer
    - Test Delete: 409 response (event has bookings) displays confirmed booking count; successful delete removes event from list
    - _Requirements: 4.1–4.5, 5.1–5.3, 6.1–6.2, 7.1–7.2_

  - [ ] 16.3 Implement Admin dashboard
    - Create `src/pages/AdminPage.jsx` with event management table and action buttons
    - Create `src/components/EventForm.jsx` (shared for Create and Edit)
    - Create `src/components/AddSeatsForm.jsx`
    - Wire all forms to `src/api/events.js` adding `createEvent`, `updateEvent`, `addSeats`, `deleteEvent` functions
    - Display API errors inline in forms
    - _Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4_

  - [ ] 16.4 Checkpoint — Ensure all frontend tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 17. End-to-end integration tests
  - [ ] 17.1 Write failing integration tests for the complete user booking flow
    - Register user → login → fetch events → book tickets → verify `availableSeats` decremented → view booking history → cancel booking → verify `availableSeats` restored
    - _Requirements: 1.1, 2.1, 10.1–10.4, 13.1–13.2, 14.1–14.3_

  - [ ] 17.2 Write failing integration tests for admin event lifecycle
    - Login as admin → create event → update event → add seats → register and login a user → user books tickets → admin attempts delete (expect 409 with booking count) → user cancels their booking via `DELETE /bookings/:bookingId` → admin retries delete (expect 200) → verify event is gone from `GET /events`
    - _Requirements: 4.1, 5.1, 6.1, 7.1–7.2_

  - [ ] 17.3 Write failing integration tests for concurrent booking protection
    - Spawn 20 parallel `POST /bookings` for the same event with limited seats; after all settle verify `availableSeats >= 0` and `sum(confirmedBookings.quantity) = totalCapacity - availableSeats`
    - _Requirements: 11.1–11.3_

  - [ ] 17.4 Write failing integration tests for duplicate booking detection
    - Submit identical `POST /bookings` twice within 5 seconds; verify second returns 409 with `DUPLICATE_REQUEST` code
    - Submit same booking again after 5 seconds; verify it succeeds (or fails only on seat availability)
    - _Requirements: 12.1–12.5_

  - [ ] 17.5 Write failing integration tests for authorization boundaries
    - Non-admin user attempts `POST /events`, `PUT /events/:code`, `PATCH /events/:code/add-seats`, `DELETE /events/:code`; each returns 403
    - Unauthenticated request to `POST /bookings`, `GET /bookings/my-bookings`; each returns 401
    - User attempts to cancel another user's booking; returns 403
    - _Requirements: 4.6–4.7, 5.5–5.6, 6.3–6.4, 7.3–7.4, 10.6, 13.3, 13.6_

  - [ ] 17.6 Implement any remaining integration test plumbing and run full suite
    - Ensure `beforeEach` cleans all collections between tests
    - Ensure admin user is seeded in integration test setup where needed
    - Fix any failures discovered during the full run
    - _Requirements: 18.1–18.4_

  - [ ] 17.7 Final checkpoint — All tests pass
    - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- **TDD is mandatory**: every implementation subtask must be preceded by its corresponding failing-test subtask — do not write implementation code before the test exists and fails
- Property-based tests use `fast-check` with `numRuns: 100` minimum and must include the tag comment `// Feature: event-ticket-booking-system, Property N: <title>`
- Integration tests must use `MongoMemoryReplSet` (not a plain `MongoMemoryServer`) to support MongoDB multi-document transactions
- Run tests with `--run` flag (`vitest --run`) rather than watch mode
- Checkpoints validate incremental progress; stop and confirm with the user if any test is failing for an unexpected reason

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.6"] },
    { "id": 2, "tasks": ["1.4", "1.5"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2"] },
    { "id": 5, "tasks": ["2.3", "2.4"] },
    { "id": 6, "tasks": ["2.5"] },
    { "id": 7, "tasks": ["2.6", "2.7"] },
    { "id": 8, "tasks": ["2.8"] },
    { "id": 9, "tasks": ["2.9"] },
    { "id": 10, "tasks": ["3.1", "3.3"] },
    { "id": 11, "tasks": ["3.2", "3.4"] },
    { "id": 12, "tasks": ["3.5", "3.6"] },
    { "id": 13, "tasks": ["3.7"] },
    { "id": 14, "tasks": ["3.8"] },
    { "id": 15, "tasks": ["4.1"] },
    { "id": 16, "tasks": ["4.2"] },
    { "id": 17, "tasks": ["4.3", "4.4", "4.5"] },
    { "id": 18, "tasks": ["4.6"] },
    { "id": 19, "tasks": ["4.7", "4.8"] },
    { "id": 20, "tasks": ["4.9"] },
    { "id": 21, "tasks": ["4.10", "4.11"] },
    { "id": 22, "tasks": ["4.12"] },
    { "id": 23, "tasks": ["4.13"] },
    { "id": 24, "tasks": ["4.14"] },
    { "id": 25, "tasks": ["4.15", "4.16", "4.17"] },
    { "id": 26, "tasks": ["4.18"] },
    { "id": 27, "tasks": ["4.19"] },
    { "id": 28, "tasks": ["5.1", "5.2"] },
    { "id": 29, "tasks": ["5.3"] },
    { "id": 30, "tasks": ["5.4"] },
    { "id": 31, "tasks": ["6.1"] },
    { "id": 32, "tasks": ["6.2"] },
    { "id": 33, "tasks": ["6.3"] },
    { "id": 34, "tasks": ["6.4"] },
    { "id": 35, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5", "7.6"] },
    { "id": 36, "tasks": ["7.7"] },
    { "id": 37, "tasks": ["7.8"] },
    { "id": 38, "tasks": ["8.1", "8.2", "8.3"] },
    { "id": 39, "tasks": ["8.4"] },
    { "id": 40, "tasks": ["8.5"] },
    { "id": 41, "tasks": ["8.6"] },
    { "id": 42, "tasks": ["8.7"] },
    { "id": 43, "tasks": ["9.1", "9.2", "9.3", "9.4"] },
    { "id": 44, "tasks": ["9.5"] },
    { "id": 45, "tasks": ["9.6"] },
    { "id": 46, "tasks": ["10.1"] },
    { "id": 47, "tasks": ["10.2"] },
    { "id": 48, "tasks": ["11.1"] },
    { "id": 49, "tasks": ["11.2"] },
    { "id": 50, "tasks": ["11.3"] },
    { "id": 51, "tasks": ["11.4"] },
    { "id": 52, "tasks": ["12.1", "12.2"] },
    { "id": 53, "tasks": ["12.3"] },
    { "id": 54, "tasks": ["13.1"] },
    { "id": 55, "tasks": ["13.2"] },
    { "id": 56, "tasks": ["13.3"] },
    { "id": 57, "tasks": ["14.1"] },
    { "id": 58, "tasks": ["14.2"] },
    { "id": 59, "tasks": ["15.1", "15.2"] },
    { "id": 60, "tasks": ["15.3"] },
    { "id": 61, "tasks": ["16.1", "16.2"] },
    { "id": 62, "tasks": ["16.3"] },
    { "id": 63, "tasks": ["16.4"] },
    { "id": 64, "tasks": ["17.1", "17.2", "17.3", "17.4", "17.5"] },
    { "id": 65, "tasks": ["17.6"] },
    { "id": 66, "tasks": ["17.7"] }
  ]
}
```
