# Design Document: Event Ticket Booking System

## Overview

The Event Ticket Booking System is a full-stack web application enabling users to discover and book tickets for events while providing administrators with tools to manage events. The system ensures data integrity through MongoDB multi-document transactions, prevents overselling under concurrent load, and maintains secure authentication and authorization.

**Core Capabilities:**
- User registration, login, and JWT-based authentication
- Admin-managed event lifecycle (create, edit, add seats, delete)
- Event discovery with multi-criteria filtering
- Ticket booking with concurrency protection and duplicate prevention
- Booking cancellation and history tracking
- Role-based access control (normal users vs admins)

**Technology Stack:**
- Frontend: React with Vite and Tailwind CSS
- Backend: Node.js and Express.js
- Database: MongoDB (replica set for transaction support) with Mongoose ODM
- Authentication: JWT (JSON Web Tokens)
- Testing: Vitest (unit and property tests), Supertest (integration tests), fast-check (property-based testing)

**Key Design Principles:**
- Test-Driven Development (TDD): write failing test first, implement minimal code, confirm passing
- Atomic multi-document operations using MongoDB transactions to ensure all-or-nothing writes
- Concurrency-safe duplicate detection using MongoDB unique indexes (no external cache required)
- Stateless authentication using JWT
- Clear separation of concerns: routes → controllers → services → models
- Denormalized event snapshot in booking records to preserve history after event edits or deletion
- Consistent HTTP status codes: 400 for format/validation errors, 409 for state conflicts

## Architecture

### High-Level Architecture

The system follows a three-tier architecture:

```
┌─────────────────────────────────────────────────────┐
│                   Frontend Layer                     │
│              (React + Vite + Tailwind)              │
│  - Authentication forms                              │
│  - Event listing and filtering                       │
│  - Admin event management dashboard                  │
│  - Booking interface and confirmation                │
│  - User booking history                              │
└─────────────────┬───────────────────────────────────┘
                  │ HTTP/HTTPS (REST API)
                  │ JWT Token in Authorization Header
┌─────────────────▼───────────────────────────────────┐
│                   Backend Layer                      │
│              (Node.js + Express.js)                 │
│  ┌─────────────────────────────────────────────┐   │
│  │  API Routes                                  │   │
│  │  - /auth (registration, login)              │   │
│  │  - /events (CRUD, filtering)                │   │
│  │  - /bookings (create, cancel, history)      │   │
│  └────────────────┬────────────────────────────┘   │
│                   │                                  │
│  ┌────────────────▼─────────────────────────────┐  │
│  │  Middleware Layer                             │  │
│  │  - authenticateToken (JWT validation)        │  │
│  │  - requireAdmin (role check)                 │  │
│  │  - validateRequest (schema validation)       │  │
│  │  - errorHandler (centralized error format)   │  │
│  └────────────────┬─────────────────────────────┘  │
│                   │                                  │
│  ┌────────────────▼─────────────────────────────┐  │
│  │  Controllers                                  │  │
│  │  - authController                            │  │
│  │  - eventController                           │  │
│  │  - bookingController                         │  │
│  └────────────────┬─────────────────────────────┘  │
│                   │                                  │
│  ┌────────────────▼─────────────────────────────┐  │
│  │  Services (Business Logic)                   │  │
│  │  - authService                               │  │
│  │  - eventService                              │  │
│  │  - bookingService                            │  │
│  └────────────────┬─────────────────────────────┘  │
│                   │                                  │
└───────────────────┼──────────────────────────────────┘
                    │ Mongoose ODM + Transactions
┌───────────────────▼──────────────────────────────────┐
│                   Database Layer                      │
│           (MongoDB Replica Set required              │
│            for multi-document transactions)          │
│  - users collection                                   │
│  - events collection                                  │
│  - bookings collection                                │
│  - bookingRequests collection (duplicate guard)      │
└──────────────────────────────────────────────────────┘
```

**Why a Replica Set?** MongoDB multi-document transactions require a replica set (or sharded cluster). Without one, calling `session.startTransaction()` throws `MongoServerError: Transaction numbers are only allowed on a replica set member or mongos`. A single-node replica set is sufficient for development and testing.

### Local Development: Replica Set Setup

Two options are supported. Docker Compose is preferred because it requires no manual `rs.initiate()` step.

**Option A — Docker Compose (preferred)**

```yaml
# docker-compose.yml
version: "3.8"
services:
  mongo:
    image: mongo:7
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
    ports:
      - "27017:27017"
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 5s
      timeout: 5s
      retries: 10
  mongo-init:
    image: mongo:7
    depends_on:
      mongo:
        condition: service_healthy
    entrypoint: >
      mongosh --host mongo --eval
      "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'mongo:27017' }] })"
    restart: "no"
```

Connect with: `mongodb://localhost:27017/?replicaSet=rs0`

**Option B — Bare mongod**

```bash
mongod --replSet rs0 --dbpath /data/db
# Then in a separate shell:
mongosh --eval "rs.initiate()"
```

