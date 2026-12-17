import {
  authSessionsResponseSchema,
  csrfBootstrapResponseSchema,
  loginResponseSchema,
  registerResponseSchema,
  type LoginRequest,
  type RegisterRequest,
} from '@devlab/contracts';
import { apiRequest, ApiError } from './api-client';
import { refreshAccessToken } from './refresh-coordinator';
import { useAuthStore } from './store';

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
  });
  const parsed = loginResponseSchema.parse(raw);
  // Logout sets test-isolation flags that must not block cookie refresh after a new login.
  clearAuthDisabledFlags();
  useAuthStore.getState().setAuthenticated({
    user: parsed.user,
    accessToken: parsed.accessToken,
    csrfToken: parsed.csrfToken,
  });
  return parsed;
}

export async function registerAccount(input: RegisterRequest) {
  const raw = await apiRequest<unknown>('/auth/register', {
    method: 'POST',
    body: input,
    anonymous: true,
    skipRefresh: true,
  });
  return registerResponseSchema.parse(raw);
}

/**
 * Clears local auth state and best-effort revokes the server session.
 * On network/server failure, blocks automatic re-auth until explicit login.
 */
export async function logout(): Promise<{ serverRevoked: boolean }> {
  if (typeof window !== 'undefined') {
    delete window.__DEVLAB_AUTH_BOOTSTRAP__;
    window.__DEVLAB_AUTH_DISABLED__ = true;
    window.sessionStorage.setItem('__devlab_auth_disabled', '1');
  }

  let serverRevoked = false;
  try {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      skipRefresh: true,
    });
    serverRevoked = true;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 204)) {
      serverRevoked = error.status !== 401 ? true : false;
    }
    useAuthStore.getState().clearAuthentication({ blockAutoRefresh: true });
    return { serverRevoked: false };
  }

  useAuthStore.getState().clearAuthentication({ blockAutoRefresh: false });
  return { serverRevoked };
}

export async function bootstrapSession(): Promise<boolean> {
  const authDisabled =
    typeof window !== 'undefined' &&
    (window.__DEVLAB_AUTH_DISABLED__ ||
      window.sessionStorage.getItem('__devlab_auth_disabled') === '1');

  // E2E isolation flag only suppresses in-memory Playwright bootstrap injection.
  // It must not block HttpOnly cookie refresh after a real login.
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
    const csrfRaw = await apiRequest<unknown>('/auth/csrf', {
      method: 'GET',
      anonymous: true,
      skipRefresh: true,
    });
    const csrf = csrfBootstrapResponseSchema.parse(csrfRaw);
    if (!csrf.authenticated || !csrf.csrfToken) {
      useAuthStore.getState().clearAuthentication();
      return false;
    }
    useAuthStore.getState().setCsrfToken(csrf.csrfToken);
    await refreshAccessToken();
    return true;
  } catch {
    useAuthStore.getState().clearAuthentication();
    return false;
  }
}

export async function listSessions() {
  const raw = await apiRequest<unknown>('/auth/sessions');
  return authSessionsResponseSchema.parse(raw);
}

export async function revokeSession(sessionId: string) {
  await apiRequest<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
}

export async function revokeAllSessions() {
  await apiRequest<void>('/auth/sessions', { method: 'DELETE' });
}
