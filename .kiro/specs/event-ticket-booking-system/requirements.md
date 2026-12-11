# Requirements Document

## Introduction

This document specifies the requirements for an Event Ticket Booking System. The system is a full-stack web application that allows administrators to manage events and normal users to discover events, book tickets, and manage their bookings. The system enforces strict seat availability constraints, provides secure authentication and authorization, prevents overselling under concurrent load, and maintains accurate booking history even after event modifications.

**Technology Stack:**
- Frontend: React with Vite and Tailwind CSS
- Backend: Node.js and Express.js
- Database: MongoDB with Mongoose ODM (replica set required for transactions)
- Authentication: JWT (JSON Web Tokens)
- Testing: Vitest for unit and property-based tests, Supertest for API integration tests
- Development approach: Strictly Test-Driven Development (TDD)

## Glossary

- **System**: The Event Ticket Booking System
- **User**: A registered individual with normal privileges
- **Admin**: A registered individual with administrative privileges
- **Event**: A scheduled occurrence with a unique Event_Code, name, date, venue, category, description, price, and seat capacity
- **Event_Code**: A unique identifier for an Event supplied by an Admin during event creation
- **Booking**: A record of one or more tickets reserved by a User for an Event
- **Available_Seats**: The count of seats for an Event that remain unbooked
- **Total_Capacity**: The total number of seats an Event can accommodate
- **Confirmed_Booking**: A Booking with status 'confirmed'
- **Cancelled_Booking**: A Booking with status 'cancelled'
- **JWT_Token**: A JSON Web Token used for authentication
- **Upcoming_Event**: An Event whose start date and time are in the future
- **Past_Event**: An Event whose start date and time have already occurred
- **Authentication_Service**: The component responsible for user registration, login, and token issuance
- **Booking_Service**: The component responsible for creating, retrieving, and cancelling bookings
- **Event_Service**: The component responsible for creating, updating, deleting, and querying events
- **Database**: The MongoDB database storing users, events, bookings, and booking requests
- **Event_Snapshot**: A denormalized copy of event details stored in a Booking record

## Requirements

### Requirement 1: User Registration

**User Story:** As a visitor, I want to register an account, so that I can book tickets and manage my bookings.

#### Acceptance Criteria

1. WHEN a registration request is received with a valid email, password (at least 8 characters), and name, THE Authentication_Service SHALL create a User account with normal privileges
2. WHEN a registration request is received with an email that already exists in the Database, THE Authentication_Service SHALL return a 409 Conflict error
3. WHEN a registration request is received with an invalid email format, THE Authentication_Service SHALL return a 400 Bad Request error
4. WHEN a registration request is received with a password shorter than 8 characters, THE Authentication_Service SHALL return a 400 Bad Request error
5. THE Authentication_Service SHALL hash the password before storing it in the Database

### Requirement 2: User Login

**User Story:** As a registered user, I want to log in with my credentials, so that I can access protected features.

#### Acceptance Criteria

1. WHEN a login request is received with a valid email and correct password, THE Authentication_Service SHALL return a JWT_Token
2. WHEN a login request is received with an email that does not exist in the Database, THE Authentication_Service SHALL return a 401 Unauthorized error
3. WHEN a login request is received with an incorrect password, THE Authentication_Service SHALL return a 401 Unauthorized error
4. THE JWT_Token SHALL contain the User's ID and role

### Requirement 3: Admin Account Creation

**User Story:** As a system administrator, I want to create admin accounts securely, so that only authorized personnel can manage events.

#### Acceptance Criteria

1. THE System SHALL provide a secure seed script or bootstrap mechanism to create Admin accounts
2. WHEN a registration request is received through the public registration endpoint, THE Authentication_Service SHALL create a User account with normal privileges only
3. THE System SHALL NOT expose a public API endpoint for promoting Users to Admin role

### Requirement 4: Event Creation

**User Story:** As an admin, I want to create events with complete details, so that users can discover and book tickets.

#### Acceptance Criteria

