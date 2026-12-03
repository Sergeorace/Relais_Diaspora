import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import { AppProviders } from './app/providers/AppProviders';
import { AppRouter } from './app/router/AppRouter';

async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCKS === 'true') {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations
          .filter((r) => !r.active?.scriptURL.includes('mockServiceWorker.js'))
          .map((r) => r.unregister())
      );
    }
    const { worker } = await import('./services/mocks/browser');
    await worker.start({
      onUnhandledRequest: 'bypass',
    });
  }
}

void enableMocking().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <AppProviders>
        <AppRouter />
      </AppProviders>
    </React.StrictMode>
  );
});