**Test database requirement:** Integration tests must also target a replica set. Use [`mongodb-memory-server`](https://github.com/nodkz/mongodb-memory-server) with its `replicaSet` option enabled, which spawns an in-memory single-node replica set suitable for CI without any external service.

```javascript
// Example: in-memory replica set for integration tests
import { MongoMemoryReplSet } from 'mongodb-memory-server';
const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const uri = replSet.getUri();
// Pass uri to mongoose.connect(...)
```

### Request Flow: Ticket Booking (Transactional)

The booking flow illustrates the transactional pattern used throughout the system. **All three operations — duplicate guard insert, seat decrement, and booking creation — happen inside a single MongoDB transaction. If any step fails, the entire transaction rolls back, including the BookingRequest insert, allowing the user to retry immediately without hitting a stale duplicate guard.**

1. Frontend sends `POST /bookings` with `Authorization: Bearer <token>` and `{ eventCode, quantity }`
2. `authenticateToken` middleware validates JWT and attaches `{ userId, role }` to `req.user`
3. `validateRequest` middleware checks input format
4. `bookingController` calls `bookingService.createBooking(userId, eventCode, quantity)`
5. `bookingService` **opens a MongoDB session and starts a transaction**, which wraps all three operations:
   - Insert into `bookingRequests` as a duplicate guard with `expiresAt = Date.now() + 5000`
     - If the unique index fires (code 11000):
       - Fetch the existing document
       - If `expiresAt > now`: throw `DuplicateRequestError` (409), abort transaction
       - If `expiresAt <= now`: treat as expired (TTL hasn't cleaned up yet), continue
   - `findOneAndUpdate` on the event: `{ eventCode, availableSeats: { $gte: quantity } }` → `{ $inc: { availableSeats: -quantity } }`
   - If update returns `null` (no matching document): throw `InsufficientSeatsError` (409), abort transaction
   - Insert booking document with status `'confirmed'` and a denormalized event snapshot
   - Commit transaction
6. **If any step within the transaction throws, the transaction is aborted and all three writes — the BookingRequest insert, the seat decrement, and the booking insert — are rolled back atomically.** This means a failed booking (e.g., insufficient seats or database error) never leaves a stranded duplicate-guard entry. The user is free to retry immediately.
7. Response returns the created booking (201)

**Critical: Why explicit `expiresAt` check is needed**

MongoDB's TTL index runs a background sweep approximately every 60 seconds. An expired document may remain in the collection for up to a minute after `expiresAt` has passed. If the application relies solely on the unique index error without checking `expiresAt`, a user whose booking legitimately failed could be blocked from retrying for up to 60 seconds. The explicit `expiresAt > now` check makes the 5-second window authoritative at the application level. TTL deletion is only for eventual cleanup, not for real-time expiry enforcement.

### Request Flow: Booking Cancellation (Transactional)

1. Frontend sends `DELETE /bookings/:bookingId` with `Authorization: Bearer <token>`
2. `authenticateToken` middleware validates JWT
3. `bookingController` calls `bookingService.cancelBooking(bookingId, userId)`
4. `bookingService` opens a session and transaction:
   - Find booking; verify ownership and that event is in the future
   - `findOneAndUpdate` on booking: `{ _id, status: 'confirmed' }` → `{ status: 'cancelled', cancellationTimestamp: now }`
   - If update returns `null`: booking was already cancelled (concurrent cancel) → throw `ConflictError` (409), abort
   - `findOneAndUpdate` on event: `{ eventCode }` → `{ $inc: { availableSeats: +quantity } }`
   - Commit transaction
5. Both writes succeed or neither does
6. Response returns 200 with refunded seats count

### Request Flow: Event Deletion

Admins may only delete an event when it has **no confirmed bookings**. If confirmed bookings exist, the service returns a 409 Conflict with a clear message indicating the number of confirmed bookings. This prevents silent data loss and forces an explicit decision (cancel all bookings before deleting). The rationale: silently cascading cancellations on deletion hides a significant user-impacting action; requiring manual cleanup makes the admin aware.

**Decision rationale:** Auto-cancellation on delete was considered but rejected for an assessment-scoped project because it requires notifying users and handling refunds, which are out of scope. Blocking deletion is the safest default.

## Components and Interfaces

### HTTP Status Code Conventions

| Code | Meaning | When to use |
|------|---------|-------------|
| 200 | OK | Successful read or update |
| 201 | Created | Successful resource creation |
| 400 | Bad Request | Invalid format, missing fields, wrong data types, business-rule validation failures (e.g., capacity reduction below confirmed sold seats) |
| 401 | Unauthorized | Missing, expired, or invalid JWT token; wrong credentials |
| 403 | Forbidden | Authenticated user lacks the required role or does not own the resource |
| 404 | Not Found | Requested resource does not exist |
| 409 | Conflict | State conflict: duplicate email, duplicate eventCode, duplicate booking request, insufficient seats, attempt to cancel already-cancelled booking, attempt to delete event with confirmed bookings |
| 500 | Internal Server Error | Unhandled exceptions, database connection failures |

**Key distinctions:**
- `400` is for *what you sent is wrong* (format, type, missing field, capacity reduction below sold seats).
- `409` is for *what you sent is valid but conflicts with current state* (email already taken, no seats left, event code exists, event has bookings).

### Backend API Endpoints

#### Authentication Endpoints

**POST /auth/register**
- Access: Public
- Request Body: `{ email, password, name }`
- Response (201): `{ message, userId }`
- Errors: 400 (invalid email format, password < 8 chars, missing fields), **409** (email already exists)

**POST /auth/login**
- Access: Public
- Request Body: `{ email, password }`
- Response (200): `{ token, user: { id, email, name, role } }`
- Errors: 400 (missing fields), 401 (invalid credentials)

#### Event Endpoints

**POST /events**
- Access: Admin
- Headers: `Authorization: Bearer <token>`
- Request Body: `{ eventCode, name, date, venue, category, description, price, totalCapacity }`
- Response (201): `{ event }`
- Errors: 400 (validation), 401, 403, **409** (eventCode exists)

**PUT /events/:eventCode**
- Access: Admin
- Headers: `Authorization: Bearer <token>`
- Request Body: any subset of `{ name, date, venue, category, description, price, eventCode, totalCapacity }`
- Response (200): `{ event }`
- Errors: 400 (validation, or new `totalCapacity` < confirmed seats sold), 401, 403, 404, **409** (new eventCode already exists)
- **Capacity reduction rule:** If `totalCapacity` is included in the update, the service computes `confirmedSold = currentTotalCapacity - currentAvailableSeats` and validates `newTotalCapacity >= confirmedSold`. If violated, returns 400 with a message indicating the minimum allowed value (e.g., `"totalCapacity cannot be less than confirmed tickets sold (42)"`). `availableSeats` is adjusted to `newTotalCapacity - confirmedSold` on success.

**PATCH /events/:eventCode/add-seats**
- Access: Admin
- Headers: `Authorization: Bearer <token>`
- Request Body: `{ seatsToAdd }` (positive integer)
- Response (200): `{ message, event: { eventCode, totalCapacity, availableSeats } }`
- Errors: 400 (non-positive seatsToAdd), 401, 403, 404

**DELETE /events/:eventCode**
- Access: Admin
- Headers: `Authorization: Bearer <token>`
- Response (200): `{ message }`
- Errors: 401, 403, 404, **409** (event has confirmed bookings — deletion blocked)

**GET /events**
- Access: Public
- Query Parameters: `search`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`
- Response (200): `{ events: [...] }`
- Errors: 400 (invalid query parameter types)

**GET /events/:eventCode**
- Access: Public
- Response (200): `{ event }`
- Errors: 404

#### Booking Endpoints

**POST /bookings**
- Access: Authenticated
- Headers: `Authorization: Bearer <token>`
- Request Body: `{ eventCode, quantity }`
- Response (201): `{ booking }`
- Errors: 400 (validation), 401, 404, **409** (duplicate request or insufficient seats)

**DELETE /bookings/:bookingId**
- Access: Authenticated (own bookings only)
- Headers: `Authorization: Bearer <token>`
- Response (200): `{ message, refundedSeats }`
- Errors: 400 (past event), 401, 403 (not booking owner), 404, **409** (already cancelled)

**GET /bookings/my-bookings**
- Access: Authenticated
- Headers: `Authorization: Bearer <token>`
- Response (200): `{ bookings: [...] }`
- Errors: 401

### Service Interfaces

#### authService

```typescript
interface AuthService {
  /**
   * Register a new user with normal privileges.
   * @throws ValidationError (400) if email format invalid or password < 8 chars
   * @throws ConflictError (409) if email already exists
   */
  registerUser(email: string, password: string, name: string): Promise<{ userId: string }>;

  /**
   * Authenticate user and return a signed JWT.
   * @throws AuthenticationError (401) if credentials are invalid
   */
  loginUser(email: string, password: string): Promise<{ token: string; user: UserDTO }>;

  /**
   * Verify and decode a JWT.
   * @throws AuthenticationError (401) if token is missing, expired, or malformed
   */
  verifyToken(token: string): Promise<{ userId: string; role: string }>;

  hashPassword(password: string): Promise<string>;
  comparePassword(plain: string, hashed: string): Promise<boolean>;
}
```

#### eventService

```typescript
interface EventService {
  /**
   * Create a new event. Sets availableSeats = totalCapacity.
   * @throws ValidationError (400) if inputs invalid
   * @throws ConflictError (409) if eventCode already exists
   */
  createEvent(data: EventCreateDTO): Promise<Event>;

  /**
   * Update editable fields of an event.
   * @throws ValidationError (400) if inputs invalid or new totalCapacity < confirmed seats sold
   * @throws NotFoundError (404) if event does not exist
   * @throws ConflictError (409) if new eventCode is already taken
   */
  updateEvent(eventCode: string, updates: EventUpdateDTO): Promise<Event>;

  /**
   * Increase totalCapacity and availableSeats by seatsToAdd.
   * @throws ValidationError (400) if seatsToAdd ≤ 0
   * @throws NotFoundError (404) if event does not exist
   */
  addSeatsToEvent(eventCode: string, seatsToAdd: number): Promise<Event>;

  /**
   * Delete an event. Blocked if confirmed bookings exist.
   * @throws NotFoundError (404) if event does not exist
   * @throws ConflictError (409) if event has confirmed bookings
   */
  deleteEvent(eventCode: string): Promise<void>;

  /** Returns events where date > now, applying optional filters. */
  getUpcomingEvents(filters: EventFilterDTO): Promise<Event[]>;

  /** @throws NotFoundError (404) if event does not exist */
  getEventByCode(eventCode: string): Promise<Event>;
}
```

#### bookingService

```typescript
interface BookingService {
  /**
   * Create a booking using a MongoDB transaction wrapping all three operations:
   *   1. Duplicate-guard insert into bookingRequests (with expiresAt check)
   *   2. Atomic seat decrement (findOneAndUpdate with $gte guard)
   *   3. Booking document insert
   * All three operations either all commit or all roll back. If seat allocation
   * fails or booking creation fails, the transaction aborts and the BookingRequest
   * insert is also rolled back, allowing the user to retry without hitting a stale
   * duplicate-guard entry.
   *
   * @throws DuplicateRequestError (409) if same (userId, eventCode, quantity) within 5 s
   * @throws NotFoundError (404) if event does not exist
   * @throws InsufficientSeatsError (409) if availableSeats < quantity
   * @throws ValidationError (400) if quantity not a positive integer
   */
  createBooking(userId: string, eventCode: string, quantity: number): Promise<Booking>;

  /**
   * Cancel a booking using a MongoDB transaction:
   *   1. Atomic status update (confirmed → cancelled)
   *   2. Atomic seat restoration ($inc availableSeats +quantity)
   * Both operations either both commit or both roll back.
   *
   * @throws NotFoundError (404) if booking does not exist
   * @throws AuthorizationError (403) if userId does not own the booking
   * @throws ValidationError (400) if event is in the past
   * @throws ConflictError (409) if booking is already cancelled
   */
  cancelBooking(bookingId: string, userId: string): Promise<void>;

  /** Returns all bookings for the user, including denormalized event snapshot. */
  getUserBookings(userId: string): Promise<BookingDTO[]>;
}
```

## Data Models

### User Model

```typescript
interface User {
  _id: ObjectId;
  email: string;          // unique, lowercased, trimmed
  password: string;       // bcrypt hash
  name: string;
  role: 'user' | 'admin'; // default: 'user'
  createdAt: Date;
  updatedAt: Date;
}
```

Indexes: `{ email: 1 }` unique

### Event Model

```typescript
interface Event {
  _id: ObjectId;
  eventCode: string;      // unique, uppercased, trimmed
  name: string;
  date: Date;
  venue: string;
  category: string;
  description: string;
  price: number;          // ≥ 0
  totalCapacity: number;  // positive integer
  availableSeats: number; // non-negative integer, 0 ≤ availableSeats ≤ totalCapacity
  createdAt: Date;
  updatedAt: Date;
}
```

Indexes: `{ eventCode: 1 }` unique; `{ date: 1 }`; `{ category: 1 }`; `{ venue: 1 }`; `{ price: 1 }`; compound `{ date: 1, category: 1, venue: 1 }`

**Invariant enforced at the database layer:** `availableSeats` is only modified through atomic `findOneAndUpdate` operations with explicit guards (`$gte: quantity` for decrements). It is never computed from bookings; it is the authoritative counter.

### Booking Model

The booking document stores a **denormalized snapshot** of the event's key details at the time of booking (`eventSnapshot`). This means booking history remains accurate even after the event is updated or deleted. No JOIN to the events collection is needed to display history.

```typescript
interface Booking {
  _id: ObjectId;
  userId: ObjectId;             // reference to User
  eventCode: string;            // reference key (kept for linking to live event if it still exists)
  quantity: number;             // positive integer
  totalPrice: number;           // quantity × event.price at booking time
  bookingTimestamp: Date;
  status: 'confirmed' | 'cancelled';
  cancellationTimestamp?: Date;
  eventSnapshot: {              // denormalized copy captured at booking time
    name: string;
    date: Date;
    venue: string;
    category: string;
    price: number;
  };
  createdAt: Date;
  updatedAt: Date;
}
```

Indexes: `{ userId: 1 }`; `{ eventCode: 1 }`; `{ userId: 1, bookingTimestamp: -1 }` (for history query)

**Rationale for denormalization:** The alternative (JOIN on eventCode at query time) fails to serve booking history correctly when an event has been edited or deleted. The snapshot costs a small amount of storage per booking and eliminates the stale-read problem entirely.

### BookingRequest Model (Duplicate Guard)

The duplicate guard uses a MongoDB collection with a **compound unique index** and a **TTL index** for automatic expiration. There is no external service dependency and no race condition.

```typescript
interface BookingRequest {
  _id: ObjectId;
  userId: string;
  eventCode: string;
  quantity: number;
  expiresAt: Date;    // set to Date.now() + 5000; TTL index removes the document automatically
  createdAt: Date;
}
```

Indexes:
- `{ userId: 1, eventCode: 1, quantity: 1 }` **unique** — this is the atomic guard
- `{ expiresAt: 1 }` with `expireAfterSeconds: 0` — MongoDB TTL auto-cleanup

**How the atomic duplicate check works:**

The BookingRequest insert, seat decrement, and booking document insert all happen **inside a single MongoDB transaction**. This ensures that if the booking fails (e.g., insufficient seats), the BookingRequest entry is also rolled back, preventing stale duplicate guards.

```javascript
// In bookingService.createBooking:
const session = await mongoose.startSession();
session.startTransaction();
try {
  // 1. Duplicate guard insert (inside transaction)
  await BookingRequest.create([{
    userId,
    eventCode,
    quantity,
    expiresAt: new Date(Date.now() + 5000)
  }], { session });

  // 2. Atomic seat decrement (inside transaction)
  const event = await Event.findOneAndUpdate(
    { eventCode, availableSeats: { $gte: quantity } },
    { $inc: { availableSeats: -quantity } },
    { new: true, session }
  );
  if (!event) throw new InsufficientSeatsError();

  // 3. Booking insert (inside transaction)
  const booking = await Booking.create([{ ... }], { session });

  await session.commitTransaction();
  return booking;
} catch (err) {
  await session.abortTransaction();
  if (err.code === 11000) {
    // Unique constraint violation on BookingRequest
    const existing = await BookingRequest.findOne({ userId, eventCode, quantity });
    if (existing && existing.expiresAt > new Date()) {
      throw new DuplicateRequestError(); // 409
    }
    // expiresAt has passed, TTL cleanup hasn't run yet. Allow retry.
  }
  throw err;
} finally {
  session.endSession();
}
```

**Why explicit `expiresAt` check is necessary:** MongoDB's TTL index runs a background sweep approximately every 60 seconds. An expired document may remain in the collection for up to a minute after `expiresAt` has passed. If the application relies solely on the unique index error without checking `expiresAt`, a user whose booking legitimately failed could be blocked from retrying for up to 60 seconds. The explicit `expiresAt > now` check makes the 5-second window authoritative at the application level. TTL deletion is only for eventual cleanup, not for real-time expiry enforcement.

**Why this is race-condition-free:** Two simultaneous requests attempting the same `(userId, eventCode, quantity)` insert compete at the database level. MongoDB's unique index ensures exactly one insert wins; the other receives error code 11000 immediately. There is no check-then-act window.

**Comparison to in-memory approach:** An in-memory `Map` with `isDuplicate()` + `recordRequest()` has a classic TOCTOU (time-of-check to time-of-use) race: two threads can both read `isDuplicate = false` before either writes. The MongoDB unique index eliminates this by making the check and the record a single atomic operation.

**No Redis required:** MongoDB TTL indexes handle cleanup automatically, making Redis or any other external cache unnecessary for this feature.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: User Registration Creates Normal User

*For any* valid email, password (≥ 8 characters), and name, registering a new user SHALL create an account with `role = 'user'` and a hashed password that differs from the input.

**Validates: Requirements 1.1, 1.5**

### Property 2: Duplicate Email Rejection

*For any* email address already registered, attempting to register another user with the same email SHALL return a 409 Conflict error.

**Validates: Requirements 1.2**

### Property 3: Invalid Email Rejection

*For any* string that does not conform to `local@domain.tld` format, registration SHALL reject the request with a 400 Bad Request.

**Validates: Requirements 1.3**

### Property 4: Short Password Rejection

*For any* password string with length < 8, registration SHALL reject the request with a 400 Bad Request.

**Validates: Requirements 1.4**

### Property 5: Login Returns Valid JWT Containing User Data

*For any* registered user, logging in with the correct credentials SHALL return a JWT that decodes to include the user's ID and role.

**Validates: Requirements 2.1, 2.4**

### Property 6: Unregistered Email Login Rejection

*For any* email not associated with a registered user, login SHALL return a 401 Unauthorized error.

**Validates: Requirements 2.2**

### Property 7: Incorrect Password Login Rejection

*For any* registered user and any string that is not their actual password, login SHALL return a 401 Unauthorized error.

**Validates: Requirements 2.3**

### Property 8: Event Creation Initializes Available Seats

*For any* valid event data with any positive integer `totalCapacity`, creating the event SHALL result in `availableSeats = totalCapacity`.

**Validates: Requirements 4.1, 4.5**

### Property 9: Duplicate Event Code Rejection

*For any* `eventCode` that already exists, attempting to create another event with that code SHALL return a 409 Conflict error.

**Validates: Requirements 4.2**

### Property 10: Seat Addition Increases Both Counters Exactly

*For any* event and any positive integer `seatsToAdd`, after adding seats both `totalCapacity` and `availableSeats` SHALL increase by exactly `seatsToAdd`.

**Validates: Requirements 6.1**

### Property 11: Upcoming Events Are Future-Only

*For any* set of events with varying dates, querying upcoming events SHALL return only events where `date > currentTime`, never past events.

**Validates: Requirements 8.1, 8.2**

### Property 12: Multi-Criteria Filtering Uses AND Logic

*For any* combination of active filters (search text, venue, category, date range, price range), every event in the result set SHALL satisfy all provided filter criteria simultaneously.

**Validates: Requirements 9.6**

### Property 13: Booking Decreases Available Seats by Exactly Quantity

*For any* successful booking with quantity `Q`, the event's `availableSeats` SHALL decrease by exactly `Q`.

**Validates: Requirements 10.3**

### Property 14: Booking Record Contains All Required Fields

*For any* created booking, the stored record SHALL contain `userId`, `eventCode`, `quantity` (positive integer), `bookingTimestamp`, `totalPrice` (= `quantity × event.price`), `status = 'confirmed'`, and a complete `eventSnapshot`.

**Validates: Requirements 10.4**

### Property 15: Concurrent Bookings Never Produce Negative Available Seats

*For any* event under any pattern of concurrent booking requests, `availableSeats` SHALL never become negative.

**Validates: Requirements 11.1, 11.2**

### Property 16: Capacity Equation Invariant

*For any* event at any point in time, after any sequence of bookings and cancellations, the following equation SHALL hold:

```
sum(quantity for all confirmed bookings of this event) = totalCapacity - availableSeats
```

This means the seat counter and the booking records are always consistent: seats accounted for in `availableSeats` exactly match what confirmed bookings have claimed.

**Validates: Requirements 11.3**

### Property 17: Available Seats Bounded by Capacity

*For any* event at any point in time, `0 ≤ availableSeats ≤ totalCapacity` SHALL hold, regardless of the sequence of seat additions, bookings, or cancellations.

**Validates: Requirements 11.1, 11.3, 6.1**

### Property 18: Duplicate Booking Request Rejection

*For any* `(userId, eventCode, quantity)` triple, if a booking is submitted and then the same request is re-submitted within 5 seconds, the second request SHALL be rejected with a 409 Conflict.

**Validates: Requirements 12.1**

### Property 19: Cancellation Atomically Restores Seats

*For any* confirmed booking with quantity `Q`, cancelling it SHALL increase the event's `availableSeats` by exactly `Q`, and the booking status SHALL become `'cancelled'` — both atomically.

**Validates: Requirements 13.1, 13.2**

### Property 20: Booking History Isolation

*For any* two distinct users A and B, querying user B's booking history SHALL never return any booking belonging to user A.

**Validates: Requirements 14.4**

### Property 21: Non-Admin Access Returns 403

*For any* request where a user with `role = 'user'` targets an admin-only endpoint, the response SHALL be 403 Forbidden.

**Validates: Requirements 4.6, 5.4, 6.3, 7.2, 16.3**

### Property 22: Capacity Reduction Below Confirmed Sales is Rejected

*For any* event update that includes a `totalCapacity` value less than the number of confirmed tickets already sold (`currentTotalCapacity - currentAvailableSeats`), the update SHALL be rejected with a 400 Bad Request error indicating the minimum allowed capacity.

**Validates: Requirements 5.1**

## Error Handling

### Error Classification

| Status | Type | Used For |
|--------|------|----------|
| 400 | Bad Request | Invalid email format, password < 8 chars, non-positive capacity/quantity, missing required fields, wrong data types, capacity reduction below confirmed sold seats |
| 401 | Unauthorized | Missing JWT, expired JWT, malformed JWT, invalid login credentials |
| 403 | Forbidden | Non-admin hitting admin endpoint; user trying to cancel another user's booking |
| 404 | Not Found | Event or booking does not exist |
| 409 | Conflict | Duplicate email; duplicate eventCode; duplicate booking request (within 5 s); insufficient available seats; already-cancelled booking; event has confirmed bookings (deletion blocked) |
| 500 | Internal Server Error | Unhandled exceptions, database connection failures |

### Error Response Format

All error responses use a consistent envelope:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": { }
  }
}
```

**Examples:**

```json
// 400 — capacity reduction below confirmed sold
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": { 
      "field": "totalCapacity", 
      "reason": "totalCapacity cannot be less than confirmed tickets sold (42). Minimum allowed value: 42" 
    }
  }
}

// 400 — password too short
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": { 
      "field": "password", 
      "reason": "Password must be at least 8 characters" 
    }
  }
}

// 409 — email already taken
{
  "error": {
    "code": "CONFLICT_ERROR",
    "message": "Email address is already registered"
  }
}

// 409 — insufficient seats
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Not enough seats available",
    "details": { "requested": 10, "available": 3 }
  }
}

// 409 — duplicate booking
{
  "error": {
    "code": "DUPLICATE_REQUEST",
    "message": "Duplicate booking request detected within 5 seconds"
  }
}

// 409 — deletion blocked
{
  "error": {
    "code": "EVENT_HAS_BOOKINGS",
    "message": "Cannot delete an event with confirmed bookings",
    "details": { "confirmedBookings": 42 }
  }
}
```

### Custom Error Classes

```javascript
class AppError extends Error {
  constructor(message, statusCode, code, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = {}) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message, code = 'CONFLICT_ERROR', details = {}) {
    super(message, 409, code, details);
  }
}

class InsufficientSeatsError extends ConflictError {
  constructor(requested, available) {
    super('Not enough seats available', 'INSUFFICIENT_SEATS', { requested, available });
  }
}

class DuplicateRequestError extends ConflictError {
  constructor() {
    super('Duplicate booking request detected within 5 seconds', 'DUPLICATE_REQUEST');
  }
}

class EventHasBookingsError extends ConflictError {
  constructor(count) {
    super('Cannot delete an event with confirmed bookings', 'EVENT_HAS_BOOKINGS', { confirmedBookings: count });
  }
}
```

### Error Handler Middleware

```javascript
function errorHandler(err, req, res, next) {
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    userId: req.user?.id
  });

  const statusCode = err.statusCode || 500;
  const body = {
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: statusCode === 500 ? 'An unexpected error occurred' : err.message,
      ...(err.details && Object.keys(err.details).length > 0 && { details: err.details })
    }
  };

  if (process.env.NODE_ENV === 'development' && statusCode === 500) {
    body.error.stack = err.stack;
  }

  res.status(statusCode).json(body);
}
```

## Testing Strategy

### Overview

The system uses a strict **Test-Driven Development (TDD)** workflow combined with both property-based tests (for universal correctness) and example-based unit/integration tests (for specific scenarios and error conditions). Tests must be written **before** the implementation they cover.

### TDD Workflow (Mandatory)

For every unit of behavior, the development cycle is:

1. **Red** — Write a failing test that describes the desired behavior. Run it and confirm it fails for the right reason.
2. **Green** — Write the minimal implementation code that makes the test pass. Run all tests and confirm only green.
3. **Refactor** — Improve the structure of the implementation without changing behavior. Run all tests again to confirm still green.

This cycle applies to every service method, every middleware, and every controller. No implementation code is written without a failing test first.

**Example TDD sequence for `bookingService.createBooking`:**

```
1. Write Property 15 test (concurrent booking never negative) → FAIL (service not implemented)
2. Write Property 13 test (booking decreases seats by Q)       → FAIL
3. Write unit test for InsufficientSeatsError                  → FAIL
4. Implement createBooking with transaction + atomic update     → all PASS
5. Write Property 18 test (duplicate request rejection)        → FAIL
6. Add BookingRequest unique-index guard to service            → PASS
7. Refactor: extract startSession helper                       → still PASS
```

### Property-Based Testing

**Purpose:** Verify universal properties across a wide range of generated inputs. Catches edge cases that hand-crafted examples miss.

**Library:** [fast-check](https://github.com/dubzzz/fast-check)

**Configuration:** Minimum 100 iterations per test (`numRuns: 100`). Each test is tagged with a comment referencing the design property.

**Tag format:** `// Feature: event-ticket-booking-system, Property N: <property title>`

**Property Test Structure:**

```javascript
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

describe('Property 1: User Registration Creates Normal User', () => {
  it('registered user always has role=user and hashed password', () => {
    // Feature: event-ticket-booking-system, Property 1: User Registration Creates Normal User
    fc.assert(
      fc.asyncProperty(
        fc.emailAddress(),
        fc.string({ minLength: 8, maxLength: 50 }),
        fc.string({ minLength: 1, maxLength: 100 }),
        async (email, password, name) => {
          await User.deleteMany({});
          const result = await authService.registerUser(email, password, name);
          const user = await User.findById(result.userId);
          expect(user.role).toBe('user');
          expect(user.password).not.toBe(password);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Property 15: Concurrent Bookings Never Produce Negative Available Seats', () => {
  it('availableSeats stays >= 0 under concurrent load', async () => {
    // Feature: event-ticket-booking-system, Property 15: Concurrent Bookings Never Produce Negative Available Seats
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10, max: 100 }),
        fc.array(fc.integer({ min: 1, max: 15 }), { minLength: 5, maxLength: 20 }),
        async (capacity, quantities) => {
          const event = await Event.create({
            eventCode: `TEST-${Date.now()}-${Math.random()}`,
            name: 'Concurrent Test', date: new Date(Date.now() + 86400000),
            venue: 'Venue', category: 'Test', description: 'Test',
            price: 10, totalCapacity: capacity, availableSeats: capacity
          });
          const users = await Promise.all(
            quantities.map((_, i) => User.create({
              email: `u${i}-${Date.now()}@test.com`, password: 'password123',
              name: `User ${i}`, role: 'user'
            }))
          );
          await Promise.allSettled(
            quantities.map((qty, i) =>
              bookingService.createBooking(users[i]._id.toString(), event.eventCode, qty)
                .catch(() => null)
            )
          );
          const updated = await Event.findOne({ eventCode: event.eventCode });
          expect(updated.availableSeats).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Property 16: Capacity Equation Invariant', () => {
  it('confirmed bookings + availableSeats always equals totalCapacity', async () => {
    // Feature: event-ticket-booking-system, Property 16: Capacity Equation Invariant
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 20, max: 200 }),
        fc.array(fc.integer({ min: 1, max: 10 }), { minLength: 2, maxLength: 10 }),
        async (capacity, quantities) => {
          const eventCode = `EQ-${Date.now()}-${Math.random()}`;
          await Event.create({
            eventCode, name: 'Eq Test', date: new Date(Date.now() + 86400000),
            venue: 'Venue', category: 'Test', description: 'Test',
            price: 10, totalCapacity: capacity, availableSeats: capacity
          });
          const users = await Promise.all(
            quantities.map((_, i) => User.create({
              email: `eq${i}-${Date.now()}@test.com`, password: 'password123',
              name: `User ${i}`, role: 'user'
            }))
          );
          const results = await Promise.allSettled(
            quantities.map((qty, i) =>
              bookingService.createBooking(users[i]._id.toString(), eventCode, qty)
            )
          );
          const event = await Event.findOne({ eventCode });
          const bookings = await Booking.find({ eventCode, status: 'confirmed' });
          const totalBooked = bookings.reduce((s, b) => s + b.quantity, 0);
          expect(totalBooked).toBe(capacity - event.availableSeats);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

**All properties to test with PBT:**
- Properties 1–9 (auth and event management)
- Properties 10–22 (seat management, booking, concurrency, authorization, capacity validation)

### Unit Tests

**Purpose:** Cover specific scenarios, error conditions, and edge cases not naturally expressed as universal properties.

**Framework:** Vitest

**Coverage areas:**

1. **authService** — registration/login happy path, all error branches, JWT structure
2. **eventService** — CRUD operations, all authorization checks, filter logic, deletion blocking, **capacity reduction validation (new `totalCapacity` less than confirmed sold)**
3. **bookingService** — insufficient seats, past-event cancellation, ownership verification, already-cancelled booking, **duplicate guard with explicit `expiresAt` check**
4. **Middleware** — missing token, expired token, malformed token, non-admin user hitting admin route
5. **Input validation** — missing fields, wrong types, boundary values (capacity = 0, price < 0, quantity = 0)

**Balance guidance:** Property tests cover the breadth of input space. Unit tests fill gaps for specific error cases and integration points. Avoid duplicating coverage — if a property test already covers a behavior exhaustively, a unit test for the same thing adds noise.

### Integration Tests

**Purpose:** Test complete HTTP request/response flows against a running Express app with a real test database.

**Framework:** Supertest + Vitest + mongodb-memory-server (configured as replica set)

**Test Database Setup:**

```javascript
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { beforeAll, afterAll, beforeEach } from 'vitest';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.connection.close();
  await replSet.stop();
});

beforeEach(async () => {
  // Clean all collections between tests
  await Promise.all(
    Object.values(mongoose.connection.collections).map(c => c.deleteMany({}))
  );
});
```

**Key flows to cover:**
- Register → Login → Book ticket → Check history → Cancel booking
- Admin: create event → update event → add seats → delete event (empty) → delete event (with bookings, expect 409)
- Concurrent booking: spawn 20 parallel POST /bookings, verify no oversell
- Duplicate booking: POST /bookings twice in < 5 s, verify second returns 409
- Authorization: non-admin hitting POST /events, DELETE /events, PATCH /events/:code/add-seats
- Capacity reduction: update event totalCapacity below confirmed sold seats, expect 400

### Test Coverage Goals

| Layer | Goal |
|-------|------|
| Unit tests | 90 %+ statement coverage |
| Property tests | One test per correctness property (Properties 1–22) |
| Integration tests | All API endpoints and all major user flows |
| Concurrency tests | Atomic booking and cancellation under parallel load |

### CI Pipeline

```yaml
steps:
  - run: npm ci
  - run: npm run lint
  - run: npm run test:unit       # vitest --run
  - run: npm run test:property   # vitest --run (fast-check, 100 iterations each)
  - run: npm run test:integration # vitest --run (mongodb-memory-server replica set)
  - run: npm run test:coverage
  # Fail if coverage < 90 % or any test fails
```
