import { CSRF_HEADER } from '@devlab/contracts';
import {
  ApiError,
  isRateLimitError,
  isTransientApiError,
  retryAfterOf,
  toApiError,
} from './api-error';
import { useRateLimitStore } from './rate-limit-store';
import {
  getInFlightRefresh,
  isAuthEndpoint,
  isLogoutPending,
  isRefreshableFailure,
  refreshAccessToken,
} from './refresh-coordinator';
import {
  getAccessToken,
  getCsrfToken,
  notifyTerminalAuthFailure,
  useAuthStore,
} from './store';

export { ApiError };

type RequestOptions = {
  method?: string;
  body?: unknown;
  accessToken?: string | null;
  /** Skip attaching the bearer token (login/register). */
  anonymous?: boolean;
  /** Internal: already retried after refresh. */
  _retried?: boolean;
  /** Skip automatic refresh for this call. */
  skipRefresh?: boolean;
  /** The caller renders its own rate limit notice. */
  handlesRateLimit?: boolean;
  /** Defaults to JSON. Use blob for authenticated file downloads. */
  parseAs?: 'json' | 'blob';
  /** Abort the in-flight request, including after a token refresh retry. */
  signal?: AbortSignal;
};

function resolveApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3500';
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const hasBody = options.body !== undefined;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (hasBody && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const csrf = getCsrfToken();
  if (csrf) {
    headers[CSRF_HEADER] = csrf;
  }

  if (!options.anonymous) {
    const token = options.accessToken === undefined ? getAccessToken() : options.accessToken;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${resolveApiUrl()}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: hasBody ? (isFormData ? (options.body as FormData) : JSON.stringify(options.body)) : undefined,
    credentials: 'include',
    signal: options.signal,
  });

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }

    const error = toApiError(response, body);
    if (isRateLimitError(error) && !options.handlesRateLimit) {
      useRateLimitStore.getState().show(retryAfterOf(error));
    }

    const canRefresh =
      !options.anonymous &&
      !options.skipRefresh &&
      !options._retried &&
      !isAuthEndpoint(path) &&
      !useAuthStore.getState().blockAutoRefresh &&
      !isLogoutPending() &&
      isRefreshableFailure(response.status, body);

    if (canRefresh) {
      const tokenUsed = options.accessToken === undefined ? getAccessToken() : options.accessToken;
      try {
        const existing = getInFlightRefresh();
        const refreshed = existing ? await existing : await refreshAccessToken();
        void tokenUsed;
        return apiRequest<T>(path, {
          ...options,
          accessToken: refreshed.accessToken,
          _retried: true,
        });
      } catch (refreshError) {
        if (isTransientApiError(refreshError)) {
          useRateLimitStore
            .getState()
            .show(
              retryAfterOf(refreshError),
              isRateLimitError(refreshError) ? 'limited' : 'unavailable',
            );
          throw refreshError;
        }
        notifyTerminalAuthFailure();
        throw error;
      }
    }

    if (
      response.status === 401 &&
      !options.anonymous &&
      !isAuthEndpoint(path) &&
      !isLogoutPending()
    ) {
      notifyTerminalAuthFailure();
    }

    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (options.parseAs === 'blob') {
    return (await response.blob()) as T;
  }

  return (await response.json()) as T;
}