1. WHEN an Admin provides a valid Event_Code, name, date, venue, category, description, price, and Total_Capacity, THE Event_Service SHALL create an Event
2. WHEN an Admin provides an Event_Code that already exists in the Database, THE Event_Service SHALL return a 409 Conflict error
3. WHEN an Admin provides a non-positive Total_Capacity, THE Event_Service SHALL return a 400 Bad Request error
4. WHEN an Admin provides a negative price, THE Event_Service SHALL return a 400 Bad Request error
5. WHEN an Event is created, THE Event_Service SHALL initialize Available_Seats to equal Total_Capacity
6. WHEN a request to create an Event is made by a User without Admin role, THE Event_Service SHALL return a 403 Forbidden error
7. WHEN a request to create an Event is made without a valid JWT_Token, THE Event_Service SHALL return a 401 Unauthorized error

### Requirement 5: Event Editing

**User Story:** As an admin, I want to edit event details, so that I can correct mistakes or update information.

#### Acceptance Criteria

1. WHEN an Admin updates an Event's name, date, venue, category, description, price, Event_Code, or Total_Capacity, THE Event_Service SHALL save the changes
2. WHEN an Admin attempts to change an Event_Code to one that already exists for a different Event, THE Event_Service SHALL return a 409 Conflict error
3. WHEN an Admin updates Total_Capacity to a value less than the number of confirmed tickets already sold, THE Event_Service SHALL return a 400 Bad Request error with a message indicating the minimum allowed value
4. WHEN an Admin updates Total_Capacity to a valid value, THE Event_Service SHALL adjust Available_Seats by the difference between the new and old Total_Capacity
5. WHEN a request to edit an Event is made by a User without Admin role, THE Event_Service SHALL return a 403 Forbidden error
6. WHEN a request to edit an Event is made without a valid JWT_Token, THE Event_Service SHALL return a 401 Unauthorized error

### Requirement 6: Adding Seats to an Event

**User Story:** As an admin, I want to increase an event's seat capacity, so that I can accommodate more attendees.

#### Acceptance Criteria

1. WHEN an Admin provides a positive integer seat increment for an Event, THE Event_Service SHALL increase both Total_Capacity and Available_Seats by that amount
2. WHEN an Admin provides a non-positive integer seat increment, THE Event_Service SHALL return a 400 Bad Request error
3. WHEN a request to add seats is made by a User without Admin role, THE Event_Service SHALL return a 403 Forbidden error
4. WHEN a request to add seats is made without a valid JWT_Token, THE Event_Service SHALL return a 401 Unauthorized error

### Requirement 7: Event Deletion

**User Story:** As an admin, I want to delete events that are cancelled or no longer relevant, so that users do not see outdated information.

#### Acceptance Criteria

1. WHEN an Admin requests deletion of an Event that has no Confirmed_Bookings, THE Event_Service SHALL remove the Event from the Database
2. WHEN an Admin requests deletion of an Event that has one or more Confirmed_Bookings, THE Event_Service SHALL return a 409 Conflict error indicating the number of confirmed bookings
3. WHEN a request to delete an Event is made by a User without Admin role, THE Event_Service SHALL return a 403 Forbidden error
4. WHEN a request to delete an Event is made without a valid JWT_Token, THE Event_Service SHALL return a 401 Unauthorized error

### Requirement 8: Upcoming Event Listing

**User Story:** As a user, I want to see a list of upcoming events, so that I can find events to attend.

#### Acceptance Criteria

1. WHEN a request for upcoming events is received, THE Event_Service SHALL return all Upcoming_Events
2. THE Event_Service SHALL exclude Past_Events from the upcoming events listing
3. THE Event_Service SHALL return each Event's Event_Code, name, date, venue, category, description, price, Total_Capacity, and Available_Seats

### Requirement 9: Event Filtering

**User Story:** As a user, I want to filter events by multiple criteria, so that I can find events matching my interests.

#### Acceptance Criteria

