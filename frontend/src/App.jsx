import { BrowserRouter, Routes, Route, Link, NavLink } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminRoute from './components/AdminRoute.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import EventDetailPage from './pages/EventDetailPage.jsx';
import BookingHistoryPage from './pages/BookingHistoryPage.jsx';
import AdminPage from './pages/AdminPage.jsx';

function Navbar() {
  const { isAuthenticated, isAdmin, logout } = useAuth();
  const linkClass = ({ isActive }) =>
    isActive ? 'text-white font-semibold underline' : 'text-blue-100 hover:text-white';
  return (
    <nav className='bg-blue-700 px-4 py-3 flex flex-wrap items-center gap-4'>
      <Link to='/' className='text-white font-bold text-lg mr-auto' aria-label='Home'>EventBook</Link>
      <NavLink to='/events' className={linkClass}>Events</NavLink>
      {isAuthenticated ? (
        <>
          <NavLink to='/bookings' className={linkClass}>My Bookings</NavLink>
          {isAdmin && <NavLink to='/admin' className={linkClass}>Admin</NavLink>}
          <button onClick={logout} className='text-blue-100 hover:text-white'>Log Out</button>
        </>
      ) : (
        <>
          <NavLink to='/login' className={linkClass}>Log In</NavLink>
          <NavLink to='/register' className={linkClass}>Register</NavLink>
        </>
      )}
    </nav>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path='/' element={<HomePage />} />
      <Route path='/login' element={<LoginPage />} />
      <Route path='/register' element={<RegisterPage />} />
      <Route path='/events' element={<EventsPage />} />
      <Route path='/events/:eventCode' element={<EventDetailPage />} />
      <Route path='/bookings' element={<ProtectedRoute><BookingHistoryPage /></ProtectedRoute>} />
      <Route path='/admin' element={<AdminRoute><AdminPage /></AdminRoute>} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
