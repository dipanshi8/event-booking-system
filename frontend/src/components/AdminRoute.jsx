/**
 * Route guard: renders children only for admins.
 * Requirements: 4.6, 5.5, 6.3, 7.3, 16.3, 17.1–17.4
 */

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function AdminRoute({ children }) {
  const { isAdmin } = useAuth();

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}
