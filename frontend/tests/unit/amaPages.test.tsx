import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { DashboardPage } from '../../src/app/pages/DashboardPage';
import { useAppStore } from '../../src/lib/store';
import { LoginPage, ProfilePage, UserSettingsPage } from '../../src/modules/auth';
import { CallPage, ChatPage } from '../../src/modules/messaging';
import { MissionDetailPage, MissionsListPage } from '../../src/modules/missions';
import { MyOffersPage, ProviderMissionsPage } from '../../src/modules/offers';
import { PaymentsPage } from '../../src/modules/payments';
import { RequestDetailPage } from '../../src/modules/requests';
import { apiRequest } from '../../src/services/api';
import { getMockDb, resetMockDb } from '../../src/services/mocks/db';
import type { PublicUser } from '../../src/types/domain';

async function loginAsAma() {
  const res = await apiRequest<{ user: PublicUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'ama.lome@example.test', password: 'Relais@2026!' }),
  });
  useAppStore.getState().setCurrentUser(res.user);
  return res.user;
}

describe('Ama (pending intervenant) pages one-by-one inspection & fixes', () => {
  beforeEach(() => {
    resetMockDb();
    useAppStore.getState().setSearchQuery('');
  });

  it('LoginPage authenticates ama.lome@example.test and routes to DashboardPage', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    fireEvent.change(screen.getByLabelText(/^E-mail$/i), {
      target: { value: 'ama.lome@example.test' },
    });
    fireEvent.change(screen.getByLabelText(/^Mot de passe$/i), {
      target: { value: 'Relais@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));

    expect(await screen.findByRole('heading', { name: /Bonjour Ama/i })).toBeInTheDocument();
  });

  it('DashboardPage shows pending KYC banner, zero leaked escrow, Client pseudonym, and Voir CTA', async () => {
    await loginAsAma();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(
      await screen.findByText(/Votre dossier KYC est en attente de validation/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^Client$/i })).toBeInTheDocument();
    expect(await screen.findByText('Akouvi D.')).toBeInTheDocument();

    const escrowLabel = screen.getByText(/En séquestre|In escrow/i);
    expect((escrowLabel.parentElement?.textContent ?? '').replace(/\s+/g, ' ')).toContain(
      '0 FCFA'
    );
    expect(screen.queryByRole('button', { name: /Faire une offre/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Voir$/i })).toBeInTheDocument();
  });

  it('ProviderMissionsPage disables offer creation while pending and blocks backend API offer submit', async () => {
    const ama = await loginAsAma();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/provider/missions']}>
          <Routes>
            <Route path="/provider/missions" element={<ProviderMissionsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(
      await screen.findByText(/Votre dossier KYC est en attente de validation/i)
    ).toBeInTheDocument();

    const bidButtons = await screen.findAllByRole('button', { name: /Faire une offre/i });
    expect(bidButtons.length).toBeGreaterThan(0);
    for (const btn of bidButtons) {
      expect(btn).toBeDisabled();
    }

    // Clicking a ZoneMap pin must not open the bid modal when pending
    const pinBtn = screen.getAllByRole('button', { name: /Lomé · Adawlato/i })[0];
    fireEvent.click(pinBtn);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Backend/MSW API must also enforce 403 for pending intervenant
    await expect(
      apiRequest('/requests/101/offers', {
        method: 'POST',
        body: JSON.stringify({
          amount_xof: 35000,
          estimated_delay_hours: 4,
          proposal_note: 'Je souhaite réaliser cette course.',
        }),
      })
    ).rejects.toThrow(/validé/i);

    // Rejected status shows rejected banner with KYC profile CTA
    const db = getMockDb();
    const amaAcc = db.accounts.find((a) => a.user.id === ama.id);
    if (amaAcc) amaAcc.user.verification_status = 'rejected';
    useAppStore.getState().setCurrentUser({ ...ama, verification_status: 'rejected' });
    expect(await screen.findByText(/Votre dossier KYC a été refusé/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Compléter mon dossier KYC/i })).toBeInTheDocument();
  });

  it('MyOffersPage and RequestDetailPage enforce provider isolation and hide client-only controls', async () => {
    await loginAsAma();

    const first = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/provider/offers']}>
          <Routes>
            <Route path="/provider/offers" element={<MyOffersPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(
      await screen.findByText(/Votre dossier KYC est en attente de validation/i)
    ).toBeInTheDocument();
    expect(await screen.findByText(/Aucun élément trouvé/i)).toBeInTheDocument();
    first.unmount();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/requests/101']}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText(/Course · Marché Adawlato/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tokoin Solidarité/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Annuler/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Missions disponibles/i })).toBeInTheDocument();
  });

  it('MissionsListPage, MissionDetailPage, and PaymentsPage isolate Ama from other providers data', async () => {
    await loginAsAma();

    const missionsView = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions']}>
          <Routes>
            <Route path="/missions" element={<MissionsListPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(await screen.findByText(/Aucun élément trouvé/i)).toBeInTheDocument();
    expect(screen.queryByText('#1042')).not.toBeInTheDocument();
    missionsView.unmount();

    const detailView = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions/1042']}>
          <Routes>
            <Route path="/missions/:id" element={<MissionDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(await screen.findByText(/Aucun élément trouvé/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tokoin Ramco/i)).not.toBeInTheDocument();
    detailView.unmount();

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
    expect(await screen.findByText(/Aucun élément trouvé/i)).toBeInTheDocument();
    expect(screen.queryByText('Course · Marché')).not.toBeInTheDocument();
  });

  it('ChatPage and CallPage do not fall back to mission 1042 or allow unauthorized access for Ama', async () => {
    await loginAsAma();

    const chatEmpty = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages']}>
          <Routes>
            <Route path="/messages" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(
      await screen.findByText(/Aucune mission active à afficher dans la messagerie/i)
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Écrire un message/i)).toBeDisabled();
    chatEmpty.unmount();

    const chatUnauthorized = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(
      await screen.findByText(/Cette conversation ou mission n’est pas accessible/i)
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Écrire un message/i)).toBeDisabled();
    chatUnauthorized.unmount();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/call/1042?kind=audio']}>
          <Routes>
            <Route path="/call/:missionId" element={<CallPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(
      await screen.findByText(/Cette conversation ou mission n’est pas accessible/i)
    ).toBeInTheDocument();
  });

  it('ProfilePage displays KYC section and lets rejected Ama resubmit an ID document, and UserSettingsPage works', async () => {
    const ama = await loginAsAma();
    const db = getMockDb();
    const amaAcc = db.accounts.find((a) => a.user.id === ama.id);
    if (amaAcc) amaAcc.user.verification_status = 'rejected';
    useAppStore.getState().setCurrentUser({ ...ama, verification_status: 'rejected' });

    const profileView = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText(/Vérification d’identité \(KYC\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Votre pièce précédente a été refusée/i)).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['dummy-image'], 'cni-ama.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(useAppStore.getState().currentUser?.verification_status).toBe('pending');
      expect(useAppStore.getState().currentUser?.id_document_uploaded).toBe(true);
    });
    profileView.unmount();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<UserSettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
    expect(await screen.findByRole('heading', { name: /^Paramètres$/i })).toBeInTheDocument();
  });
});
