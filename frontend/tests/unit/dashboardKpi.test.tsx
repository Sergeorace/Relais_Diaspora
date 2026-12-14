import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { DashboardPage } from '../../src/app/pages/DashboardPage';
import { useAppStore } from '../../src/lib/store';
import { apiRequest } from '../../src/services/api';
import { resetMockDb, getMockDb } from '../../src/services/mocks/db';
import type { PublicUser } from '../../src/types/domain';

describe('DashboardPage KPI calculations', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('computes exact remaining escrow, active requests, and dynamic mission progress for client', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    // Add a completed request that must NOT be counted as an active request
    const db = getMockDb();
    db.requests.push({
      ...db.requests[0],
      id: 199,
      reference: '#REQ-199',
      status: 'completed',
      offers: [],
      offers_count: 0,
    });
    // A non-milestone payout_sent payment (payout already sent on delivery) must NOT be counted as still in escrow
    db.payments.push({
      ...db.payments[0],
      id: 599,
      mission_id: 1019,
      mission_reference: '#1019',
      amount_xof: 50000,
      state: 'payout_sent',
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    // Remaining escrow: 38 500 (#1042 escrowed) + (120 000 - 40 000 paid milestone on #1048) + 25 000 (#1031 disputed) = 143 500 FCFA
    const escrowLabel = await screen.findByText(/En séquestre|In escrow/i);
    await waitFor(() => {
      const normalized = (escrowLabel.parentElement?.textContent ?? '').replace(/\s+/g, ' ');
      expect(normalized).toContain('143 500 FCFA');
    });

    // Active requests excludes the 'completed' request -> still 3
    const activeReqLabel = screen.getByText(/Demandes actives|Active requests/i);
    expect(activeReqLabel.parentElement?.textContent).toContain('3');

    // #1042 is 'in_progress' (no proof submitted yet): step 1 is active (font-bold), step 2 is inactive (text-neutral-500)
    const publishedAssignedStep = screen.getByText(/Publiée · Assignée|Published · Assigned/i);
    const proofStep = screen.getAllByText(/Preuve déposée|Proof submitted/i)[0];
    expect(publishedAssignedStep.className).toContain('font-bold');
    expect(proofStep.className).toContain('text-neutral-500');
  });

  it('counts only pending offers on published requests for client (ignoring accepted/assigned)', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    // Accept offer 304 on request 102 (which also rejects offer 302) -> req 102 becomes 'assigned'
    await apiRequest('/offers/304/accept', { method: 'POST' });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    // Only request 101 remains published with 3 pending offers (301, 303, 305)
    const offersLabel = await screen.findByText(/Offres à examiner|Offers to review/i);
    await waitFor(() => {
      expect(offersLabel.parentElement?.textContent).toContain('3');
    });
  });

  it('shows available missions and pending submitted offers for intervenant', async () => {
    const login = await apiRequest<{ user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'koffi@relais.tg' }),
    });
    useAppStore.getState().setCurrentUser(login.user);

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    // In mock DB, Koffi has 2 pending offers (301 on req 101, 304 on req 102)
    const pendingLabel = await screen.findByText(/Offres en attente|Pending offers/i);
    await waitFor(() => {
      expect(pendingLabel.parentElement?.textContent).toContain('2');
    });
    expect(screen.getAllByText(/Missions disponibles|Available missions/i).length).toBeGreaterThan(0);
  });
});