1. WHEN a user provides a search keyword, THE Event_Service SHALL return events whose name or description contains that text
2. WHEN a user provides a venue filter, THE Event_Service SHALL return events at that venue
3. WHEN a user provides a category filter, THE Event_Service SHALL return events in that category
4. WHEN a user provides a start date filter, THE Event_Service SHALL return events on or after that date
5. WHEN a user provides an end date filter, THE Event_Service SHALL return events on or before that date
6. WHEN a user provides a minimum price filter, THE Event_Service SHALL return events with price greater than or equal to that value
7. WHEN a user provides a maximum price filter, THE Event_Service SHALL return events with price less than or equal to that value
8. WHEN multiple filters are provided, THE Event_Service SHALL return events matching all criteria simultaneously

### Requirement 10: Ticket Booking

**User Story:** As a user, I want to book multiple tickets for an event, so that I can attend with friends or family.

#### Acceptance Criteria

1. WHEN a User provides a valid Event_Code and a positive integer quantity, THE Booking_Service SHALL create a Confirmed_Booking for that quantity of tickets
2. WHEN a User requests a quantity that exceeds Available_Seats, THE Booking_Service SHALL return a 409 Conflict error indicating insufficient seats
3. WHEN a Booking is successfully created, THE Booking_Service SHALL atomically decrease Available_Seats by the booked quantity within a Database transaction
4. WHEN a Booking is successfully created, THE Booking_Service SHALL record the User ID, Event_Code, quantity, booking timestamp, total price (quantity multiplied by event price), status, and Event_Snapshot in the Database
5. THE Event_Snapshot SHALL include the Event's name, date, venue, category, and price at the time of booking
6. WHEN a request to book tickets is made without a valid JWT_Token, THE Booking_Service SHALL return a 401 Unauthorized error
7. WHEN a request to book tickets is made with a non-positive quantity, THE Booking_Service SHALL return a 400 Bad Request error
8. WHEN a request to book tickets is made for an Event_Code that does not exist, THE Booking_Service SHALL return a 404 Not Found error

### Requirement 11: Concurrent Booking Protection

**User Story:** As a user, I want the system to prevent overselling, so that my booking is guaranteed when confirmed.

#### Acceptance Criteria

1. WHEN multiple Users attempt to book tickets for the same Event concurrently, THE Booking_Service SHALL use atomic Database operations to ensure Available_Seats never becomes negative
2. WHEN a booking would cause Available_Seats to become negative, THE Booking_Service SHALL reject the booking with a 409 Conflict error
3. FOR ALL successful bookings, the sum of quantities in all Confirmed_Bookings for an Event SHALL equal Total_Capacity minus Available_Seats

### Requirement 12: Duplicate Booking Prevention

**User Story:** As a user, I want the system to prevent accidental duplicate submissions, so that I do not book the same tickets twice by mistake.

#### Acceptance Criteria

1. WHEN a User submits a booking request with the same Event_Code and quantity within 5 seconds of a previous request, THE Booking_Service SHALL detect the duplicate and return a 409 Conflict error
2. THE Booking_Service SHALL use a MongoDB collection with a compound unique index on User ID, Event_Code, and quantity to enforce duplicate detection
3. THE Booking_Service SHALL store duplicate guard entries with an expiration timestamp and validate that the entry is not expired before rejecting as duplicate
4. WHEN a booking transaction fails or is rolled back, THE Booking_Service SHALL also roll back the duplicate guard entry within the same transaction
5. THE System SHALL allow the same User to make multiple separate bookings for the same Event when the requests are intentionally distinct or more than 5 seconds apart

### Requirement 13: Booking Cancellation

**User Story:** As a user, I want to cancel my bookings before the event starts, so that I can recover my seats if my plans change.

#### Acceptance Criteria

