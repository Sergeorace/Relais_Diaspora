import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { OffersComparisonPage } from '../../src/modules/offers';
import { ChatPage } from '../../src/modules/messaging';
import { PaymentsPage } from '../../src/modules/payments';

describe('Core UI modules against MSW', () => {
  it('renders offers comparison with ratings & zero phone/email', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/offers/101']}>
          <Routes>
            <Route path="/offers/:requestId" element={<OffersComparisonPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Intervenant K.')).toBeInTheDocument();
    expect(screen.getByText('Intervenant A.')).toBeInTheDocument();
    expect(screen.getByText('Intervenant M.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/koffi@relais\.tg|\+228/);
  });

  it('displays moderation warning when sending forbidden contact info in ChatPage', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/messages/1042']}>
          <Routes>
            <Route path="/messages/:missionId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    const input = await screen.findByPlaceholderText(/Écrire un message|Write a message/i);
    fireEvent.change(input, { target: { value: 'Mon numero est +228 90 12 34 56' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer|Send/i }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/Contact masqué|exchanging contact info is forbidden/i).length
      ).toBeGreaterThan(0);
    });
  });

  it('renders escrow payments state and fees breakdown', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/payments']}>
          <Routes>
            <Route path="/payments" element={<PaymentsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('Course · Marché')).toBeInTheDocument();
    expect(screen.getAllByText(/655,96 FCFA/i).length).toBeGreaterThan(0);

    const searchInput = screen.getByRole('searchbox');
    fireEvent.change(searchInput, { target: { value: 'inexistant_xyz' } });
    expect(screen.queryByText('Course · Marché')).not.toBeInTheDocument();
    expect(screen.getByText(/Aucun élément trouvé|No items found/i)).toBeInTheDocument();

    const clearBtn = screen.getByRole('button', { name: /Effacer la recherche|Clear search/i });
    fireEvent.click(clearBtn);
    expect(screen.getByText('Course · Marché')).toBeInTheDocument();
  });
});
