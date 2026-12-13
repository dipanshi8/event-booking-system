import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute.jsx';
import AdminRoute from './AdminRoute.jsx';
import { AuthContext } from '../context/AuthContext.jsx';

const authedUser = { userId: 'u1', email: 'user@example.com', name: 'User', role: 'user' };
const adminUser = { userId: 'u2', email: 'admin@example.com', name: 'Admin', role: 'admin' };

function renderGuardAt(path, guardElement) {
  return render(
    <AuthContext.Provider value={guardElement.contextValue}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<div>Home Page</div>} />
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/protected" element={guardElement.element} />
          <Route path="/admin-only" element={guardElement.adminElement} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('ProtectedRoute', () => {
  it('renders children when the auth context provides a token', () => {
    renderGuardAt('/protected', {
      contextValue: { isAuthenticated: true, isAdmin: false, user: authedUser },
      element: <ProtectedRoute><div>Protected Content</div></ProtectedRoute>,
      adminElement: null,
    });
    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });

  it('redirects to /login when no token is present in the context', () => {
    renderGuardAt('/protected', {
      contextValue: { isAuthenticated: false, isAdmin: false, user: null },
      element: <ProtectedRoute><div>Protected Content</div></ProtectedRoute>,
      adminElement: null,
    });
    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });
});

describe('AdminRoute', () => {
  it('renders children when the context user role is admin', () => {
    renderGuardAt('/admin-only', {
      contextValue: { isAuthenticated: true, isAdmin: true, user: adminUser },
      element: null,
      adminElement: <AdminRoute><div>Admin Content</div></AdminRoute>,
    });
    expect(screen.getByText('Admin Content')).toBeInTheDocument();
  });

  it('redirects to / when the context user role is user', () => {
    renderGuardAt('/admin-only', {
      contextValue: { isAuthenticated: true, isAdmin: false, user: authedUser },
      element: null,
      adminElement: <AdminRoute><div>Admin Content</div></AdminRoute>,
    });
    expect(screen.getByText('Home Page')).toBeInTheDocument();
    expect(screen.queryByText('Admin Content')).not.toBeInTheDocument();
  });
});
