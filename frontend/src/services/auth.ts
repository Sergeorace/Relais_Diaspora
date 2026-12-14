import type { UserRole } from '../types/domain';

/**
 * Gestion sécurisée du jeton d'accès EXCLUSIVEMENT EN MÉMOIRE (jamais dans localStorage).
 */
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
}

export function getHomeRouteForRole(role: UserRole | undefined | null): string {
  if (role === 'admin') return '/admin';
  if (role === 'responsable') return '/moderation';
  return '/dashboard';
}
