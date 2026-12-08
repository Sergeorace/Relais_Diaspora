import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const ModerationAlertsPage = lazy(() =>
  import('../../modules/moderation').then((m) => ({ default: m.ModerationAlertsPage }))
);
const DisputesPage = lazy(() =>
  import('../../modules/moderation').then((m) => ({ default: m.DisputesPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#cce5cf] text-sm font-bold dark:bg-[#0c120e]">
      diaspo…
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<RouteFallback />} />
        <Route
          path="/moderation"
          element={
            <ProtectedRoute allowedRoles={['responsable', 'admin']}>
              <ModerationAlertsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/moderation/disputes"
          element={
            <ProtectedRoute allowedRoles={['responsable', 'admin']}>
              <DisputesPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}