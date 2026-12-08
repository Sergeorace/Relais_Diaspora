import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const OffersComparisonPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.OffersComparisonPage }))
);
const ProviderMissionsPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.ProviderMissionsPage }))
);
const MyOffersPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.MyOffersPage }))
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
          path="/offers"
          element={
            <ProtectedRoute>
              <OffersComparisonPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/offers/:requestId"
          element={
            <ProtectedRoute>
              <OffersComparisonPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/provider/missions"
          element={
            <ProtectedRoute allowedRoles={['intervenant', 'admin']}>
              <ProviderMissionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/provider/offers"
          element={
            <ProtectedRoute allowedRoles={['intervenant', 'admin']}>
              <MyOffersPage />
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