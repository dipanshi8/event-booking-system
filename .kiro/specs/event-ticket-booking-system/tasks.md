# Implementation Plan: Event Ticket Booking System

## Overview

Implement a full-stack event ticket booking system using Node.js/Express (backend), React/Vite/Tailwind (frontend), and MongoDB with replica set transactions. Every implementation subtask is preceded by a failing-test subtask, enforcing strict TDD: Red â†’ Green â†’ Refactor throughout.

## Tasks

- [x] 1. Project scaffolding and infrastructure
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
    - _Requirements: 15.1, 16.1â€“16.7_

  - [x] 1.4 Create centralized error handler middleware
    - Write failing unit tests for `errorHandler`: 500 response sanitizes message, 4xx responses forward `err.message`, development mode includes stack trace
    - Implement `src/middleware/errorHandler.js`
    - _Requirements: 16.1â€“16.7_

  - [x] 1.5 Set up integration test helpers (MongoMemoryReplSet)
    - Create `tests/helpers/db.js` with `beforeAll`/`afterAll`/`beforeEach` hooks using `MongoMemoryReplSet` for transaction support
    - Verify replica set is started and `mongoose.connect` succeeds in a smoke test
    - _Requirements: 18.4_

  - [x] 1.6 Initialize frontend project structure
    - Scaffold `frontend/` with Vite + React template: `npm create vite@latest frontend -- --template react`
    - Install Tailwind CSS and configure `tailwind.config.js` and `postcss.config.js`
    - Install `react-router-dom` and `axios`
    - Install dev dependencies for testing: `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`
    - Configure `vitest.config.js` with `environment: 'jsdom'` and `setupFiles` pointing to a test setup file that imports `@testing-library/jest-dom`
    - Add npm test scripts: `"test": "vitest --run"` and `"test:coverage": "vitest --run --coverage"`
    - Create directory structure: `src/pages/`, `src/components/`, `src/api/`, `src/context/`
    - _Requirements: (frontend baseline)_

