import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function HomePage() {
  const { isAuthenticated, isAdmin } = useAuth();
  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='bg-blue-700 text-white py-20 px-4 text-center'>
        <h1 className='text-4xl font-bold mb-4'>Event Booking System</h1>
        <p className='text-xl text-blue-100 mb-8'>Discover and book tickets for upcoming events.</p>
        <div className='flex flex-wrap gap-4 justify-center'>
          <Link to='/events' className='bg-white text-blue-700 font-semibold py-3 px-8 rounded-lg hover:bg-blue-50'>Browse Events</Link>
          {!isAuthenticated && (
            <Link to='/register' className='border-2 border-white text-white font-semibold py-3 px-8 rounded-lg hover:bg-blue-600'>Create Account</Link>
          )}
        </div>
      </div>
      <div className='max-w-4xl mx-auto py-16 px-4 grid grid-cols-1 md:grid-cols-3 gap-8 text-center'>
        <div className='bg-white rounded-lg shadow p-6'>
          <div className='text-4xl mb-3'>&#127915;</div>
          <h2 className='text-lg font-semibold mb-2'>Browse Events</h2>
          <p className='text-sm text-gray-600 mb-4'>Search upcoming events by date, venue, category and price.</p>
          <Link to='/events' className='text-blue-600 underline text-sm'>View Events</Link>
        </div>
        <div className='bg-white rounded-lg shadow p-6'>
          <div className='text-4xl mb-3'>&#128203;</div>
          <h2 className='text-lg font-semibold mb-2'>My Bookings</h2>
          <p className='text-sm text-gray-600 mb-4'>View your booking history and cancel upcoming reservations.</p>
          {isAuthenticated ? (
            <Link to='/bookings' className='text-blue-600 underline text-sm'>My Bookings</Link>
          ) : (
            <Link to='/login' className='text-blue-600 underline text-sm'>Sign in to view</Link>
          )}
        </div>
        <div className='bg-white rounded-lg shadow p-6'>
          <div className='text-4xl mb-3'>&#128100;</div>
          <h2 className='text-lg font-semibold mb-2'>{isAdmin ? 'Admin Dashboard' : 'Your Account'}</h2>
          <p className='text-sm text-gray-600 mb-4'>
            {isAdmin ? 'Create, edit, and manage events.' : 'Register or sign in to start booking tickets.'}
          </p>
          {isAdmin ? (
            <Link to='/admin' className='text-blue-600 underline text-sm'>Go to Admin</Link>
          ) : isAuthenticated ? (
            <Link to='/bookings' className='text-blue-600 underline text-sm'>View bookings</Link>
          ) : (
            <Link to='/register' className='text-blue-600 underline text-sm'>Register</Link>
          )}
        </div>
      </div>
    </div>
  );
}
