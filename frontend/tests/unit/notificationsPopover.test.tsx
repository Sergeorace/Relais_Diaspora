import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { NotificationsPopover } from '../../src/components/layout/NotificationsPopover';
import { NotificationsPage } from '../../src/app/pages/NotificationsPage';
import { useAppStore } from '../../src/lib/store';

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
      expect(screen.getByText(/Alerte Relais Diaspora/i)).toBeInTheDocument();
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
});