- [x] 2. User model and authentication service
  - [x] 2.1 Write failing unit tests for User model
    - Test schema enforcement: unique email, lowercase/trim transform, password stored as hash, default role `'user'`, required fields
    - Test that duplicate email insert throws a MongoDB unique index error
    - _Requirements: 1.1, 1.2, 1.5_

  - [x] 2.2 Implement User Mongoose model
    - Define schema with fields: `email` (unique, lowercase, trimmed), `password` (bcrypt hash), `name`, `role` (enum `['user','admin']`, default `'user'`), timestamps
    - Add unique index on `email`
    - Implement in `src/models/User.js`
    - _Requirements: 1.1, 1.2, 1.5_

  - _Folded into consolidated property/integration tests (see Notes)_ 2.3 Write property test for user registration (Property 1)
    - **Property 1: User Registration Creates Normal User**
    - For any valid `(email, password â‰¥ 8 chars, name)`, `registerUser` creates a user with `role = 'user'` and a hashed password â‰  the plaintext
    - **Validates: Requirements 1.1, 1.5**

  - [x] 2.4 Write failing unit tests for `authService.registerUser`
    - Test happy path: returns `{ userId }`, user persisted with `role = 'user'`
    - Test 409 on duplicate email (Property 2)
    - Test 400 on invalid email format (Property 3)
    - Test 400 on password < 8 chars (Property 4)
    - Test 400 on missing required fields
    - _Requirements: 1.1â€“1.5_

  - [x] 2.5 Implement `authService.registerUser`
    - Validate email format (regex `local@domain.tld`) and password length â‰¥ 8
    - Hash password with `bcryptjs`
    - Insert user; catch MongoDB code 11000 and throw `ConflictError`
    - Return `{ userId }`
    - Implement in `src/services/authService.js`
    - _Requirements: 1.1â€“1.5_

  - _Folded into consolidated property/integration tests (see Notes)_ 2.6 Write property test for login JWT (Property 5)
    - **Property 5: Login Returns Valid JWT Containing User Data**
    - For any registered user, `loginUser` returns a JWT that decodes to include `userId` and `role`
    - **Validates: Requirements 2.1, 2.4**

  - [x] 2.7 Write failing unit tests for `authService.loginUser`
    - Test happy path: returns `{ token, user }` with correct JWT payload
    - Test 401 on unregistered email (Property 6)
    - Test 401 on wrong password (Property 7)
    - Test 400 on missing fields
    - _Requirements: 2.1â€“2.4_

  - [x] 2.8 Implement `authService.loginUser` and `authService.verifyToken`
    - Look up user by email; throw `AuthenticationError` if not found
    - Compare password with `bcrypt.compare`; throw `AuthenticationError` if mismatch
    - Sign JWT with `userId` and `role` in payload
    - Implement `verifyToken` to decode and return `{ userId, role }`; throw `AuthenticationError` on failure
    - _Requirements: 2.1â€“2.4, 17.1â€“17.4_

  - [x] 2.9 Checkpoint â€” Ensure all auth service tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Auth API endpoints and JWT middleware
  - [x] 3.1 Write failing unit tests for `authenticateToken` middleware
    - Test 401 on missing `Authorization` header
    - Test 401 on expired token
    - Test 401 on malformed token
    - Test that valid token attaches `{ userId, role }` to `req.user`
    - _Requirements: 17.1â€“17.4_

  - [x] 3.2 Implement `authenticateToken` middleware
    - Extract Bearer token from `Authorization` header
    - Call `authService.verifyToken`; on error return 401
    - Attach decoded payload to `req.user`
    - Implement in `src/middleware/auth.js`
    - _Requirements: 17.1â€“17.4_

  - [x] 3.3 Write failing unit tests for `requireAdmin` middleware
    - Test 403 when `req.user.role !== 'admin'`
    - Test pass-through when `req.user.role === 'admin'`
    - _Requirements: 4.6, 5.5, 6.3, 7.3, 16.3_

  - [x] 3.4 Implement `requireAdmin` middleware
    - Check `req.user.role`; throw `AuthorizationError` if not `'admin'`
    - Implement in `src/middleware/auth.js`
    - _Requirements: 4.6, 5.5, 6.3, 7.3, 16.3_

  - [x] 3.5 Write failing integration tests for `POST /auth/register`
    - Test 201 on valid input
    - Test 409 on duplicate email
    - Test 400 on invalid email format, short password, missing fields
    - _Requirements: 1.1â€“1.5_

  - [x] 3.6 Write failing integration tests for `POST /auth/login`
    - Test 200 with valid JWT on correct credentials
    - Test 401 on wrong email or wrong password
    - Test 400 on missing fields
    - _Requirements: 2.1â€“2.4_

  - [x] 3.7 Implement auth routes and controllers
    - Create `src/routes/auth.js` with `POST /auth/register` and `POST /auth/login`
    - Create `src/controllers/authController.js` delegating to `authService`
    - Add `validateRequest` middleware for request body schema checks
    - Wire routes into Express app in `src/app.js`
    - _Requirements: 1.1â€“1.5, 2.1â€“2.4_

  - [x] 3.8 Checkpoint â€” Ensure all auth endpoint and middleware tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Event model and event service
  - [x] 4.1 Write failing unit tests for Event model
    - Test schema: `eventCode` unique and uppercase, required fields, `price â‰¥ 0`, `totalCapacity > 0`, `availableSeats` between 0 and `totalCapacity`
    - Test duplicate `eventCode` insert throws unique index error
    - _Requirements: 4.1â€“4.5_

  - [x] 4.2 Implement Event Mongoose model
    - Define schema with fields: `eventCode` (unique, uppercase, trimmed), `name`, `date`, `venue`, `category`, `description`, `price` (â‰¥ 0), `totalCapacity` (positive integer), `availableSeats` (non-negative integer), timestamps
    - Add indexes: `{ eventCode: 1 }` unique; `{ date: 1 }`; `{ category: 1 }`; `{ venue: 1 }`; `{ price: 1 }`; compound `{ date: 1, category: 1, venue: 1 }`
    - Implement in `src/models/Event.js`
    - _Requirements: 4.1â€“4.5_

  - _Folded into consolidated property/integration tests (see Notes)_ 4.3 Write property test for event creation (Property 8)
    - **Property 8: Event Creation Initializes Available Seats**
    - For any valid event data with any positive integer `totalCapacity`, `createEvent` sets `availableSeats = totalCapacity`
    - **Validates: Requirements 4.1, 4.5**

  - _Folded into consolidated property/integration tests (see Notes)_ 4.4 Write property test for duplicate event code (Property 9)
    - **Property 9: Duplicate Event Code Rejection**
    - For any `eventCode` already in use, creating another event with that code returns a 409 Conflict
    - **Validates: Requirements 4.2**

  - [x] 4.5 Write failing unit tests for `eventService.createEvent`
    - Test happy path: event created with `availableSeats = totalCapacity`
    - Test 409 on duplicate `eventCode`
    - Test 400 on non-positive `totalCapacity`
    - Test 400 on negative `price`
    - Test 400 on missing required fields
    - _Requirements: 4.1â€“4.5_

  - [x] 4.6 Implement `eventService.createEvent`
    - Validate inputs; throw `ValidationError` on invalid data
    - Set `availableSeats = totalCapacity` on creation
    - Catch MongoDB code 11000 on `eventCode` and throw `ConflictError`
    - Implement in `src/services/eventService.js`
    - _Requirements: 4.1â€“4.5_

  - _Folded into consolidated property/integration tests (see Notes)_ 4.7 Write property test for capacity reduction guard (Property 22)
    - **Property 22: Capacity Reduction Below Confirmed Sales is Rejected**
    - For any event update where new `totalCapacity < confirmedSold`, `updateEvent` returns a 400 Bad Request with minimum allowed value
    - **Validates: Requirements 5.3_

  - [x] 4.8 Write failing unit tests for `eventService.updateEvent`
    - Test happy path: fields updated, `availableSeats` adjusted correctly when `totalCapacity` changes
    - Test 409 on `eventCode` conflict
    - Test 400 when new `totalCapacity < confirmedSold` (capacity reduction rule)
    - Test that updating `totalCapacity` to exactly the number of confirmed sold seats is accepted (boundary)
    - Test that updating `totalCapacity` to one less than confirmed sold seats is rejected with 400
    - Test that a concurrent booking and capacity update do not produce `availableSeats` outside [0, totalCapacity]
    - Test 404 on nonexistent event
    - _Requirements: 5.1â€“5.6_

  - [x] 4.9 Implement `eventService.updateEvent`
    - Accept partial updates of `{ name, date, venue, category, description, price, eventCode, totalCapacity }`
    - When updating `totalCapacity`: wrap the read + validate + update in a MongoDB transaction with a session
      - Fetch the event inside the transaction (session-locked read) to get the current `totalCapacity` and `availableSeats`
      - Compute `confirmedSold = currentTotalCapacity - currentAvailableSeats`
      - Reject with 400 if `newTotalCapacity < confirmedSold`, indicating the minimum allowed value
      - Adjust `availableSeats = newTotalCapacity - confirmedSold` on success
      - Note: without a transaction, a concurrent booking could decrement `availableSeats` between reading `confirmedSold` and writing the new `totalCapacity`, causing the invariant `0 â‰¤ availableSeats â‰¤ totalCapacity` to be violated
    - Catch MongoDB code 11000 on `eventCode` change and throw `ConflictError`
    - _Requirements: 5.1â€“5.6_

  - _Folded into consolidated property/integration tests (see Notes)_ 4.10 Write property test for seat addition (Property 10)
    - **Property 10: Seat Addition Increases Both Counters Exactly**
    - For any event and positive integer `seatsToAdd`, after `addSeatsToEvent` both `totalCapacity` and `availableSeats` increase by exactly `seatsToAdd`
    - **Validates: Requirements 6.1**

  - [x] 4.11 Write failing unit tests for `eventService.addSeatsToEvent`
    - Test happy path: `totalCapacity` and `availableSeats` both increase by `seatsToAdd`
    - Test 400 on `seatsToAdd = 0`
    - Test 400 on `seatsToAdd = -1` (negative)
    - Test 400 on `seatsToAdd = 1.5` (non-integer / decimal)
    - Test 404 on nonexistent event
    - _Requirements: 6.1â€“6.4_

  - [x] 4.12 Implement `eventService.addSeatsToEvent`
    - Validate `seatsToAdd > 0`; throw `ValidationError` otherwise
    - Use `findOneAndUpdate` with `$inc` on both `totalCapacity` and `availableSeats`
    - _Requirements: 6.1â€“6.4_

  - [x] 4.13 Write failing unit tests for `eventService.deleteEvent`
    - Test happy path: event deleted when no confirmed bookings
    - Test 409 when confirmed bookings exist (returns count)
    - Test 404 on nonexistent event
    - Test that a concurrent booking creation and event deletion do not leave the system in an inconsistent state (event deleted but booking created, or vice versa)
    - _Requirements: 7.1â€“7.4_

  - [x] 4.14 Implement `eventService.deleteEvent`
    - Open a MongoDB session and start a transaction
    - Use `Booking.countDocuments({ eventCode, status: 'confirmed' }, { session })` inside the transaction to count confirmed bookings
    - If count > 0, abort transaction and throw `EventHasBookingsError(count)`
    - Use `Event.deleteOne({ eventCode }, { session })` inside the transaction and commit
    - Note: using a transaction ensures that a booking creation that starts concurrently cannot insert between the count check and the delete, preventing silent over-deletion
    - _Requirements: 7.1â€“7.4_

  - _Folded into consolidated property/integration tests (see Notes)_ 4.15 Write property test for upcoming events filter (Property 11)
    - **Property 11: Upcoming Events Are Future-Only**
    - For any set of events with varying dates, `getUpcomingEvents` returns only events where `date > now`
    - **Validates: Requirements 8.1, 8.2**

  - _Folded into consolidated property/integration tests (see Notes)_ 4.16 Write property test for multi-criteria filtering (Property 12)
    - **Property 12: Multi-Criteria Filtering Uses AND Logic**
    - For any combination of active filters, every event in the result satisfies all filters simultaneously
    - **Validates: Requirements 9.6 (9.8)**

  - [x] 4.17 Write failing unit tests for `eventService.getUpcomingEvents` and `eventService.getEventByCode`
    - Test that only future events are returned
    - Test each filter parameter individually (search text, venue, category, date range, price range)
    - Test multiple filters are ANDed together
    - Test 404 for `getEventByCode` on nonexistent event
    - _Requirements: 8.1â€“8.3, 9.1â€“9.8_

  - [x] 4.18 Implement `eventService.getUpcomingEvents` and `eventService.getEventByCode`
    - Build MongoDB query: always filter `{ date: { $gt: new Date() } }`
    - Add optional filters: `$regex` for search, exact match for venue/category, `$gte/$lte` for date range, `$gte/$lte` for price range
    - `getEventByCode`: find by `eventCode`; throw `NotFoundError` if missing
    - _Requirements: 8.1â€“8.3, 9.1â€“9.8_

  - [x] 4.19 Checkpoint â€” Ensure all event service tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Event API endpoints
  - [x] 5.1 Write failing integration tests for admin event endpoints
    - `POST /events`: 201 on valid input, 409 on duplicate code, 400 on invalid fields, 401 without token, 403 for non-admin
    - `PUT /events/:eventCode`: 200 on valid update, 400 on capacity reduction below sold seats, 409 on code conflict, 404 on missing event
    - `PATCH /events/:eventCode/add-seats`: 200 on positive increment, 400 on non-positive, 401/403 checks
    - `DELETE /events/:eventCode`: 200 on empty event, 409 with booking count on event with confirmed bookings, 401/403 checks
    - _Requirements: 4.1â€“4.7, 5.1â€“5.6, 6.1â€“6.4, 7.1â€“7.4_

  - [x] 5.2 Write failing integration tests for public event endpoints
    - `GET /events`: returns only future events, filters work correctly for each parameter, multiple filters ANDed
    - `GET /events/:eventCode`: 200 with event data, 404 on missing code
    - _Requirements: 8.1â€“8.3, 9.1â€“9.8_

  - [x] 5.3 Implement event routes and controllers
    - Create `src/routes/events.js` with all six event endpoints
    - Create `src/controllers/eventController.js` delegating to `eventService`
    - Apply `authenticateToken` + `requireAdmin` to `POST`, `PUT`, `PATCH`, `DELETE` routes
    - Apply `validateRequest` middleware for request body and query parameter validation
    - Wire routes into `src/app.js`
    - _Requirements: 4.1â€“4.7, 5.1â€“5.6, 6.1â€“6.4, 7.1â€“7.4, 8.1â€“8.3, 9.1â€“9.8_

  - [x] 5.4 Checkpoint â€” Ensure all event endpoint tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Booking models (TDD: failing tests -> implementation)
  - [x] 6.1 Booking and BookingRequest Mongoose models
    - Write failing unit tests for Booking schema: required fields (`userId`, `eventCode`, `quantity`, `totalPrice`, `bookingTimestamp`, `status`, `eventSnapshot`), status enum `['confirmed','cancelled']`, default status `'confirmed'`, `eventSnapshot` sub-schema with required `name`, `date`, `venue`, `category`, `price`
    - Write failing unit tests for BookingRequest schema: required fields (`userId`, `eventCode`, `quantity`, `expiresAt`), compound unique index `{ userId, eventCode, quantity }` rejects duplicate insert, TTL index on `expiresAt` with `expireAfterSeconds: 0`
    - Implement `src/models/Booking.js` with indexes `{ userId: 1 }`, `{ eventCode: 1 }`, compound `{ userId: 1, bookingTimestamp: -1 }`
    - Implement `src/models/BookingRequest.js` with compound unique index and TTL index
    - Run targeted model unit tests red -> green; commit milestone
    - _Requirements: 10.4, 10.5, 12.2, 12.3, 14.2, 14.3_

