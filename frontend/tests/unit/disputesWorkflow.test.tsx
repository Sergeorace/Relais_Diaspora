import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { DisputesPage } from '../../src/modules/moderation';
import { PaymentsPage } from '../../src/modules/payments';
import { apiRequest } from '../../src/services/api';

describe('Disputes & proof evidence workflow', () => {
  it('attaches proof photos when opening a dispute from PaymentsPage', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'akouvi@diaspora.example' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <PaymentsPage />
        </MemoryRouter>
      </AppProviders>
    );

    const openBtns = await screen.findAllByRole('button', { name: /Signaler un litige/i });
    fireEvent.click(openBtns[0]);

    const dialog = await screen.findByRole('dialog');
    const reasonInput = within(dialog).getByLabelText(/Motif du litige/i);
    fireEvent.change(reasonInput, { target: { value: 'Livraison incomplète constatée' } });

    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File(['png-bytes'], 'preuve.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    expect(await within(dialog).findByText(/1 photo\(s\) jointe\(s\)/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Envoyer le litige/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('requires decision note + confirmation, locks old evidence on resolve, and supports archival evidence & tabs', async () => {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@relais.tg' }),
    });

    render(
      <AppProviders>
        <MemoryRouter>
          <DisputesPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('#1031')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /À traiter/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Résolus/i })).toBeInTheDocument();

    // Sans note de décision, la confirmation ne s'ouvre pas
    const releaseButtons = screen.getAllByRole('button', { name: /Verser à l’intervenant/i });
    fireEvent.click(releaseButtons[0]);
    expect(screen.getByText(/au moins 3 caractères/i)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Avec note valide -> modale de confirmation irréversible
    const noteInputs = screen.getAllByLabelText(/Note de décision/i);
    fireEvent.change(noteInputs[0], { target: { value: 'Preuves photo conformes.' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Verser à l’intervenant/i })[0]);

    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Verser à l’intervenant/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Une fois résolu : l'onglet Résolus affiche le dossier en mode audit + téléchargement + archivage
    fireEvent.click(screen.getByRole('tab', { name: /Résolus/i }));
    expect(await screen.findByText(/Dossier clôturé · preuves initiales verrouillées/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Télécharger/i }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Supprimer 1/i })).not.toBeInTheDocument();

    // Ajout d'une pièce d'archivage post-résolution
    const archiveNote = screen.getByPlaceholderText(/Note d’archivage/i);
    fireEvent.change(archiveNote, { target: { value: 'Bordereau de virement' } });
    const archiveFileInput = document.querySelector(
      'input[type="file"][accept="image/jpeg,image/png,image/webp"]'
    ) as HTMLInputElement;
    const archiveFile = new File(['jpg-bytes'], 'virement.jpg', { type: 'image/jpeg' });
    fireEvent.change(archiveFileInput, { target: { files: [archiveFile] } });

    expect(await screen.findByText(/\[Post-résolution\] Bordereau de virement/i)).toBeInTheDocument();
  });
});
