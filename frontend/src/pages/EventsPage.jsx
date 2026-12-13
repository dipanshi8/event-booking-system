/**
 * Events listing page.
 * Requirements: 8.1–8.3, 9.1–9.8
 *
 * Fetches upcoming events from GET /events on mount and re-fetches whenever
 * filters are applied. The backend performs the filtering (future-only plus
 * ANDed criteria); this page renders whatever the response returns.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getEvents } from '../api/events.js';

const EMPTY_FILTERS = {
  search: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

function formatDate(date) {
  try {
    return new Date(date).toISOString().slice(0, 10);
  } catch {
    return String(date);
  }
}

function toActiveFilters(filters) {
  const active = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value === '' || value === null || value === undefined) return;
    active[key] = key === 'minPrice' || key === 'maxPrice' ? Number(value) : value;
  });
  return active;
}

export default function EventsPage() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState({});

  const fetchEvents = useCallback(async (active) => {
    try {
      setError(null);
      const data = await getEvents(active);
      setEvents(Array.isArray(data) ? data : (data?.events ?? []));
    } catch {
      setError('Failed to load events. Please try again.');
    }
  }, []);

  useEffect(() => {
    fetchEvents(applied);
  }, [applied, fetchEvents]);

  const onChange = (field) => (event) => {
    setFilters((prev) => ({ ...prev, [field]: event.target.value }));
  };

  function handleApply(event) {
    event.preventDefault();
    setApplied(toActiveFilters(filters));
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="text-2xl font-bold text-center py-8">Upcoming Events</h1>

      <form onSubmit={handleApply} className="max-w-4xl mx-auto bg-white rounded-lg shadow p-4 mb-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <label htmlFor="filter-search" className="block text-sm font-medium text-gray-700">
            Search
          </label>
          <input
            id="filter-search"
            type="text"
            value={filters.search}
            onChange={onChange('search')}
            placeholder="Name or description"
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-venue" className="block text-sm font-medium text-gray-700">
            Venue
          </label>
          <input
            id="filter-venue"
            type="text"
            value={filters.venue}
            onChange={onChange('venue')}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-category" className="block text-sm font-medium text-gray-700">
            Category
          </label>
          <input
            id="filter-category"
            type="text"
            value={filters.category}
            onChange={onChange('category')}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-start-date" className="block text-sm font-medium text-gray-700">
            Start date
          </label>
          <input
            id="filter-start-date"
            type="text"
            value={filters.startDate}
            onChange={onChange('startDate')}
            placeholder="YYYY-MM-DD"
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-end-date" className="block text-sm font-medium text-gray-700">
            End date
          </label>
          <input
            id="filter-end-date"
            type="text"
            value={filters.endDate}
            onChange={onChange('endDate')}
            placeholder="YYYY-MM-DD"
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-min-price" className="block text-sm font-medium text-gray-700">
            Min price
          </label>
          <input
            id="filter-min-price"
            type="number"
            min="0"
            value={filters.minPrice}
            onChange={onChange('minPrice')}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div>
          <label htmlFor="filter-max-price" className="block text-sm font-medium text-gray-700">
            Max price
          </label>
          <input
            id="filter-max-price"
            type="number"
            min="0"
            value={filters.maxPrice}
            onChange={onChange('maxPrice')}
            className="mt-1 w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="w-full bg-blue-600 text-white font-medium py-1.5 rounded hover:bg-blue-700"
          >
            Apply Filters
          </button>
        </div>
      </form>

      {error && (
        <p className="max-w-4xl mx-auto text-center text-red-600" role="alert">
          {error}
        </p>
      )}

      {events !== null && events.length === 0 && !error && (
        <p className="max-w-4xl mx-auto text-center text-gray-600">
          No upcoming events match your filters.
        </p>
      )}

      <ul className="max-w-4xl mx-auto grid gap-4 pb-10">
        {(events ?? []).map((event) => (
          <li key={event.eventCode} className="bg-white rounded-lg shadow p-4">
            <h2 className="text-lg font-semibold">
              <Link to={`/events/${event.eventCode}`} className="text-blue-700 underline">
                {event.name}
              </Link>
            </h2>
            <div className="mt-1 text-sm text-gray-700">
              <p>{formatDate(event.date)}</p>
              <p>{event.venue}</p>
              <p>{event.category}</p>
              <p className="font-medium">${event.price}</p>
              <p>{event.availableSeats} seats available</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
