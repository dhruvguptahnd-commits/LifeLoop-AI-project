import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-ll-bg flex items-center justify-center p-6">
        <div className="ll-glass-card p-6 flex items-center gap-3">
          <div className="w-5 h-5 rounded-full border-2 border-ll-primary border-t-transparent animate-spin" />
          <span className="text-sm font-medium text-ll-navy">Restoring your LifeLoop session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login${location.search}`} state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}
