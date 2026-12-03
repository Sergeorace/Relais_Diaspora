import '@testing-library/jest-dom';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from '../services/mocks/server';
import { resetMockDb } from '../services/mocks/db';
import { clearAccessToken } from '../services/auth';

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));

afterEach(() => {
  server.resetHandlers();
  resetMockDb();
  clearAccessToken();
});

afterAll(() => server.close());
