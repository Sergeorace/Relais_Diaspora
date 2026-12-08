import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const MissionsListPage = lazy(() =>
  import('../../modules/missions').then((m) => ({ default: m.MissionsListPage }))
);
const MissionDetailPage = lazy(() =>
  import('../../modules/missions').then((m) => ({ default: m.MissionDetailPage }))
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
          path="/missions"
          element={
            <ProtectedRoute>
              <MissionsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/missions/:id"
          element={
            <ProtectedRoute>
              <MissionDetailPage />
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