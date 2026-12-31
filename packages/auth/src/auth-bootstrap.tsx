'use client';

import * as React from 'react';
import type { AuthenticatedUser } from '@devlab/contracts';
import { bootstrapSession, syncCsrfFromBootstrap } from './auth-actions';
import { subscribeAuthEvents } from './auth-channel';
import { BootstrapRecovery, RateLimitBanner } from './rate-limit-ui';
import { notifyTerminalAuthFailure, useAuthStore } from './store';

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
  const deferral = useAuthStore((state) => state.deferral);

  React.useEffect(() => {
    let cancelled = false;

    const unsubscribe = subscribeAuthEvents((message) => {
      if (message.type === 'logout' || message.type === 'session-invalidated') {
        useAuthStore.getState().bumpGeneration();
        notifyTerminalAuthFailure();
        return;
      }
      if (message.type === 'authenticated' && useAuthStore.getState().status === 'authenticated') {
        void syncCsrfFromBootstrap();
      }
    });

    async function run() {
      const current = useAuthStore.getState();
      // Fast Refresh and Strict Mode remount this tree. Do not drop an
      // in-memory session that login or a completed bootstrap already restored.
      if (current.status === 'authenticated' && current.accessToken && current.user) {
        return;
      }
      if (current.status !== 'deferred') {
        current.setStatus('initializing');
      }
      const ok = await bootstrapSession();
      if (cancelled) {
        return;
      }
      if (!ok) {
        settleFailedBootstrap();
      }
    }

    void run();
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  async function retry() {
    useAuthStore.getState().setStatus('initializing');
    if (!(await bootstrapSession())) {
      settleFailedBootstrap();
    }
  }

  if (status === 'initializing') {
    return null;
  }

  if (status === 'deferred' && deferral) {
    return (
      <BootstrapRecovery
        until={deferral.until}
        kind={deferral.kind}
        error={deferral.error}
        onRetry={retry}
      />
    );
  }

  return (
    <>
      {children}
      <RateLimitBanner />
    </>
  );
}

function settleFailedBootstrap(): void {
  const { status, clearAuthentication } = useAuthStore.getState();
  if (status !== 'authenticated' && status !== 'deferred') {
    clearAuthentication();
  }
}
