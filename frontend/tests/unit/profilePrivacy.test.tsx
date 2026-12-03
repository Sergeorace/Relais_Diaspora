import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { ProfilePage, LoginPage } from '../../src/modules/auth';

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
      await screen.findByText(/Bon retour parmi nous|Welcome back/i, undefined, { timeout: 5000 })
    ).toBeInTheDocument();

    clickSpy.mockRestore();
  });
});
