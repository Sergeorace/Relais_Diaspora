import { create } from 'zustand';
import type { CurrencyCode, PublicUser } from '../types/domain';
import i18n from './i18n';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppUIState {
  currentUser: PublicUser | null;
  theme: 'light' | 'dark';
  currency: CurrencyCode;
  language: 'fr' | 'en';
  searchQuery: string;
  queuedCount: number;
  toast: ToastState | null;
  pushEnabled: boolean;
  setCurrentUser: (user: PublicUser | null) => void;
  toggleTheme: () => void;
  setCurrency: (currency: CurrencyCode) => void;
  setLanguage: (lang: 'fr' | 'en') => void;
  setSearchQuery: (q: string) => void;
  setQueuedCount: (count: number) => void;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  clearToast: () => void;
  setPushEnabled: (enabled: boolean) => void;
}

function createAppStore() {
  return create<AppUIState>((set) => ({
    currentUser: null,
    theme: 'light',
    currency: 'XOF',
    language: 'fr',
    searchQuery: '',
    queuedCount: 0,
    toast: null,
    pushEnabled: false,
    setCurrentUser: (currentUser) => set({ currentUser }),
    toggleTheme: () =>
      set((state) => {
        const next = state.theme === 'light' ? 'dark' : 'light';
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', next === 'dark');
        }
        return { theme: next };
      }),
    setCurrency: (currency) => set({ currency }),
    setLanguage: (language) => {
      void i18n.changeLanguage(language);
      set({ language });
    },
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setQueuedCount: (queuedCount) => set({ queuedCount }),
    showToast: (message, tone = 'info') => set({ toast: { message, tone } }),
    clearToast: () => set({ toast: null }),
    setPushEnabled: (pushEnabled) => set({ pushEnabled }),
  }));
}

type AppStoreHook = ReturnType<typeof createAppStore>;
const globalStoreHolder = globalThis as { __RELAIS_APP_STORE__?: AppStoreHook };

export const useAppStore: AppStoreHook =
  !import.meta.env.VITEST && globalStoreHolder.__RELAIS_APP_STORE__
    ? globalStoreHolder.__RELAIS_APP_STORE__
    : (globalStoreHolder.__RELAIS_APP_STORE__ = createAppStore());
