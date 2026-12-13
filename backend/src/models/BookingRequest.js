/**
 * BookingRequest Mongoose model (duplicate guard)
 *
 * Short-lived request record used to detect duplicate booking submissions.
 * A compound unique index on (userId, eventCode, quantity) is the atomic
 * duplicate guard (Requirement 12.2), and a TTL index on expiresAt removes
 * expired entries automatically (Requirement 12.3). The 5-second window is
 * enforced at the application level via the explicit expiresAt check — TTL
 * deletion is only eventual cleanup.
 *
 * Requirements: 12.2, 12.3
 */

import mongoose from 'mongoose';

const bookingRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    eventCode: {
      type: String,
      required: [true, 'Event code is required'],
      uppercase: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiry timestamp is required'],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

bookingRequestSchema.index(
  { userId: 1, eventCode: 1, quantity: 1 },
  { unique: true }
);
bookingRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const BookingRequest = mongoose.model('BookingRequest', bookingRequestSchema);

export default BookingRequest;
