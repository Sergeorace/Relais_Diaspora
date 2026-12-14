import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { useAppStore } from '../../src/lib/store';
import { ChatPage } from '../../src/modules/messaging';
import { MissionDetailPage, MissionsListPage } from '../../src/modules/missions';
import { DisputesPage, ModerationAlertsPage } from '../../src/modules/moderation';
import { apiRequest } from '../../src/services/api';
import { getMockDb, resetMockDb } from '../../src/services/mocks/db';
import type { PublicUser } from '../../src/types/domain';

async function loginAsAfi() {
  const res = await apiRequest<{ user: PublicUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'afi.responsable@example.test', password: 'Moderation@2026!' }),
  });
  useAppStore.getState().setCurrentUser(res.user);
  return res.user;
}

describe('Afi (responsable) pages one-by-one inspection & fixes', () => {
  beforeEach(() => {
    resetMockDb();
  });

  it('ModerationAlertsPage shows filter tabs, localized categories, and keeps restriction if another restricted alert exists', async () => {
    await loginAsAfi();
    const db = getMockDb();
    db.contactAlerts.push({
      id: 899,
      user_id: 6,
      user_pseudonym: 'Yao B.',
      mission_reference: '#1035',
      category: 'bypass',
      excerpt: 'Autre alerte restreinte',
      score: 90,
      alert_status: 'restricted',
      created_at: '2026-12-01T10:00:00Z',
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/moderation']}>
          <Routes>
            <Route path="/moderation" element={<ModerationAlertsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Téléphone')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /À traiter/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Traitées/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /À traiter/i }));
    expect(screen.queryByText('Akouvi D.')).not.toBeInTheDocument();

    // Ignorer l'alerte ouverte #801 de Yao B. ne doit pas lever la restriction liée à #899
    const ignoreButtons = screen.getAllByRole('button', { name: /Ignorer/i });
    fireEvent.click(ignoreButtons[0]);
    await waitFor(() => {
      expect(db.accounts.find((a) => a.user.id === 6)?.user.is_restricted).toBe(true);
    });
  });

  it('DisputesPage lets Afi add a standalone note without uploading an image', async () => {
    await loginAsAfi();

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/moderation/disputes']}>
          <Routes>
            <Route path="/moderation/disputes" element={<DisputesPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const noteInput = await screen.findByPlaceholderText(/Motif du litige/i);
    fireEvent.change(noteInput, { target: { value: 'Vérification effectuée auprès du terrain.' } });
    fireEvent.click(screen.getByRole('button', { name: /Ajouter la note/i }));

    expect(
      await screen.findByText('Vérification effectuée auprès du terrain.')
    ).toBeInTheDocument();
  });

  it('MissionsListPage & MissionDetailPage show both parties and hide client-only review/milestone controls from Afi', async () => {
    await loginAsAfi();
    const db = getMockDb();
    const m1048 = db.missions.find((m) => m.id === 1048);
    if (m1048 && m1048.milestones[1]) {
      m1048.milestones[1].status = 'completed';
    }
    const m1019 = db.missions.find((m) => m.id === 1019);
    if (m1019) {
      m1019.review = null;
    }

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

    expect((await screen.findAllByText(/Akouvi D\. ↔/i)).length).toBeGreaterThan(0);

    // Ouvre la mission #1048 (jalon completed) : Afi ne doit pas voir "Valider le jalon"
    const seeBtns = screen.getAllByRole('button', { name: /Voir la mission/i });
    fireEvent.click(seeBtns[1]);
    expect(await screen.findByText(/Akouvi D\. ↔ Intervenant A\./i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Valider le jalon/i })).not.toBeInTheDocument();
  });

  it('MissionDetailPage hides client review form and ChatPage shows both parties for Afi', async () => {
    await loginAsAfi();
    const db = getMockDb();
    const m1019 = db.missions.find((m) => m.id === 1019);
    if (m1019) {
      m1019.review = null;
    }

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions/1019']}>
          <Routes>
            <Route path="/missions/:id" element={<MissionDetailPage />} />
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText(/Akouvi D\. ↔ Intervenant K\./i)).toBeInTheDocument();
    expect(screen.queryByText(/Noter la mission/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
    expect(
      await screen.findByRole('heading', { name: /Chat · Akouvi D\. ↔ Intervenant K\./i })
    ).toBeInTheDocument();
  });
});
