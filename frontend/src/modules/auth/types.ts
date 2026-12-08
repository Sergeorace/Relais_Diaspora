import type { PublicUser, UserRole } from '../../types/domain';

export interface AuthResponse {
  access_token?: string;
  token?: string;
  user: PublicUser;
  message?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  role?: UserRole;
}

export interface RegisterPayload {
  role: 'client' | 'intervenant';
  pseudonym: string;
  email: string;
  password: string;
  consent: boolean;
}
