import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { LoginPage } from '../../src/modules/auth';
import { loginSchema, registerStep1Schema } from '../../src/modules/auth/schemas/authSchemas';
import { getAccessToken } from '../../src/services/auth';

describe('Auth schemas & LoginPage flow', () => {
  it('validates login and registration schemas strictly with Zod', () => {
    expect(loginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      loginSchema.safeParse({ email: 'akouvi@diaspora.example', password: 'password123' }).success
    ).toBe(true);

    expect(
      registerStep1Schema.safeParse({
        role: 'client',
        pseudonym: 'Akouvi D.',
        email: 'akouvi@diaspora.example',
        password: 'password123',
        consent: false,
      }).success
    ).toBe(false);
  });

  it('logs in via MSW without storing access token in localStorage', async () => {
    render(
      <AppProviders>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AppProviders>
    );

    fireEvent.change(screen.getByLabelText(/E-mail|Email/i), {
      target: { value: 'akouvi.montreal@example.test' },
    });
    fireEvent.change(screen.getByLabelText(/^(Mot de passe|Password)$/i), {
      target: { value: 'Diaspora@2026!' },
    });

    const submitBtn = screen.getByRole('button', { name: /Se connecter|Sign in/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(getAccessToken()).toMatch(/^mock-jwt-/);
    });
    expect(window.localStorage.length).toBe(0);
  });
});
