/**
 * Booking Mongoose model
 *
 * Represents a ticket booking for an event.
 * Requirements: 10.1–10.5, 11.1–11.4, 12.1–12.3, 13.1–13.4
 */

import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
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
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed',
    },
    eventSnapshot: {
      name: { type: String },
      date: { type: Date },
      venue: { type: String },
      category: { type: String },
      price: { type: Number },
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1 });
bookingSchema.index({ eventCode: 1 });
bookingSchema.index({ eventCode: 1, status: 1 });

const Booking = mongoose.model('Booking', bookingSchema);

export default Booking;