1. WHEN a User requests cancellation of their own Confirmed_Booking for an Upcoming_Event, THE Booking_Service SHALL update the Booking status to 'cancelled' and record the cancellation timestamp
2. WHEN a Booking is successfully cancelled, THE Booking_Service SHALL atomically increase Available_Seats by the cancelled quantity within a Database transaction
3. WHEN a User attempts to cancel a Booking that belongs to a different User, THE Booking_Service SHALL return a 403 Forbidden error
4. WHEN a User attempts to cancel a Booking for a Past_Event, THE Booking_Service SHALL return a 400 Bad Request error
5. WHEN a User attempts to cancel a Booking that is already cancelled, THE Booking_Service SHALL return a 409 Conflict error
6. WHEN a request to cancel a Booking is made without a valid JWT_Token, THE Booking_Service SHALL return a 401 Unauthorized error
7. WHEN a request to cancel a Booking is made for a Booking ID that does not exist, THE Booking_Service SHALL return a 404 Not Found error

### Requirement 14: Booking History

**User Story:** As a user, I want to view my booking history, so that I can see all my past and upcoming event bookings.

#### Acceptance Criteria

1. WHEN a User requests their booking history, THE Booking_Service SHALL return all Bookings associated with that User ID
2. THE Booking_Service SHALL return each Booking's ID, Event_Snapshot details, quantity, booking timestamp, total price, status, and cancellation timestamp
3. THE Event_Snapshot SHALL preserve the Event details as they were at booking time, so that history remains accurate after Event edits or deletion
4. WHEN a request for booking history is made without a valid JWT_Token, THE Booking_Service SHALL return a 401 Unauthorized error
5. THE Booking_Service SHALL NOT return other Users' Bookings to a User without Admin role

### Requirement 15: Input Validation

**User Story:** As a user, I want clear error messages for invalid inputs, so that I can correct my mistakes easily.

#### Acceptance Criteria

1. WHEN any API endpoint receives invalid input data, THE System SHALL return a 400 Bad Request error with a descriptive message
2. THE System SHALL validate that all required fields are present
3. THE System SHALL validate that all data types match expected types
4. THE System SHALL validate all business rules before persisting data to the Database

### Requirement 16: Error Handling

**User Story:** As a user, I want the system to handle errors gracefully, so that I receive meaningful feedback when something goes wrong.

#### Acceptance Criteria

1. WHEN a Database operation fails unexpectedly, THE System SHALL return a 500 Internal Server Error response
2. WHEN an authentication error occurs, THE System SHALL return a 401 Unauthorized status code
3. WHEN an authorization error occurs, THE System SHALL return a 403 Forbidden status code
4. WHEN a validation error occurs, THE System SHALL return a 400 Bad Request status code with descriptive error messages
5. WHEN a resource is not found, THE System SHALL return a 404 Not Found status code
6. WHEN a state conflict occurs, THE System SHALL return a 409 Conflict status code with a descriptive message
7. THE System SHALL log all 500-level errors with sufficient detail for debugging

### Requirement 17: JWT Token Validation

**User Story:** As a user, I want my authentication to be secure, so that only I can access my account and bookings.

#### Acceptance Criteria

1. WHEN a request is made to a protected endpoint with a valid JWT_Token, THE System SHALL extract the User ID and role from the token
2. WHEN a request is made with an expired JWT_Token, THE System SHALL return a 401 Unauthorized error
3. WHEN a request is made with an invalid or malformed JWT_Token, THE System SHALL return a 401 Unauthorized error
4. WHEN a request is made to a protected endpoint without a JWT_Token, THE System SHALL return a 401 Unauthorized error

### Requirement 18: Transaction Atomicity

**User Story:** As a developer, I want all multi-step operations to be atomic, so that the system maintains data integrity under all conditions.

#### Acceptance Criteria

1. WHEN a Booking is created, THE Booking_Service SHALL execute the duplicate guard insert, seat decrement, and booking insert within a single Database transaction
2. WHEN a Booking is cancelled, THE Booking_Service SHALL execute the booking status update and seat restoration within a single Database transaction
3. WHEN any step within a transaction fails, THE System SHALL roll back all operations within that transaction
4. THE System SHALL use a MongoDB replica set to support multi-document transactions
