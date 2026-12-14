import React from 'react';
import { describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { OffersComparisonPage, MyOffersPage } from '../../src/modules/offers';
import { MissionsListPage, MissionDetailPage } from '../../src/modules/missions';
import { RequestsListPage, RequestDetailPage } from '../../src/modules/requests';
import { ChatPage } from '../../src/modules/messaging';
import { PaymentsPage } from '../../src/modules/payments';
import { apiRequest } from '../../src/services/api';
import type { MissionItem, PaymentItem } from '../../src/types/domain';

describe('Core UI modules against MSW', () => {
  it('renders offers comparison with ratings & zero phone/email', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/offers/101']}>
          <Routes>
            <Route path="/offers/:requestId" element={<OffersComparisonPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Intervenant K.')).toBeInTheDocument();
    expect(screen.getByText('Intervenant A.')).toBeInTheDocument();
    expect(screen.getByText('Intervenant M.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/koffi@relais\.tg|\+228/);
  });

  it('displays moderation warning when sending forbidden contact info in ChatPage', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const input = await screen.findByPlaceholderText(/Écrire un message|Write a message/i);
    fireEvent.change(input, { target: { value: 'Mon numero est +228 90 12 34 56' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer|Send/i }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/Contact masqué|exchanging contact info is forbidden/i).length
      ).toBeGreaterThan(0);
    });
  });

  it('renders escrow payments state and fees breakdown', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/payments']}>
          <Routes>
            <Route path="/payments" element={<PaymentsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Course · Marché')).toBeInTheDocument();
    expect(screen.getAllByText(/655,96 FCFA/i).length).toBeGreaterThan(0);

    const searchInput = screen.getByRole('searchbox');
    fireEvent.change(searchInput, { target: { value: 'inexistant_xyz' } });
    expect(screen.queryByText('Course · Marché')).not.toBeInTheDocument();
    expect(screen.getByText(/Aucun élément trouvé|No items found/i)).toBeInTheDocument();

    const clearBtn = screen.getByRole('button', { name: /Effacer la recherche|Clear search/i });
    fireEvent.click(clearBtn);
    expect(screen.getByText('Course · Marché')).toBeInTheDocument();
  });

  it('generates unique 6-digit delivery code hidden from provider and invalidates after single use', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });

    const accepted = await apiRequest<{ mission: MissionItem; payment: PaymentItem }>(
      '/offers/304/accept',
      { method: 'POST' }
    );
    const secretCode = accepted.mission.delivery_code_preview;
    expect(secretCode).toMatch(/^\d{6}$/);
    expect(secretCode).not.toBe('482917');

    // L'intervenant ne doit jamais recevoir le code dans la réponse API ni pouvoir utiliser 482917
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'koffi@relais.tg' }),
    });
    const asProvider = await apiRequest<{ data: MissionItem }>(`/missions/${accepted.mission.id}`);
    expect(asProvider.data.delivery_code_preview).toBeNull();

    await expect(
      apiRequest(`/missions/${accepted.mission.id}/confirm-delivery`, {
        method: 'POST',
        body: JSON.stringify({ delivery_code: '482917' }),
      })
    ).rejects.toThrow();

    // Validation réussie avec le vrai code unique, puis consommation immédiate (usage unique)
    const confirmed = await apiRequest<{ data: MissionItem }>(
      `/missions/${accepted.mission.id}/confirm-delivery`,
      {
        method: 'POST',
        body: JSON.stringify({ delivery_code: secretCode }),
      }
    );
    expect(confirmed.data.status).toBe('confirmed');
    expect(confirmed.data.delivery_code_preview).toBeNull();

    await expect(
      apiRequest(`/missions/${accepted.mission.id}/confirm-delivery`, {
        method: 'POST',
        body: JSON.stringify({ delivery_code: secretCode }),
      })
    ).rejects.toThrow(/déjà été utilisé/i);

    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
  });

  it('shows Offre retenue and Offre non retenue clearly after an offer is accepted', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/offers/101']}>
          <Routes>
            <Route path="/offers/:requestId" element={<OffersComparisonPage />} />
            <Route
              path="/missions/:missionId"
              element={<Link to="/offers/101">Retour aux offres</Link>}
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const chooseButtons = await screen.findAllByRole('button', {
      name: /Choisir cette offre|Choose this offer/i,
    });
    expect(chooseButtons).toHaveLength(3);

    fireEvent.click(chooseButtons[1]);

    const backLink = await screen.findByRole('link', { name: 'Retour aux offres' });
    fireEvent.click(backLink);

    expect(
      await screen.findByRole('button', { name: /Voir la mission|View mission/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Offre retenue|Selected offer/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Offre non retenue|Not selected/i)).toHaveLength(2);
    expect(
      screen.queryByRole('button', { name: /Choisir cette offre|Choose this offer/i })
    ).not.toBeInTheDocument();
  });

  it('lets provider edit a pending offer in MyOffersPage and redirects intervenant from /offers/:id', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
    await apiRequest('/offers/304/accept', { method: 'POST' });

    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'koffi@relais.tg' }),
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/offers/101']}>
          <Routes>
            <Route path="/offers/:requestId" element={<OffersComparisonPage />} />
            <Route path="/provider/offers" element={<MyOffersPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const modifyButtons = await screen.findAllByRole('button', {
      name: /Modifier mon offre|Edit offer/i,
    });

    // L'offre acceptée (#304) pointe directement vers la mission et non plus vers /offers/:requestId
    const seeMissionLink = screen
      .getAllByRole('link')
      .find((a) => /\/missions\/\d+/.test(a.getAttribute('href') ?? ''));
    expect(seeMissionLink).toBeTruthy();

    fireEvent.click(modifyButtons[0]);

    const dialog = await screen.findByRole('dialog');
    const amountInput = dialog.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '27500' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText(/27\s?500 FCFA/i).length).toBeGreaterThan(0);

    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
  });

  it('filters ChatPage conversations cleanly when query matches nothing and routes detail search submits properly', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const searchBox = await screen.findByRole('searchbox');
    fireEvent.change(searchBox, { target: { value: 'aucun_resultat_xyz' } });
    await waitFor(() => {
      expect(screen.getAllByText(/Aucun élément trouvé|No items found/i).length).toBeGreaterThanOrEqual(2);
    });
    fireEvent.change(searchBox, { target: { value: '' } });
    cleanup();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/requests/101']}>
          <Routes>
            <Route path="/requests/:id" element={<RequestDetailPage />} />
            <Route path="/requests" element={<RequestsListPage />} />
            <Route path="/missions/:id" element={<MissionDetailPage />} />
            <Route path="/missions" element={<MissionsListPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const reqSearchBox = await screen.findByPlaceholderText(/Rechercher une demande|Search a request/i);
    fireEvent.change(reqSearchBox, { target: { value: 'Grand Marché' } });
    fireEvent.submit(reqSearchBox.closest('form')!);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Mes demandes|My requests/i })
    ).toBeInTheDocument();
  });

  it('shows OTP validation feedback and clarifies payout_sent closing in PaymentsPage', async () => {
    const { useAppStore } = await import('../../src/lib/store');
    useAppStore.getState().setSearchQuery('');

    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/payments']}>
          <Routes>
            <Route path="/payments" element={<PaymentsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText(/Versement simulé envoyé/i)).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /Clôturer le paiement|Close payment/i });
    fireEvent.click(closeBtn);

    expect(
      (await screen.findAllByText(/Saisissez un code OTP valide|Enter a valid OTP code/i)).length
    ).toBeGreaterThan(0);

    const otpInputs = screen.getAllByLabelText(/Code OTP pour valider la remise|OTP code to confirm handover/i);
    const payoutSentOtpInput = otpInputs[1];
    fireEvent.change(payoutSentOtpInput, { target: { value: '123456' } });
    fireEvent.click(closeBtn);

    expect(
      await screen.findByText(/Paiement clôturé avec succès|Payment closed successfully/i)
    ).toBeInTheDocument();
  });
});
