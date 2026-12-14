import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { MissionsListPage } from '../../src/modules/missions';
import { ZoneMap } from '../../src/components/shared/ZoneMap';

describe('MissionsListPage status filters & ZoneMap dynamic pins', () => {
  it('defaults to En cours tab (hiding confirmed missions) and switches to Terminées / Toutes', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/missions']}>
          <Routes>
            <Route path="/missions" element={<MissionsListPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText('#1042')).toBeInTheDocument();
    expect(screen.queryByText('#1019')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Terminées|Completed/i }));
    expect(await screen.findByText('#1019')).toBeInTheDocument();
    expect(screen.queryByText('#1042')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Toutes|All/i }));
    expect(await screen.findByText('#1042')).toBeInTheDocument();
    expect(screen.getByText('#1019')).toBeInTheDocument();
  });

  it('renders zero SVG pins when empty and interactive pins matching provided missions', () => {
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <AppProviders>
        <ZoneMap mode="missions" zoneLabel="Aucune zone active" pins={[]} onSelectPin={onSelect} />
      </AppProviders>
    );

    expect(container.querySelectorAll('svg[role="img"] circle')).toHaveLength(0);
    expect(screen.getByText(/Aucun élément trouvé|No items found/i)).toBeInTheDocument();

    rerender(
      <AppProviders>
        <ZoneMap
          mode="missions"
          zoneLabel="Tokoin · Baguida"
          pins={[
            { id: 1, label: 'Tokoin, Lomé', amountLabel: '40 000 FCFA' },
            { id: 2, label: 'Baguida, Lomé', amountLabel: '25 000 FCFA' },
          ]}
          onSelectPin={onSelect}
        />
      </AppProviders>
    );

    expect(container.querySelectorAll('svg[role="img"] circle')).toHaveLength(4);
    const baguidaMarker = screen.getByRole('button', { name: /Baguida, Lomé — 25 000 FCFA/i });
    fireEvent.click(baguidaMarker);
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});
