import {
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  REFRESHABLE_AUTH_ERROR_CODES,
  csrfBootstrapResponseSchema,
  refreshResponseSchema,
  type AuthErrorCode,
  type RefreshResponse,
} from '@devlab/contracts';
import {
  ApiError,
  DEFAULT_API_TIMEOUT_MS,
  NetworkError,
  RequestAbortedError,
  TimeoutError,
  isAbortError,
  isTemporaryAuthFailure,
  isTransientApiError,
  retryAfterOf,
  toApiError,
} from './api-error';
import { composeAbortSignals, readResponseBody } from './http-body';
import { publishAuthEvent, subscribeAuthEvents, withRefreshLock } from './auth-channel';
import { getAuthGeneration, notifyTerminalAuthFailure, useAuthStore } from './store';

type RefreshResult = RefreshResponse;

let inFlightRefresh: Promise<RefreshResult> | null = null;
let refreshCooldown: { until: number; error: ApiError } | null = null;
let unsubscribeCooldown: (() => void) | null = null;
let logoutPending = false;

export function setLogoutPending(pending: boolean): void {
  logoutPending = pending;
}

export function isLogoutPending(): boolean {
  return logoutPending;
}

function ensureCooldownSync(): void {
  unsubscribeCooldown ??= subscribeAuthEvents((message) => {
    if (message.type !== 'refresh-cooldown' || !Number.isFinite(message.until)) return;
    const seconds = Math.max(1, Math.ceil((message.until - Date.now()) / 1000));
    const code =
      message.status === 429
        ? AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED
        : AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE;
    const error = new ApiError(
      'Refresh temporarily unavailable',
      message.status,
      { statusCode: message.status, code, retryAfter: seconds },
      seconds,
    );
    if (isTransientApiError(error)) {
      refreshCooldown = { until: message.until, error };
    }
  });
}

export function activeCooldownError(): ApiError | null {
  ensureCooldownSync();
  if (!refreshCooldown) return null;
  const remainingMs = refreshCooldown.until - Date.now();
  if (remainingMs <= 0) {
    refreshCooldown = null;
    return null;
  }
  const { error } = refreshCooldown;
  return new ApiError(error.message, error.status, error.body, Math.ceil(remainingMs / 1000));
}

export function startRefreshCooldown(error: ApiError): void {
  ensureCooldownSync();
  const until = Date.now() + retryAfterOf(error) * 1000;
  refreshCooldown = { until, error };
  publishAuthEvent({ type: 'refresh-cooldown', until, status: error.status });
}

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const abort = composeAbortSignals(undefined, DEFAULT_API_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: abort.signal });
  } catch (error) {
    if (abort.didTimeout()) throw new TimeoutError(DEFAULT_API_TIMEOUT_MS);
    if (isAbortError(error)) throw new RequestAbortedError();
    throw new NetworkError('Network request failed', error);
  } finally {
    abort.cleanup();
  }
}

/** Remaining refresh cooldown in seconds, or 0 when refresh may proceed. */
export function getRefreshCooldownSeconds(): number {
  const error = activeCooldownError();
  return error ? retryAfterOf(error) : 0;
}

function resolveApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3500';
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
  const response = await fetchWithTimeout(`${resolveApiUrl()}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
  });
  const body = await readResponseBody(response);
  if (!response.ok) {
    const apiError = toApiError(response, body);
    if (isTransientApiError(apiError) || apiError.status >= 500) {
      throw apiError;
    }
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
  const cooldown = activeCooldownError();
  if (cooldown) {
    throw cooldown;
  }

  const previousStatus = useAuthStore.getState().status;
  const deferRefresh = (error: unknown): never => {
    if (error instanceof ApiError && (isTransientApiError(error) || error.status >= 500)) {
      startRefreshCooldown(error);
    }
    if (getAuthGeneration() === generation) {
      useAuthStore.getState().setStatus(previousStatus);
    }
    throw error;
  };

  useAuthStore.getState().setStatus('refreshing');

  let csrf: string;
  try {
    csrf = await fetchFreshCsrf();
  } catch (error) {
    if (isTemporaryAuthFailure(error)) {
      deferRefresh(error);
    }
    notifyTerminalAuthFailure();
    throw error;
  }

  let response: Response;
  try {
    response = await fetchWithTimeout(`${resolveApiUrl()}/auth/refresh`, {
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
    body = await readResponseBody(response);
  } catch {
    notifyTerminalAuthFailure({ blockAutoRefresh: true });
    throw Object.assign(new Error('Refresh response was unreadable'), { status: response.status });
  }

  if (!response.ok) {
    const apiError = toApiError(response, body);
    if (isTransientApiError(apiError) || apiError.status >= 500) {
      deferRefresh(apiError);
    }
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
  if (logoutPending) {
    throw new Error('Refresh skipped during logout');
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  ensureCooldownSync();
  const cooldown = activeCooldownError();
  if (cooldown) {
    throw cooldown;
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
  refreshCooldown = null;
  logoutPending = false;
}

export function getInFlightRefresh(): Promise<RefreshResult> | null {
  return inFlightRefresh;
}
