'use client';

import * as React from 'react';
import type { AuthenticatedUser } from '@devlab/contracts';
import { bootstrapSession } from './auth-actions';
import { useAuthStore } from './store';

type BootstrapPayload = {
  accessToken: string;
  user: AuthenticatedUser;
  csrfToken?: string;
};

declare global {
  interface Window {
    __DEVLAB_AUTH_BOOTSTRAP__?: BootstrapPayload;
    __DEVLAB_AUTH_DISABLED__?: boolean;
  }
}

/**
 * Initializes authentication on mount:
 * 1. Optional Playwright in-memory bootstrap
 * 2. Otherwise CSRF bootstrap + refresh cookie
 *
 * Never persists access or refresh tokens to browser storage.
 */
export function AuthBootstrap({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      useAuthStore.getState().setStatus('initializing');
      const ok = await bootstrapSession();
      if (cancelled) {
        return;
      }
      if (!ok && useAuthStore.getState().status !== 'authenticated') {
        useAuthStore.getState().clearAuthentication();
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'initializing') {
    return null;
  }

  return children;
}