- [x] 7. Booking creation service (TDD)
  - [x] 7.1 `bookingService.createBooking` unit tests and implementation
    - Write failing unit tests: happy path (booking created with status `'confirmed'`, `availableSeats` decremented by exactly `quantity`, `eventSnapshot` captured at booking time, `totalPrice = price * quantity`); 404 on nonexistent `eventCode`; 409 `InsufficientSeatsError`; 409 `DuplicateRequestError` for identical active request within 5 seconds; stale `BookingRequest` (`expiresAt` in the past) is reclaimed atomically and booking proceeds; two simultaneous identical requests resolve to exactly one success and one `DuplicateRequestError`; 400 on `quantity` of 0, -1, 2.5; failed booking (insufficient seats) leaves no stale `BookingRequest`
    - Implement `src/services/bookingService.js` `createBooking`: MongoDB session + transaction; insert `BookingRequest` with `expiresAt = now + 5000` inside the transaction; on code 11000 fetch existing request and either throw `DuplicateRequestError` (active) or delete-and-reinsert (stale reclaim); `findOneAndUpdate` on Event `{ eventCode, availableSeats: { $gte: quantity } }` with `{ $inc: { availableSeats: -quantity } }`, throwing `InsufficientSeatsError` on null; insert Booking with captured snapshot; commit, aborting and rolling back all writes on any failure
    - Run targeted unit tests red -> green; commit milestone
    - _Requirements: 10.1–10.8, 11.1–11.3, 12.1–12.5, 18.1, 18.3_

  - [x] 7.2 Property tests for booking creation
    - Property 13 (seat decrement exact) and Property 18 (duplicate request rejection) as tagged fast-check property tests against the service with mocked models; include tag comments `// Feature: event-ticket-booking-system, Property 13: ...` and `// Property 18: ...`
    - _Requirements: 10.3, 12.1_

