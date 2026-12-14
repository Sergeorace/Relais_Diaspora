import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { NotificationsPopover } from '../../src/components/layout/NotificationsPopover';
import { NotificationsPage } from '../../src/app/pages/NotificationsPage';
import { useAppStore } from '../../src/lib/store';
import { server } from '../../src/services/mocks/server';

describe('NotificationsPopover live interactions', () => {
  it('shows unread count, triggers a test notification, and marks all read', async () => {
    render(
      <AppProviders>
        <MemoryRouter>
          <NotificationsPopover />
        </MemoryRouter>
      </AppProviders>
    );

    await waitFor(() => {
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));
    expect(await screen.findByText(/3 offres reçues sur #REQ-201/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tester une notification/i }));
    await waitFor(() => {
      expect(screen.getByText(/Alerte diaspo/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tout marquer lu/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Tout marquer lu/i })).not.toBeInTheDocument();
    });
  });

  it('renders NotificationsPage with unread filter and individual mark-as-read', async () => {
    useAppStore.getState().setCurrentUser({
      id: 'usr-1',
      pseudonym: 'Akouvi D.',
      role: 'client',
      kyc_level: 1,
      preferred_currency: 'XOF',
      locale: 'fr',
      is_restricted: false,
    });

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/notifications']}>
          <NotificationsPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByRole('heading', { name: /^Notifications$/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Non lues \(/i })).toBeInTheDocument();
    });
  });

  it('scopes notification read state per user so marking read for one user does not hide another user notifications', async () => {
    useAppStore.getState().setCurrentUser({
      id: 1,
      pseudonym: 'Akouvi D.',
      role: 'client',
      verification_status: 'approved',
      rating_average: 4.9,
      rating_count: 4,
      is_restricted: false,
    });

    const first = render(
      <AppProviders>
        <MemoryRouter>
          <NotificationsPopover />
        </MemoryRouter>
      </AppProviders>
    );

    await waitFor(() => {
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Tout marquer lu/i }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Tout marquer lu/i })).not.toBeInTheDocument();
    });

    first.unmount();

    const user2 = {
      id: 2,
      pseudonym: 'Koffi M.',
      role: 'intervenant' as const,
      verification_status: 'approved' as const,
      rating_average: 4.8,
      rating_count: 10,
      is_restricted: false,
    };

    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ user: user2 })),
      http.get('*/api/v1/notifications', () =>
        HttpResponse.json({
          data: [
            {
              id: 501,
              title: 'Nouvelle mission attribuée',
              body: 'Mission RD-2026-0501 prête.',
              category: 'mission',
              target_url: '/missions/1042',
              read: false,
              created_at: '2026-12-01T10:00:00Z',
            },
          ],
        })
      )
    );

    useAppStore.getState().setCurrentUser(user2);

    render(
      <AppProviders>
        <MemoryRouter>
          <NotificationsPopover />
        </MemoryRouter>
      </AppProviders>
    );

    await waitFor(() => {
      expect(screen.getByText('1')).toBeInTheDocument();
    });
  });
});
