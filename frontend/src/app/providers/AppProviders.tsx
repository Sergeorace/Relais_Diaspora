import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { ToastBanner } from '../../components/layout/ToastBanner';
import i18n from '../../lib/i18n';
import { useAppStore } from '../../lib/store';
import { ApiError, setUnauthorizedHandler } from '../../services/api';
import { useCurrentUser } from '../../modules/auth';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 2;
      },
    },
  },
});

setUnauthorizedHandler(({ path, hadToken }) => {
  const store = useAppStore.getState();
  const hadSession = hadToken || store.currentUser !== null;
  store.setCurrentUser(null);
  queryClient.setQueryData(['auth', 'me'], null);
  if (hadSession && path !== '/auth/logout') {
    store.showToast(i18n.t('auth.sessionExpired'), 'warning');
  }
});

function SessionBootstrap({ children }: { children: React.ReactNode }) {
  const { refetch } = useCurrentUser();
  useEffect(() => {
    void refetch();
  }, [refetch]);
  return <>{children}</>;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <SessionBootstrap>{children}</SessionBootstrap>
        <ToastBanner />
      </QueryClientProvider>
    </I18nextProvider>
  );
}
