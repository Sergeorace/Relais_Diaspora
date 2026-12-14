import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { AdminLedgerPage } from '../../src/modules/admin';

describe('AdminLedgerPage payment movement clarity', () => {
  it('shows payment id, flow badges, translated transitions, and related amount header', async () => {
    render(
      <AppProviders>
        <MemoryRouter>
          <AdminLedgerPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByRole('tab', { name: /Mouvements paiement/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /Flux/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /Montant concerné/i })).toBeTruthy();

    expect(await screen.findByText(/Paiement #501/i)).toBeTruthy();
    expect(screen.getByText(/Commissions récoltées/i)).toBeTruthy();
    expect(screen.getByText(/Volume en séquestre/i)).toBeTruthy();
    expect(screen.getByText(/Volume versé \/ clôturé/i)).toBeTruthy();
    expect(screen.getByText(/Entrée séquestre/i)).toBeTruthy();
    expect(screen.getAllByText(/Sortie versement/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Litige \(bloqué\)/i)).toBeTruthy();
    expect(screen.getByText(/Fonds confirmés/i)).toBeTruthy();
  });
});
