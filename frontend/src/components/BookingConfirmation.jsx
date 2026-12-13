/**
 * Booking confirmation view.
 * Requirements: 10.1, 10.4, 10.5, 14.2
 *
 * Renders the created booking's details from its denormalized eventSnapshot
 * (name, date, venue, price) plus quantity and total price, so history stays
 * accurate even after the live event is edited or deleted.
 */

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

export default function BookingConfirmation({ booking }) {
  const snapshot = booking?.eventSnapshot ?? {};

  return (
    <div className="mt-4 border border-green-300 bg-green-50 rounded p-4" role="status">
      <h3 className="text-lg font-semibold text-green-800">Booking Confirmed</h3>
      <div className="mt-2 text-sm text-gray-700">
        <p>Event: {snapshot.name}</p>
        <p>Date: {formatDate(snapshot.date)}</p>
        <p>Venue: {snapshot.venue}</p>
        <p>Price: ${snapshot.price}</p>
        <p>Quantity: {booking?.quantity}</p>
        <p>Total price: ${booking?.totalPrice}</p>
      </div>
    </div>
  );
}
