import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const PaymentsPage = lazy(() =>
  import('../../modules/payments').then((m) => ({ default: m.PaymentsPage }))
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
          path="/payments"
          element={
            <ProtectedRoute allowedRoles={['client', 'intervenant', 'admin']}>
              <PaymentsPage />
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