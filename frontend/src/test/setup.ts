import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { queryClient } from '../app/providers/AppProviders';
import { server } from '../services/mocks/server';
import { resetMockDb } from '../services/mocks/db';
import { clearAccessToken } from '../services/auth';

configure({ asyncUtilTimeout: 8000 });

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockDb();
  clearAccessToken();
  queryClient.clear();
});

afterAll(() => server.close());
