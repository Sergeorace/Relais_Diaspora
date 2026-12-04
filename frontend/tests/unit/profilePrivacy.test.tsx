import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { ProfilePage, LoginPage, UserSettingsPage } from '../../src/modules/auth';

describe('Profile privacy actions (export & anonymize)', () => {
  it('triggers PDF data download and anonymizes account cleanly', async () => {
    const createUrlMock = vi.fn((blob: Blob | MediaSource) => {
      expect(blob instanceof Blob).toBe(true);
      if (blob instanceof Blob) {
        expect(blob.type).toBe('application/pdf');
      }
      return 'blob:mock-export';
    });
    const revokeUrlMock = vi.fn();
    URL.createObjectURL = createUrlMock;
    URL.revokeObjectURL = revokeUrlMock;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const exportBtn = await screen.findByRole('button', {
      name: /Exporter mes données/i,
    });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(createUrlMock).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Anonymiser mon compte/i }));
    const dialogButtons = await screen.findAllByRole('button', {
      name: /Anonymiser mon compte/i,
    });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);

    expect(
      await screen.findByText(/Bon retour parmi nous|Welcome back/i)
    ).toBeInTheDocument();

    clickSpy.mockRestore();
  });

  it('validates matching password confirmation and updates password in UserSettingsPage', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<UserSettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const currentInput = await screen.findByLabelText(/^Mot de passe actuel$|^Current password$/i);
    const newInput = screen.getByLabelText(/^Nouveau mot de passe$|^New password$/i);
    const confirmInput = screen.getByLabelText(
      /^Confirmer le nouveau mot de passe$|^Confirm new password$/i
    );

    fireEvent.change(currentInput, { target: { value: 'password123' } });
    fireEvent.change(newInput, { target: { value: 'NouveauPass@2026' } });
    fireEvent.change(confirmInput, { target: { value: 'AutrePass@2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe|Update password/i }));

    expect(await screen.findByText(/ne correspondent pas/i)).toBeInTheDocument();

    fireEvent.change(confirmInput, { target: { value: 'NouveauPass@2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe|Update password/i }));

    expect(await screen.findByText(/Mot de passe mis à jour avec succès/i)).toBeInTheDocument();
  });
});
