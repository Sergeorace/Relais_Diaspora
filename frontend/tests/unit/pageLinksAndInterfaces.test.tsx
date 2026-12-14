import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { LandingPage } from '../../src/app/pages/LandingPage';
import { useAppStore } from '../../src/lib/store';
import { AdminSettingsPage } from '../../src/modules/admin';
import { ProfilePage } from '../../src/modules/auth';
import { MissionDetailPage } from '../../src/modules/missions';
import { DisputesPage, ModerationAlertsPage } from '../../src/modules/moderation';
import { RequestsListPage } from '../../src/modules/requests';
import { apiRequest } from '../../src/services/api';
import { getMockDb, resetMockDb } from '../../src/services/mocks/db';
import type { PublicUser } from '../../src/types/domain';

describe('Cross-page navigation links & end-to-end interfaces', () => {
  beforeEach(() => {
    resetMockDb();
    useAppStore.getState().setSearchQuery('');
    useAppStore.getState().setCurrentUser(null);
  });

  it('LandingPage & PublicHeader link authenticated users directly to their role workspace', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'afi.responsable@example.test', password: 'Moderation@2026!' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/moderation" element={<h1>Espace Modération</h1>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const workspaceLinks = await screen.findAllByRole('link', { name: /Mon espace/i });
    expect(workspaceLinks.length).toBeGreaterThanOrEqual(2);
    expect(workspaceLinks[0]).toHaveAttribute('href', '/moderation');

    fireEvent.click(workspaceLinks[0]);
    expect(await screen.findByRole('heading', { name: 'Espace Modération' })).toBeInTheDocument();
  });

  it('DisputesPage links bidirectionally to ModerationAlertsPage and directly to MissionDetailPage', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'afi.responsable@example.test', password: 'Moderation@2026!' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/moderation/disputes']}>
          <Routes>
            <Route path="/moderation/disputes" element={<DisputesPage />} />
            <Route path="/moderation" element={<ModerationAlertsPage />} />
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('#1031')).toBeInTheDocument();

    const missionLink = screen.getByRole('link', { name: /Voir la mission/i });
    expect(missionLink).toHaveAttribute('href', '/missions/1031');

    fireEvent.click(screen.getByRole('button', { name: /Alertes/i }));
    expect(
      await screen.findByRole('heading', { name: /Alertes de détection/i })
    ).toBeInTheDocument();
  });

  it('AdminSettingsPage links to ProfilePage and ProfilePage links back to /admin/settings', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais-diaspora.test', password: 'Admin@2026!' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/admin/settings']}>
          <Routes>
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const privacyLink = await screen.findByRole('link', { name: /Confidentialité/i });
    expect(privacyLink).toHaveAttribute('href', '/profile');
    fireEvent.click(privacyLink);

    const settingsLink = await screen.findByRole('link', { name: /Ouvrir les paramètres/i });
    expect(settingsLink).toHaveAttribute('href', '/admin/settings');
  });

  it('RequestsListPage links directly to MissionDetailPage for assigned requests', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi.montreal@example.test', password: 'Diaspora@2026!' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    const db = getMockDb();
    db.requests[0].status = 'assigned';
    db.requests[0].mission_id = 1042;

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/requests']}>
          <Routes>
            <Route path="/requests" element={<RequestsListPage />} />
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const missionBtn = await screen.findByRole('link', { name: /Voir la mission/i });
    expect(missionBtn).toHaveAttribute('href', '/missions/1042');
  });

  it('completes full construction milestone loop between intervenant and client', async () => {
    // 1. Intervenant A. (id 3) marks milestone 2 (funded) on mission 1048 as completed
    const db = getMockDb();
    const providerA = db.accounts.find((a) => a.user.id === 3)!.user;
    db.activeUserId = providerA.id;
    useAppStore.getState().setCurrentUser(providerA);

    const providerRender = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions/1048']}>
          <Routes>
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const completeBtn = await screen.findByRole('button', { name: /Terminer le jalon 3/i });
    fireEvent.click(completeBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/40 000 FCFA · Terminé/i)).toHaveLength(2);
    });
    providerRender.unmount();

    // 2. Client Akouvi validates milestone 3 -> status becomes Payé
    const loginClient = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi.montreal@example.test', password: 'Diaspora@2026!' }),
    });
    useAppStore.getState().setCurrentUser(loginClient.user);

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions/1048']}>
          <Routes>
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const validateBtn = await screen.findByRole('button', { name: /Valider le jalon 3/i });
    fireEvent.click(validateBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/40 000 FCFA · Payé/i)).toHaveLength(2);
    });
  });
});
