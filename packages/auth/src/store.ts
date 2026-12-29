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
  /** Incremented on logout/invalidation so stale refresh responses cannot restore a session. */
  authGeneration: number;
  /** When true, automatic refresh must not restore a session (uncertain logout or ambiguous refresh). */
  blockAutoRefresh: boolean;
  setAuthenticated: (input: {
    user: AuthenticatedUser;
    accessToken: string;
    csrfToken?: string | null;
    generation?: number;
  }) => boolean;
  setCsrfToken: (csrfToken: string | null) => void;
  setStatus: (status: AuthStatus) => void;
  setBlockAutoRefresh: (blocked: boolean) => void;
  clearAuthentication: (options?: { blockAutoRefresh?: boolean }) => void;
  bumpGeneration: () => number;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  csrfToken: null,
  status: 'initializing',
  authGeneration: 0,
  blockAutoRefresh: false,
  setAuthenticated: ({ user, accessToken, csrfToken, generation }) => {
    if (generation !== undefined && generation !== get().authGeneration) {
      return false;
    }
    set((state) => ({
      user,
      accessToken,
      csrfToken: csrfToken === undefined ? state.csrfToken : csrfToken,
      status: 'authenticated',
      blockAutoRefresh: false,
    }));
    return true;
  },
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
  bumpGeneration: () => {
    const next = get().authGeneration + 1;
    set({ authGeneration: next });
    return next;
  },
}));

export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}

export function getCsrfToken(): string | null {
  return useAuthStore.getState().csrfToken;
}

export function getAuthGeneration(): number {
  return useAuthStore.getState().authGeneration;
}

export function clearAuthentication(options?: { blockAutoRefresh?: boolean }): void {
  useAuthStore.getState().clearAuthentication(options);
}

type AuthFailureHandler = () => void;

let authFailureHandler: AuthFailureHandler | null = null;

export function setAuthFailureHandler(handler: AuthFailureHandler | null): void {
  authFailureHandler = handler;
}

export function notifyTerminalAuthFailure(options?: { blockAutoRefresh?: boolean }): void {
  useAuthStore.getState().clearAuthentication(options);
  authFailureHandler?.();
}
