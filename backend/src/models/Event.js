import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    eventCode: {
      type: String,
      required: [true, 'Event code is required'],
      unique: true,
      set: (v) => v?.toUpperCase(),
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
    },
    description: {
      type: String,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price must be at least 0'],
    },
    totalCapacity: {
      type: Number,
      required: [true, 'Total capacity is required'],
      min: [1, 'Total capacity must be at least 1'],
    },
    availableSeats: {
      type: Number,
      required: [true, 'Available seats is required'],
      min: [0, 'Available seats must be at least 0'],
      validate: {
        validator: function (value) {
          return value <= this.totalCapacity;
        },
        message: 'Available seats cannot exceed total capacity',
      },
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ date: 1 });
eventSchema.index({ category: 1 });
eventSchema.index({ venue: 1 });
eventSchema.index({ price: 1 });
eventSchema.index({ date: 1, category: 1, venue: 1 });

const Event = mongoose.model('Event', eventSchema);

export default Event;
