import {
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  REFRESHABLE_AUTH_ERROR_CODES,
  csrfBootstrapResponseSchema,
  refreshResponseSchema,
  type AuthErrorCode,
  type RefreshResponse,
} from '@devlab/contracts';
import { publishAuthEvent, withRefreshLock } from './auth-channel';
import { getAuthGeneration, notifyTerminalAuthFailure, useAuthStore } from './store';

type RefreshResult = RefreshResponse;

let inFlightRefresh: Promise<RefreshResult> | null = null;

function resolveApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4400';
}

function readErrorCode(body: unknown): AuthErrorCode | undefined {
  if (typeof body === 'object' && body !== null && 'code' in body) {
    const code = (body as { code: unknown }).code;
    if (typeof code === 'string') {
      return code as AuthErrorCode;
    }
  }
  return undefined;
}

export function isAuthEndpoint(path: string): boolean {
  return (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh') ||
    path.startsWith('/auth/csrf') ||
    path.startsWith('/auth/logout')
  );
}

export function isRefreshableFailure(status: number, body: unknown): boolean {
  if (status !== 401) {
    return false;
  }
  const code = readErrorCode(body);
  if (!code) {
    return false;
  }
  return REFRESHABLE_AUTH_ERROR_CODES.has(code);
}

async function fetchFreshCsrf(): Promise<string> {
  const response = await fetch(`${resolveApiUrl()}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
  });
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) {
    throw Object.assign(new Error('CSRF bootstrap failed'), {
      status: response.status,
      body,
    });
  }
  const parsed = csrfBootstrapResponseSchema.parse(body);
  if (!parsed.authenticated || !parsed.csrfToken) {
    throw Object.assign(new Error('No active refresh session'), {
      status: 401,
      code: AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID,
    });
  }
  useAuthStore.getState().setCsrfToken(parsed.csrfToken);
  return parsed.csrfToken;
}

async function performRefresh(generation: number): Promise<RefreshResult> {
  useAuthStore.getState().setStatus('refreshing');

  let csrf: string;
  try {
    csrf = await fetchFreshCsrf();
  } catch (error) {
    notifyTerminalAuthFailure();
    throw error;
  }

  let response: Response;
  try {
    response = await fetch(`${resolveApiUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        [CSRF_HEADER]: csrf,
      },
    });
  } catch (error) {
    // The server may already have consumed the refresh token.
    notifyTerminalAuthFailure({ blockAutoRefresh: true });
    throw error;
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    notifyTerminalAuthFailure({ blockAutoRefresh: true });
    throw Object.assign(new Error('Refresh response was unreadable'), { status: response.status });
  }

  if (!response.ok) {
    notifyTerminalAuthFailure();
    publishAuthEvent({ type: 'session-invalidated' });
    const code = readErrorCode(body) ?? AUTH_ERROR_CODES.UNAUTHORIZED;
    throw Object.assign(new Error('Refresh failed'), { status: response.status, code, body });
  }

  const parsed = refreshResponseSchema.parse(body);
  const applied = useAuthStore.getState().setAuthenticated({
    user: parsed.user,
    accessToken: parsed.accessToken,
    csrfToken: parsed.csrfToken,
    generation,
  });
  if (!applied) {
    throw Object.assign(new Error('Refresh discarded after logout'), {
      status: 401,
      code: AUTH_ERROR_CODES.SESSION_REVOKED,
    });
  }
  publishAuthEvent({ type: 'authenticated' });
  return parsed;
}

export async function refreshAccessToken(): Promise<RefreshResult> {
  const state = useAuthStore.getState();
  if (state.blockAutoRefresh) {
    throw new Error('Automatic refresh blocked after uncertain logout');
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const generation = getAuthGeneration();

  inFlightRefresh = withRefreshLock(() => performRefresh(generation));

  try {
    return await inFlightRefresh;
  } finally {
    inFlightRefresh = null;
  }
}

/** Test helper — clears the in-flight refresh promise. */
export function resetRefreshCoordinator(): void {
  inFlightRefresh = null;
}

export function getInFlightRefresh(): Promise<RefreshResult> | null {
  return inFlightRefresh;
}
