import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const LandingPage = lazy(() =>
  import('../pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const NotificationsPage = lazy(() =>
  import('../pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const LoginPage = lazy(() => import('../../modules/auth').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('../../modules/auth').then((m) => ({ default: m.RegisterPage }))
);
const ProfilePage = lazy(() =>
  import('../../modules/auth').then((m) => ({ default: m.ProfilePage }))
);
const UserSettingsPage = lazy(() =>
  import('../../modules/auth').then((m) => ({ default: m.UserSettingsPage }))
);
const RequestsListPage = lazy(() =>
  import('../../modules/requests').then((m) => ({ default: m.RequestsListPage }))
);
const NewRequestPage = lazy(() =>
  import('../../modules/requests').then((m) => ({ default: m.NewRequestPage }))
);
const RequestDetailPage = lazy(() =>
  import('../../modules/requests').then((m) => ({ default: m.RequestDetailPage }))
);
const OffersComparisonPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.OffersComparisonPage }))
);
const ProviderMissionsPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.ProviderMissionsPage }))
);
const MyOffersPage = lazy(() =>
  import('../../modules/offers').then((m) => ({ default: m.MyOffersPage }))
);
const MissionsListPage = lazy(() =>
  import('../../modules/missions').then((m) => ({ default: m.MissionsListPage }))
);
const MissionDetailPage = lazy(() =>
  import('../../modules/missions').then((m) => ({ default: m.MissionDetailPage }))
);
const ChatPage = lazy(() =>
  import('../../modules/messaging').then((m) => ({ default: m.ChatPage }))
);
const CallPage = lazy(() =>
  import('../../modules/messaging').then((m) => ({ default: m.CallPage }))
);
const PaymentsPage = lazy(() =>
  import('../../modules/payments').then((m) => ({ default: m.PaymentsPage }))
);
const ModerationAlertsPage = lazy(() =>
  import('../../modules/moderation').then((m) => ({ default: m.ModerationAlertsPage }))
);
const DisputesPage = lazy(() =>
  import('../../modules/moderation').then((m) => ({ default: m.DisputesPage }))
);
const AdminOverviewPage = lazy(() =>
  import('../../modules/admin').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminProvidersPage = lazy(() =>
  import('../../modules/admin').then((m) => ({ default: m.AdminProvidersPage }))
);
const AdminUsersPage = lazy(() =>
  import('../../modules/admin').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminSettingsPage = lazy(() =>
  import('../../modules/admin').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminLedgerPage = lazy(() =>
  import('../../modules/admin').then((m) => ({ default: m.AdminLedgerPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#cce5cf] text-sm font-bold dark:bg-[#0c120e]">
      Relais Diaspora…
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['client', 'intervenant', 'admin', 'responsable']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <UserSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/requests"
          element={
            <ProtectedRoute allowedRoles={['client', 'admin']}>
              <RequestsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/requests/new"
          element={
            <ProtectedRoute allowedRoles={['client', 'admin']}>
              <NewRequestPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/requests/:id"
          element={
            <ProtectedRoute>
              <RequestDetailPage />
            </ProtectedRoute>
          }
        />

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

        <Route
          path="/messages"
          element={
            <ProtectedRoute>
              <ChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/messages/:missionId"
          element={
            <ProtectedRoute>
              <ChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/call/:missionId"
          element={
            <ProtectedRoute>
              <CallPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/payments"
          element={
            <ProtectedRoute allowedRoles={['client', 'intervenant', 'admin']}>
              <PaymentsPage />
            </ProtectedRoute>
          }
        />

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

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminOverviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/providers"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminProvidersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ledger"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminLedgerPage />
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
