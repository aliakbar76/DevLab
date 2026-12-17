import type { AuthenticatedUser } from '@devlab/contracts';
import { create } from 'zustand';

export type AuthStatus =
  | 'initializing'
  | 'authenticated'
  | 'unauthenticated'
  | 'refreshing';

type AuthState = {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  csrfToken: string | null;
  status: AuthStatus;
  /** When true, automatic refresh must not restore a session (uncertain logout). */
  blockAutoRefresh: boolean;
  setAuthenticated: (input: {
    user: AuthenticatedUser;
    accessToken: string;
    csrfToken?: string | null;
  }) => void;
  setCsrfToken: (csrfToken: string | null) => void;
  setStatus: (status: AuthStatus) => void;
  setBlockAutoRefresh: (blocked: boolean) => void;
  clearAuthentication: (options?: { blockAutoRefresh?: boolean }) => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  csrfToken: null,
  status: 'initializing',
  blockAutoRefresh: false,
  setAuthenticated: ({ user, accessToken, csrfToken }) =>
    set((state) => ({
      user,
      accessToken,
      csrfToken: csrfToken === undefined ? state.csrfToken : csrfToken,
      status: 'authenticated',
      blockAutoRefresh: false,
    })),
  setCsrfToken: (csrfToken) => set({ csrfToken }),
  setStatus: (status) => set({ status }),
  setBlockAutoRefresh: (blockAutoRefresh) => set({ blockAutoRefresh }),
  clearAuthentication: (options) =>
    set({
      user: null,
      accessToken: null,
      csrfToken: null,
      status: 'unauthenticated',
      blockAutoRefresh: options?.blockAutoRefresh ?? false,
    }),
}));

export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}

export function getCsrfToken(): string | null {
  return useAuthStore.getState().csrfToken;
}

export function clearAuthentication(options?: { blockAutoRefresh?: boolean }): void {
  useAuthStore.getState().clearAuthentication(options);
}
