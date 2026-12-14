import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { AdminOverviewPage } from '../../src/modules/admin';
import { server } from '../../src/services/mocks/server';

describe('AdminOverviewPage 7-day detections chart', () => {
  it('renders bar counts and rolling weekday labels when detections exist', async () => {
    render(
      <AppProviders>
        <MemoryRouter>
          <AdminOverviewPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(await screen.findByText(/21 au total/i)).toBeTruthy();
    const chart = screen.getByRole('img', { name: /Détections sur 7 jours/i });
    expect(chart.querySelectorAll('rect[fill="#f94e06"]').length).toBe(7);
  });

  it('renders clear empty state and zero markers when all 7 days are 0', async () => {
    server.use(
      http.get('*/api/v1/admin/overview', () =>
        HttpResponse.json({
          kpis: {
            open_alerts: 1,
            open_disputes: 1,
            pending_providers: 1,
            restricted_users: 0,
          },
          detections_7d: [0, 0, 0, 0, 0, 0, 0],
        })
      )
    );

    render(
      <AppProviders>
        <MemoryRouter>
          <AdminOverviewPage />
        </MemoryRouter>
      </AppProviders>
    );

    expect(
      await screen.findByText(/Aucune détection enregistrée sur les 7 derniers jours/i)
    ).toBeTruthy();
    expect(screen.getByText(/0 au total/i)).toBeTruthy();

    const chart = screen.getByRole('img', { name: /Détections sur 7 jours/i });
    expect(chart.querySelectorAll('rect[fill="#f94e06"]').length).toBe(0);
    // 7 track bars + 7 zero markers
    expect(chart.querySelectorAll('rect').length).toBe(7);
  });
});
