import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import { useCurrentUser } from '../../modules/auth';
import type { UserRole } from '../../types/domain';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const user = useAppStore((s) => s.currentUser);
  const { isLoading } = useCurrentUser();

  if (isLoading && !user) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'admin') return <Navigate to="/admin" replace />;
    if (user.role === 'responsable') return <Navigate to="/moderation" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
