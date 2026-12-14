import { clearAccessToken, getAccessToken } from './auth';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const PUBLIC_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/verify-otp',
  '/auth/resend-otp',
]);

type UnauthorizedHandler = (info: { path: string; hadToken: boolean }) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

async function runInMemoryMock(path: string, fetchInit: RequestInit): Promise<Response | null> {
  const [{ ensureMockDbHydrated }, { getResponse }, { handlers }] = await Promise.all([
    import('./mocks/db'),
    import('msw'),
    import('./mocks/handlers'),
  ]);
  await ensureMockDbHydrated();
  const fullUrl = new URL(`${API_BASE}${path}`, window.location.origin).toString();
  const req = new Request(fullUrl, fetchInit);
  const mocked = await getResponse(handlers, req);
  return mocked ?? null;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const fetchInit: RequestInit = {
    ...options,
    credentials: 'include',
    headers,
  };

  const canUseInMemoryMock =
    import.meta.env.VITE_USE_MOCKS === 'true' &&
    !import.meta.env.VITEST &&
    typeof window !== 'undefined';

  let response: Response;
  if (canUseInMemoryMock) {
    const mocked = await runInMemoryMock(path, fetchInit);
    response = mocked ?? (await fetch(`${API_BASE}${path}`, fetchInit));
  } else {
    response = await fetch(`${API_BASE}${path}`, fetchInit);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const normalizedPath = path.split('?')[0];
    if (
      response.status === 401 &&
      !PUBLIC_AUTH_PATHS.has(normalizedPath) &&
      getAccessToken() === token
    ) {
      clearAccessToken();
      unauthorizedHandler?.({ path: normalizedPath, hadToken: Boolean(token) });
    }
    const msg =
      typeof (payload as { message?: string }).message === 'string'
        ? (payload as { message: string }).message
        : `Erreur API (${response.status})`;
    throw new ApiError(msg, response.status, payload);
  }

  const method = (options.method ?? 'GET').toUpperCase();
  if (canUseInMemoryMock && method !== 'GET') {
    const { persistMockDb } = await import('./mocks/db');
    await persistMockDb();
  }

  return payload as T;
}
