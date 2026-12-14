import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { ProtectedRoute } from '../../src/app/router/ProtectedRoute';
import { AdminLedgerPage, AdminProvidersPage, AdminUsersPage } from '../../src/modules/admin';
import { platformSettingsSchema } from '../../src/modules/admin/schemas/adminSchemas';
import { ModerationAlertsPage } from '../../src/modules/moderation';
import { useAppStore } from '../../src/lib/store';
import { apiRequest } from '../../src/services/api';
import { getAccessToken, setAccessToken } from '../../src/services/auth';
import { server } from '../../src/services/mocks/server';

describe('Admin pages one-by-one inspection & fixes', () => {
  it('AdminProvidersPage localizes statuses, approves pending provider, and toggles suspension cleanly', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <AdminProvidersPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Ama R.')).toBeInTheDocument();
    expect(screen.getAllByText('En attente').length).toBeGreaterThan(1);

    // Filter to pending
    fireEvent.change(screen.getByLabelText(/Filtrer par statut/i), {
      target: { value: 'pending' },
    });
    expect(screen.getByText('Ama R.')).toBeInTheDocument();
    expect(screen.queryByText('Intervenant K.')).not.toBeInTheDocument();

    // Approve Ama R.
    fireEvent.click(screen.getByRole('button', { name: /Valider/i }));
    await waitFor(() => {
      expect(screen.queryByText('Ama R.')).not.toBeInTheDocument();
    });

    // Switch back to all and inspect edit modal (no developer excuse text)
    fireEvent.change(screen.getByLabelText(/Filtrer par statut/i), {
      target: { value: 'all' },
    });
    expect(await screen.findByText('Ama R.')).toBeInTheDocument();

    const editButtons = screen.getAllByRole('button', { name: /Modifier/i });
    fireEvent.click(editButtons[0]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).not.toHaveTextContent(/côté backend/i);
    fireEvent.click(within(dialog).getByRole('button', { name: /Annuler/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Suspend Intervenant K. via ConfirmDialog
    const suspendButtons = screen.getAllByRole('button', { name: /^Suspendre$/i });
    fireEvent.click(suspendButtons[0]);
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Confirmer la suspension/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('AdminUsersPage protects current admin from self-demotion/self-restriction and filters by role', async () => {
    const loginRes = await apiRequest<{ user: Parameters<ReturnType<typeof useAppStore.getState>['setCurrentUser']>[0] }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
      }
    );
    useAppStore.getState().setCurrentUser(loginRes.user);

    render(
      <AppProviders>
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Vous')).toBeInTheDocument();
    const selfSelect = screen.getByLabelText(/Changer le rôle Admin R\./i) as HTMLSelectElement;
    expect(selfSelect).toBeDisabled();

    // Filter by client role and restrict Akouvi D.
    fireEvent.change(screen.getByLabelText(/Filtrer par rôle/i), {
      target: { value: 'client' },
    });
    expect(screen.getByText('Akouvi D.')).toBeInTheDocument();
    expect(screen.queryByText('Vous')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Restreindre/i }));
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Confirmer la suspension/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('button', { name: /Lever la restriction/i })).toBeInTheDocument();
  });

  it('ModerationAlertsPage displays localized statuses and handles alert actions', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <ModerationAlertsPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect((await screen.findAllByText(/Ouverte · score/i)).length).toBeGreaterThan(0);
    const warnBtns = screen.getAllByRole('button', { name: /Avertir/i });
    fireEvent.click(warnBtns[0]);
    expect((await screen.findAllByText(/Avertie · score/i)).length).toBeGreaterThan(0);
  });

  it('AdminLedgerPage renders localized message backup headers and event labels', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <AdminLedgerPage />
        </MemoryRouter>
      </AppProviders>
    );

    const backupTab = await screen.findByRole('tab', { name: /Sauvegarde messages/i });
    fireEvent.click(backupTab);

    expect(await screen.findByRole('columnheader', { name: /Contenu original/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Expéditeur/i })).toBeInTheDocument();
  });

  it('platformSettingsSchema enforces integer commission_percent matching backend validation', () => {
    const valid = platformSettingsSchema.safeParse({
      recidive_threshold: 3,
      recidive_window_days: 7,
      dispute_timeout_hours: 72,
      retention_months: 12,
      commission_percent: 5,
      receipt_signer_name: 'Amélé Rolande GOLI',
      receipt_signer_title: 'Direction · diaspo',
    });
    expect(valid.success).toBe(true);

    const fractional = platformSettingsSchema.safeParse({
      recidive_threshold: 3,
      recidive_window_days: 7,
      dispute_timeout_hours: 72,
      retention_months: 12,
      commission_percent: 5.5,
      receipt_signer_name: 'Amélé Rolande GOLI',
      receipt_signer_title: 'Direction · diaspo',
    });
    expect(fractional.success).toBe(false);
  });

  it('clears expired session and redirects to /login when /admin/users returns 401', async () => {
    const loginRes = await apiRequest<{
      user: Parameters<ReturnType<typeof useAppStore.getState>['setCurrentUser']>[0];
      access_token?: string;
      token?: string;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
    });
    setAccessToken(loginRes.access_token ?? loginRes.token ?? 'expired-token');
    useAppStore.getState().setCurrentUser(loginRes.user);
    useAppStore.getState().clearToast();

    server.use(
      http.get('*/api/v1/admin/users', () =>
        HttpResponse.json({ message: 'Authentification requise.' }, { status: 401 })
      )
    );

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/admin/providers']}>
          <Routes>
            <Route path="/login" element={<div>Page de connexion</div>} />
            <Route
              path="/admin/providers"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminProvidersPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Page de connexion')).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(useAppStore.getState().currentUser).toBeNull();
    expect(useAppStore.getState().toast?.tone).toBe('warning');
    expect(useAppStore.getState().toast?.message).toMatch(/session a expiré/i);
    useAppStore.getState().clearToast();
  });
});
