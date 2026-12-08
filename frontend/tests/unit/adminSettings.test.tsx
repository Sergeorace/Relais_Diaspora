import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { AdminSettingsPage } from '../../src/modules/admin';

describe('AdminSettingsPage (passwords, signer & signature)', () => {
  it('allows updating receipt signer name and resetting a user password', async () => {
    render(
      <AppProviders>
        <MemoryRouter>
          <AdminSettingsPage />
        </MemoryRouter>
      </AppProviders>
    );

    const signerInput = await screen.findByLabelText(/Nom affiché sur les reçus/i);
    fireEvent.change(signerInput, { target: { value: 'Directeur Relais' } });
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/i }));

    await waitFor(() => {
      expect((signerInput as HTMLInputElement).value).toBe('Directeur Relais');
    });

    const newPwdInputs = screen.getAllByLabelText(/Nouveau mot de passe/i);
    fireEvent.change(newPwdInputs[newPwdInputs.length - 1], {
      target: { value: 'NouveauPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Appliquer le mot de passe/i }));

    await waitFor(() => {
      expect((newPwdInputs[newPwdInputs.length - 1] as HTMLInputElement).value).toBe('');
    });
  });
});
