/**
 * Booking Mongoose model
 *
 * Represents a ticket booking for an event. Stores a denormalized snapshot of
 * the event details at booking time so history stays accurate after the event
 * is edited or deleted (Requirements 14.2, 14.3).
 *
 * Requirements: 10.4, 10.5, 11.1–11.4, 12.1–12.3, 13.1–13.4, 14.1–14.3
 */

import mongoose from 'mongoose';

const eventSnapshotSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Snapshot name is required'],
      trim: true,
    },
    date: {
      type: Date,
      required: [true, 'Snapshot date is required'],
    },
    venue: {
      type: String,
      required: [true, 'Snapshot venue is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Snapshot category is required'],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Snapshot price is required'],
      min: [0, 'Snapshot price must be at least 0'],
    },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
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
    totalPrice: {
      type: Number,
      required: [true, 'Total price is required'],
      min: [0, 'Total price must be at least 0'],
    },
    bookingTimestamp: {
      type: Date,
      required: [true, 'Booking timestamp is required'],
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed',
      required: true,
    },
    cancellationTimestamp: {
      type: Date,
    },
    eventSnapshot: {
      type: eventSnapshotSchema,
      required: [true, 'Event snapshot is required'],
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1 });
bookingSchema.index({ eventCode: 1 });
bookingSchema.index({ userId: 1, bookingTimestamp: -1 });
bookingSchema.index({ eventCode: 1, status: 1 });

const Booking = mongoose.model('Booking', bookingSchema);

export default Booking;
