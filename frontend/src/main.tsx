import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import { AppProviders } from './app/providers/AppProviders';
import { AppRouter } from './app/router/AppRouter';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([
    promise,
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);
}

async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCKS !== 'true') {
    return;
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await withTimeout(navigator.serviceWorker.getRegistrations(), 1200);
      if (registrations) {
        await withTimeout(
          Promise.all(
            registrations
              .filter((r) => !r.active?.scriptURL.includes('mockServiceWorker.js'))
              .map((r) => r.unregister())
          ),
          1200
        );
      }
    }
    const [{ ensureMockDbHydrated }, { worker }] = await Promise.all([
      import('./services/mocks/db'),
      import('./services/mocks/browser'),
    ]);
    await withTimeout(ensureMockDbHydrated(), 1000);
    await withTimeout(
      worker.start({
        onUnhandledRequest: 'bypass',
        quiet: true,
      }),
      2000
    );
  } catch {
    // Fallback: apiRequest() in src/services/api.ts executes MSW handlers directly in memory.
  }
}

void enableMocking().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <AppProviders>
        <AppRouter />
      </AppProviders>
    </React.StrictMode>
  );
});
