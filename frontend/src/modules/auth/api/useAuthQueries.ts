import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';
import { clearAccessToken, getAccessToken, setAccessToken } from '../../../services/auth';
import { sanitizePublicUser } from '../../../lib/contactFilter';
import { clearOfflineUserCaches } from '../../../lib/offlineStore';
import { useAppStore } from '../../../lib/store';
import type { PublicUser } from '../../../types/domain';
import type { AuthResponse, LoginPayload, RegisterPayload } from '../types';

export function useCurrentUser() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);

  return useQuery<PublicUser | null>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const tokenBefore = getAccessToken();
      try {
        const res = await apiRequest<{ user: PublicUser }>('/auth/me');
        const clean = sanitizePublicUser(res.user);
        setCurrentUser(clean);
        return clean;
      } catch {
        if (getAccessToken() === tokenBefore) {
          setCurrentUser(null);
        }
        return useAppStore.getState().currentUser;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);

  return useMutation({
    mutationFn: async (payload: LoginPayload) => {
      await queryClient.cancelQueries({ queryKey: ['auth', 'me'] });
      const res = await apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.access_token || res.token) {
        setAccessToken(res.access_token ?? res.token ?? null);
      }
      const clean = sanitizePublicUser(res.user);
      setCurrentUser(clean);
      return clean;
    },
    onSuccess: (clean) => {
      queryClient.setQueryData(['auth', 'me'], clean);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useRegisterMutation() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: RegisterPayload) => {
      const res = await apiRequest<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.access_token || res.token) {
        setAccessToken(res.access_token ?? res.token ?? null);
      }
      const clean = sanitizePublicUser(res.user);
      setCurrentUser(clean);
      return clean;
    },
    onSuccess: (clean) => {
      queryClient.setQueryData(['auth', 'me'], clean);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/** Un simple code (inscription) ou un code accompagné de l'e-mail (connexion par OTP). */
type VerifyOtpInput = string | { code: string; email?: string };

export function useVerifyOtpMutation() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: VerifyOtpInput) => {
      const payload = typeof input === 'string' ? { code: input } : input;
      const res = await apiRequest<AuthResponse>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.access_token || res.token) {
        setAccessToken(res.access_token ?? res.token ?? null);
      }
      const clean = sanitizePublicUser(res.user);
      setCurrentUser(clean);
      return clean;
    },
    onSuccess: (clean) => {
      queryClient.setQueryData(['auth', 'me'], clean);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useKycUploadMutation() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { documentPreview: string; fileName: string }) => {
      const res = await apiRequest<{ user: PublicUser }>('/auth/kyc', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const clean = sanitizePublicUser(res.user);
      setCurrentUser(clean);
      return clean;
    },
    onSuccess: (clean) => {
      queryClient.setQueryData(['auth', 'me'], clean);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useLogoutMutation() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await apiRequest('/auth/logout', { method: 'POST' });
    },
    onSettled: () => {
      clearAccessToken();
      setCurrentUser(null);
      queryClient.clear();
      void clearOfflineUserCaches();
    },
  });
}

export function usePrivacyActions() {
  const setCurrentUser = useAppStore((s) => s.setCurrentUser);
  const queryClient = useQueryClient();

  const exportData = useMutation({
    mutationFn: () => apiRequest<Record<string, unknown>>('/me/privacy/export'),
  });

  const anonymizeAccount = useMutation({
    mutationFn: () => apiRequest('/me/privacy/anonymize', { method: 'POST' }),
    onSuccess: () => {
      clearAccessToken();
      setCurrentUser(null);
      queryClient.clear();
      void clearOfflineUserCaches();
    },
  });

  const changePassword = useMutation({
    mutationFn: (payload: { current_password: string; new_password: string }) =>
      apiRequest<{ message: string }>('/auth/password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });

  return { exportData, anonymizeAccount, changePassword };
}