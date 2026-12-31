import {
  authSessionsResponseSchema,
  csrfBootstrapResponseSchema,
  loginResponseSchema,
  registerResponseSchema,
  type LoginRequest,
  type RegisterRequest,
} from '@devlab/contracts';
import { apiRequest } from './api-client';
import {
  ApiError,
  isRateLimitError,
  isTemporaryAuthFailure,
  isTransientApiError,
  retryAfterOf,
} from './api-error';
import { publishAuthEvent } from './auth-channel';
import { useRateLimitStore } from './rate-limit-store';
import {
  activeCooldownError,
  getInFlightRefresh,
  refreshAccessToken,
  setLogoutPending,
  startRefreshCooldown,
} from './refresh-coordinator';
import { notifyTerminalAuthFailure, useAuthStore } from './store';

let inFlightBootstrap: Promise<boolean> | null = null;

function clearAuthDisabledFlags(): void {
  if (typeof window === 'undefined') {
    return;
  }
  delete window.__DEVLAB_AUTH_DISABLED__;
  window.sessionStorage.removeItem('__devlab_auth_disabled');
}

export async function loginWithPassword(input: LoginRequest) {
  const raw = await apiRequest<unknown>('/auth/login', {
    method: 'POST',
    body: input,
    anonymous: true,
    skipRefresh: true,
    handlesRateLimit: true,
  });
  const parsed = loginResponseSchema.parse(raw);
  clearAuthDisabledFlags();
  useAuthStore.getState().setAuthenticated({
    user: parsed.user,
    accessToken: parsed.accessToken,
    csrfToken: parsed.csrfToken,
  });
  publishAuthEvent({ type: 'authenticated' });
  return parsed;
}

export async function registerAccount(input: RegisterRequest) {
  const raw = await apiRequest<unknown>('/auth/register', {
    method: 'POST',
    body: input,
    anonymous: true,
    skipRefresh: true,
    handlesRateLimit: true,
  });
  return registerResponseSchema.parse(raw);
}

/**
 * Clears local auth state and best-effort revokes the server session.
 * On network/server failure, blocks automatic re-auth until explicit login.
 */
export type LogoutResult = {
  serverRevoked: boolean;
  /** True when the server deferred the logout and the session was kept. */
  deferred?: boolean;
};

export async function logout(): Promise<LogoutResult> {
  setLogoutPending(true);
  const inFlight = getInFlightRefresh();
  if (inFlight) {
    await inFlight.catch(() => undefined);
  }

  let failure: unknown;
  let serverRevoked = false;
  try {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      skipRefresh: true,
      handlesRateLimit: true,
    });
    serverRevoked = true;
  } catch (error) {
    failure = error;
  } finally {
    setLogoutPending(false);
  }

  if (isTransientApiError(failure)) {
    useRateLimitStore
      .getState()
      .show(retryAfterOf(failure), isRateLimitError(failure) ? 'limited' : 'unavailable');
    return { serverRevoked: false, deferred: true };
  }

  if (typeof window !== 'undefined') {
    delete window.__DEVLAB_AUTH_BOOTSTRAP__;
    window.__DEVLAB_AUTH_DISABLED__ = true;
    window.sessionStorage.setItem('__devlab_auth_disabled', '1');
  }

  useAuthStore.getState().bumpGeneration();
  publishAuthEvent({ type: 'logout' });

  if (!serverRevoked) {
    notifyTerminalAuthFailure({ blockAutoRefresh: true });
    return { serverRevoked: false };
  }

  useAuthStore.getState().clearAuthentication({ blockAutoRefresh: false });
  return { serverRevoked };
}

async function runBootstrap(): Promise<boolean> {
  const authDisabled =
    typeof window !== 'undefined' &&
    (window.__DEVLAB_AUTH_DISABLED__ ||
      window.sessionStorage.getItem('__devlab_auth_disabled') === '1');

  const bootstrap = typeof window !== 'undefined' ? window.__DEVLAB_AUTH_BOOTSTRAP__ : undefined;
  if (!authDisabled && bootstrap?.accessToken && bootstrap.user) {
    useAuthStore.getState().setAuthenticated({
      user: bootstrap.user,
      accessToken: bootstrap.accessToken,
      csrfToken: bootstrap.csrfToken ?? null,
    });
    return true;
  }

  try {
    const cooldown = activeCooldownError();
    if (cooldown) {
      throw cooldown;
    }
    const csrfRaw = await apiRequest<unknown>('/auth/csrf', {
      method: 'GET',
      anonymous: true,
      skipRefresh: true,
      handlesRateLimit: true,
    }).catch((error: unknown) => {
      if (error instanceof ApiError && isTransientApiError(error)) {
        startRefreshCooldown(error);
      }
      throw error;
    });
    const csrf = csrfBootstrapResponseSchema.parse(csrfRaw);
    if (!csrf.authenticated || !csrf.csrfToken) {
      useAuthStore.getState().clearAuthentication();
      return false;
    }
    useAuthStore.getState().setCsrfToken(csrf.csrfToken);
    await refreshAccessToken();
    return true;
  } catch (error) {
    if (isTemporaryAuthFailure(error)) {
      useAuthStore
        .getState()
        .deferBootstrap(
          retryAfterOf(error),
          isRateLimitError(error) ? 'limited' : 'unavailable',
          error,
        );
      return false;
    }
    useAuthStore.getState().clearAuthentication();
    return false;
  }
}

export async function bootstrapSession(): Promise<boolean> {
  if (inFlightBootstrap) {
    return inFlightBootstrap;
  }
  inFlightBootstrap = runBootstrap().finally(() => {
    inFlightBootstrap = null;
  });
  return inFlightBootstrap;
}

export async function syncCsrfFromBootstrap(): Promise<void> {
  try {
    const csrfRaw = await apiRequest<unknown>('/auth/csrf', {
      method: 'GET',
      anonymous: true,
      skipRefresh: true,
      handlesRateLimit: true,
    });
    const csrf = csrfBootstrapResponseSchema.parse(csrfRaw);
    if (csrf.authenticated && csrf.csrfToken) {
      useAuthStore.getState().setCsrfToken(csrf.csrfToken);
    }
  } catch {
    // Another tab refreshed; CSRF sync is best-effort.
  }
}

export async function listSessions() {
  const raw = await apiRequest<unknown>('/auth/sessions', { handlesRateLimit: true });
  return authSessionsResponseSchema.parse(raw);
}

export async function revokeSession(sessionId: string) {
  await apiRequest<void>(`/auth/sessions/${sessionId}`, {
    method: 'DELETE',
    handlesRateLimit: true,
  });
}

export async function revokeAllSessions() {
  await apiRequest<void>('/auth/sessions', { method: 'DELETE', handlesRateLimit: true });
}

export function resetBootstrapCoordinator(): void {
  inFlightBootstrap = null;
}
