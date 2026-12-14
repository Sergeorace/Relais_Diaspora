import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { ChatPage } from '../../src/modules/messaging';
import { AdminLedgerPage } from '../../src/modules/admin';
import { apiRequest } from '../../src/services/api';

describe('Chat selection mode & immutable message backups', () => {
  it('allows batch delete via Selectionner while preserving immutable original in provider & admin Sauvegarde', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });

    const firstRender = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const input = await screen.findByPlaceholderText(/Écrire un message/i);
    fireEvent.change(input, { target: { value: 'Message original confidentiel chantier' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer/i }));

    expect(
      await screen.findByText('Message original confidentiel chantier')
    ).toBeInTheDocument();

    // Le client ne voit pas le bouton Sauvegarde, mais voit Sélectionner
    expect(screen.queryByRole('button', { name: /^Sauvegarde$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sélectionner/i }));
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[checkboxes.length - 1]);

    const deleteBatchBtn = screen.getByRole('button', { name: /Supprimer \(1\)/i });
    fireEvent.click(deleteBatchBtn);

    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Supprimer \(1\)/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText(/Message supprimé/i).length).toBeGreaterThan(0);

    firstRender.unmount();

    // L'intervenant assigné à la mission consulte la Sauvegarde en lecture seule
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'koffi@relais.tg' }),
    });

    const providerRender = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const backupBtn = await screen.findByRole('button', { name: /^Sauvegarde$/i });
    fireEvent.click(backupBtn);

    const backupDialog = await screen.findByRole('dialog');
    expect(
      await within(backupDialog).findByText(/Sauvegarde en lecture seule/i)
    ).toBeInTheDocument();
    expect(
      await within(backupDialog).findAllByText('Message original confidentiel chantier')
    ).not.toHaveLength(0);
    expect(within(backupDialog).queryByRole('button', { name: /Supprimer/i })).not.toBeInTheDocument();
    expect(within(backupDialog).queryByRole('button', { name: /Modifier/i })).not.toBeInTheDocument();

    providerRender.unmount();

    // L'Admin retrouve aussi la sauvegarde immuable dans Journal -> Sauvegarde messages
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais.tg' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <AdminLedgerPage />
        </MemoryRouter>
      </AppProviders>
    );

    fireEvent.click(await screen.findByRole('tab', { name: /Sauvegarde messages/i }));
    expect(
      (await screen.findAllByText('Message original confidentiel chantier')).length
    ).toBeGreaterThan(0);

    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });
  });
});
