import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { DashboardPage } from '../../src/app/pages/DashboardPage';
import { useAppStore } from '../../src/lib/store';
import { ProfilePage } from '../../src/modules/auth';
import { ChatPage } from '../../src/modules/messaging';
import { MissionDetailPage, MissionsListPage } from '../../src/modules/missions';
import { MyOffersPage, ProviderMissionsPage } from '../../src/modules/offers';
import { PaymentsPage } from '../../src/modules/payments';
import { apiRequest } from '../../src/services/api';
import { getMockDb, resetMockDb } from '../../src/services/mocks/db';
import type { PublicUser } from '../../src/types/domain';

async function loginAsKoffi() {
  const res = await apiRequest<{ user: PublicUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'koffi.lome@example.test', password: 'Relais@2026!' }),
  });
  useAppStore.getState().setCurrentUser(res.user);
  return res.user;
}

describe('Koffi (intervenant) pages one-by-one inspection & fixes', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('DashboardPage shows Client column & client pseudonym instead of Koffi own name', async () => {
    await loginAsKoffi();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByRole('columnheader', { name: /^Client$/i })).toBeInTheDocument();
    expect((await screen.findAllByText('Akouvi D.')).length).toBeGreaterThan(0);
    // Published request 101 already has Koffi's pending offer -> shows "Modifier mon offre"
    expect(await screen.findByRole('button', { name: /Modifier mon offre/i })).toBeInTheDocument();
  });

  it('ProviderMissionsPage marks already-bid requests and MyOffersPage localizes offer statuses', async () => {
    await loginAsKoffi();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/provider/missions']}>
          <Routes>
            <Route path="/provider/missions" element={<ProviderMissionsPage />} />
            <Route path="/provider/offers" element={<MyOffersPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect((await screen.findAllByText(/Offre envoyée/i)).length).toBeGreaterThan(0);
    const editLinks = screen.getAllByRole('button', { name: /Modifier mon offre/i });
    fireEvent.click(editLinks[0]);

    expect(await screen.findByRole('heading', { name: /Mes offres/i })).toBeInTheDocument();
    expect(screen.getAllByText('En attente').length).toBeGreaterThan(0);
  });

  it('MissionsListPage and MissionDetailPage show client name, confidential address, and step actions', async () => {
    await loginAsKoffi();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions']}>
          <Routes>
            <Route path="/missions" element={<MissionsListPage />} />
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('#1042')).toBeInTheDocument();
    expect(screen.getAllByText('Akouvi D.').length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: /Voir la mission/i })[0]);

    expect(await screen.findByText(/Suivi des étapes/i)).toBeInTheDocument();
    expect(screen.getByText(/Adresse exacte/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Je suis en route/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Je suis en route/i }));
    await waitFor(() => {
      expect(screen.getAllByText('En route').length).toBeGreaterThan(0);
    });
  });

  it('ChatPage displays client peer name (never Koffi own name) for intervenant', async () => {
    await loginAsKoffi();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByRole('heading', { name: /Chat · Akouvi D\./i })).toBeInTheDocument();
  });

  it('PaymentsPage shows Koffi earnings, allows escrowed dispute, and handles awaiting_confirmation', async () => {
    await loginAsKoffi();
    const db = getMockDb();
    db.payments[0].state = 'awaiting_confirmation';

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/payments']}>
          <Routes>
            <Route path="/payments" element={<PaymentsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByRole('heading', { name: /Mes gains/i })).toBeInTheDocument();
    expect(
      (await screen.findAllByRole('button', { name: /Confirmer la réception/i })).length
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByRole('button', { name: /Signaler « non reçu »/i }).length
    ).toBeGreaterThanOrEqual(2);
  });

  it('ProfilePage displays Refusé for rejected intervenant (not Compte anonymisé)', async () => {
    const user = await loginAsKoffi();
    useAppStore.getState().setCurrentUser({ ...user, verification_status: 'rejected' });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Refusé')).toBeInTheDocument();
    expect(screen.queryByText(/Compte anonymisé/i)).not.toBeInTheDocument();
  });
});