- [x] 8. Booking cancellation and history service (TDD)
  - [x] 8.1 `cancelBooking` and `getUserBookings` unit tests and implementation
    - Write failing unit tests for `cancelBooking`: happy path (status `'cancelled'`, `cancellationTimestamp` set, `availableSeats` restored by exactly `quantity`, atomically in a transaction); 404 nonexistent booking; 403 when `userId` does not own the booking; 400 when event date is in the past; 409 when already cancelled
    - Write failing unit tests for `getUserBookings`: returns only the requesting user's bookings ordered by `bookingTimestamp` descending; `eventSnapshot` fields present; empty array when no bookings; never returns another user's bookings
    - Implement both functions in `src/services/bookingService.js` using the transaction pattern from `updateEvent`/`deleteEvent`
    - Property tests Property 19 (cancellation atomically restores seats) and Property 20 (booking history isolation) as tagged fast-check tests
    - Run targeted unit and property tests red -> green; commit milestone
    - _Requirements: 13.1–13.7, 14.1–14.5, 18.2, 18.3_

- [x] 9. Booking API endpoints and admin seed script (TDD)
  - [x] 9.1 Booking routes, controllers, and integration tests
    - Write failing integration tests: `POST /bookings` (201 with decremented seats, 404 nonexistent event, 409 insufficient seats, 409 duplicate request within 5 seconds, 400 quantity 0/-1/2.5, 401 without JWT); `DELETE /bookings/:bookingId` (200 with restored seats, 403 cancelling another user's booking, 400 past event, 409 already cancelled, 404 nonexistent, 401 without JWT); `GET /bookings/my-bookings` (200 with own bookings including `eventSnapshot`, empty array, 401 without JWT)
    - Implement `src/routes/bookings.js`, `src/controllers/bookingController.js`, wire into `src/app.js` with `authenticateToken` on all booking routes
    - Run targeted integration tests red -> green; commit milestone
    - _Requirements: 10.1–10.8, 12.1–12.5, 13.1–13.7, 14.1–14.5_

  - [x] 9.2 Admin seed script
    - Write failing tests: running the script creates a user with `role = 'admin'`; running twice is idempotent (no duplicate)
    - Implement `backend/scripts/seedAdmin.js` accepting email/password/name from env vars or CLI args, using `User.findOneAndUpdate` with `upsert: true`; not callable via any API endpoint
    - _Requirements: 3.1–3.3_

- [x] 10. Frontend foundation (TDD)
  - [x] 10.1 API client, auth context, routing and protected routes
    - Write failing tests: axios instance uses `VITE_API_BASE_URL`; request interceptor attaches `Authorization: Bearer <token>` when stored; 401 responses remove token and redirect to login; `ProtectedRoute` renders children with JWT and redirects to `/login` without; `AdminRoute` renders children for role `'admin'` and redirects to `/` otherwise; unauthenticated navigation to a protected route redirects to `/login`
    - Implement `frontend/src/api/client.js`, `frontend/src/context/AuthContext.jsx` (`login`, `logout`, `user`, `isAdmin`), routes in `App.jsx` for `/`, `/login`, `/register`, `/events/:eventCode`, `/bookings`, `/admin`, plus `ProtectedRoute` and `AdminRoute` components
    - Run frontend tests red -> green; commit milestone
    - _Requirements: 17.1–17.4_

- [x] 11. Frontend authentication pages (TDD)
  - [x] 11.1 Register and Login pages
    - Write failing tests: register form submits to `POST /auth/register` with inline validation errors (email format, password length) and 409 conflict message; login form submits to `POST /auth/login`, stores JWT, displays 401 message, redirects on success
    - Implement `RegisterPage.jsx`, `LoginPage.jsx`, `src/api/auth.js` (`register`, `login`)
    - Run frontend tests red -> green; commit milestone
    - _Requirements: 1.1–1.5, 2.1–2.4, 15.1_

- [x] 12. Frontend event listing and detail (TDD)
  - [x] 12.1 Events listing page and Event detail page
    - Write failing tests: listing calls `GET /events` on mount and renders upcoming events; filter inputs update query parameters and re-fetch; detail page calls `GET /events/:eventCode` with correct code and renders details including `availableSeats`; 404 renders an appropriate message
    - Implement `EventsPage.jsx` with filter controls (search, venue, category, date range, price range), `EventDetailPage.jsx` with book button, `src/api/events.js` (`getEvents`, `getEvent`)
    - Run frontend tests red -> green; commit milestone
    - _Requirements: 8.1–8.3, 9.1–9.8_

- [x] 13. Frontend booking flow and history (TDD)
  - [x] 13.1 Booking form, confirmation, history and cancellation
    - Write failing tests: booking form submits `POST /bookings` with correct `eventCode` and `quantity`, displays 409 insufficient-seats and duplicate-request messages, blocks non-positive quantity client-side; history page calls `GET /bookings/my-bookings` on mount, shows `eventSnapshot` name/date, quantity, `totalPrice`, status; cancel button only for confirmed bookings of future events; cancel click calls `DELETE /bookings/:bookingId`; 409 already-cancelled and 400 past-event errors display correctly
    - Implement `BookingForm.jsx`, booking confirmation view with `eventSnapshot` details, `BookingHistoryPage.jsx`, cancel confirmation modal calling `deleteBooking`, and `src/api/bookings.js` (`createBooking`, `deleteBooking`, `getMyBookings`)
    - Run frontend tests red -> green; commit milestone
    - _Requirements: 10.1–10.8, 12.1, 13.1–13.7, 14.1–14.3_

- [x] 14. Frontend admin dashboard (TDD)
  - [x] 14.1 Admin event management dashboard
    - Write failing tests: admin list shows all events including past ones with Create/Edit/Add Seats/Delete actions; Create Event form submits `POST /events` with required fields; Edit form pre-populates and submits `PUT /events/:eventCode`; Add Seats submits `PATCH /events/:eventCode/add-seats` with positive integer; delete shows 409 confirmed-booking count inline and removes event on success
    - Implement `AdminPage.jsx`, shared `EventForm.jsx`, `AddSeatsForm.jsx`, admin functions in `src/api/events.js` (`createEvent`, `updateEvent`, `addSeats`, `deleteEvent`) with inline API error display
    - Run the complete frontend suite; fix failures; commit milestone
    - _Requirements: 4.1–4.7, 5.1–5.6, 6.1–6.4, 7.1–7.4_

- [ ] 15. Backend end-to-end integration workflows (TDD)
  - [ ] 15.1 Critical workflow integration tests
    - Write failing integration tests, then verify green: complete user booking flow (register -> login -> fetch events -> book -> verify seats decremented -> history -> cancel -> verify seats restored); admin event lifecycle (admin login -> create -> update -> add seats -> user books -> delete blocked with 409 and booking count -> user cancels -> delete succeeds -> event absent from `GET /events`); concurrent booking protection (20 parallel `POST /bookings` on a limited-seat event: `availableSeats >= 0` and `sum(confirmed.quantity) = totalCapacity - availableSeats`); duplicate detection (identical `POST /bookings` within 5 seconds -> 409 with `DUPLICATE_REQUEST`; succeeds after the window); authorization boundaries (non-admin gets 403 on `POST`, `PUT`, `PATCH add-seats`, `DELETE` event routes; unauthenticated gets 401 on `POST /bookings` and `GET /bookings/my-bookings`; cross-user cancellation gets 403)
    - _Requirements: 1.1, 2.1, 4.1, 4.6–4.7, 5.1, 5.5–5.6, 6.1, 6.3–6.4, 7.1–7.2, 7.3–7.4, 10.1–10.6, 11.1–11.3, 12.1–12.5, 13.1–13.7, 14.1–14.5_

  - [ ] 15.2 Backend final verification
    - Ensure integration `beforeEach` clears all collections and admin users are seeded where needed; run the complete backend unit, property, and integration suites; fix any failures without weakening tests; commit milestone
    - _Requirements: 18.1–18.4_

- [ ] 16. Final verification and git history
  - [ ] 16.1 Full-stack verification and commit audit
    - Run the complete backend suites and the complete frontend suite; confirm exact pass counts
    - Verify git history contains meaningful feature-milestone commits covering backend services, API endpoints, admin seed, frontend pages, and final tests; add any missing milestone commits
    - Report final pass/fail counts for every suite

## Notes

- Sections 1–5 were completed under the original granular task plan; their checkboxes and execution history are preserved above and in `tasks.meta.json`
- Tasks marked with `*` in the original plan were optional property-test tasks; their properties are covered by the tagged fast-check property tests folded into tasks 7.2 and 8.1, and by the transaction/concurrency integration tests in task 15.1 (Properties 15, 16, 17, 22 are verified there)
- **TDD is mandatory**: within each consolidated task, write the failing tests first, confirm the expected failure, implement, then confirm green — do not write implementation code before the failing test exists
- Property-based tests use `fast-check` and must include the tag comment `// Feature: event-ticket-booking-system, Property N: <title>`
- Integration tests must use `MongoMemoryReplSet` (not a plain `MongoMemoryServer`) to support MongoDB multi-document transactions
- Run tests with `--run` flag (`vitest --run`) rather than watch mode
- Run targeted tests during development and full regression suites only at feature-group boundaries and final verification

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["5.4"] },
    { "id": 1, "tasks": ["6.1"] },
    { "id": 2, "tasks": ["7.1", "7.2"] },
    { "id": 3, "tasks": ["8.1"] },
    { "id": 4, "tasks": ["9.1", "9.2"] },
    { "id": 5, "tasks": ["10.1"] },
    { "id": 6, "tasks": ["11.1", "12.1"] },
    { "id": 7, "tasks": ["13.1"] },
    { "id": 8, "tasks": ["14.1"] },
    { "id": 9, "tasks": ["15.1"] },
    { "id": 10, "tasks": ["15.2"] },
    { "id": 11, "tasks": ["16.1"] }
  ]
}
```