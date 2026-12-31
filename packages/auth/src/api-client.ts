import { CSRF_HEADER } from '@devlab/contracts';
import {
  ApiError,
  DEFAULT_API_TIMEOUT_MS,
  NetworkError,
  RequestAbortedError,
  TimeoutError,
  UnexpectedResponseError,
  isAbortError,
  isRateLimitError,
  isTemporaryAuthFailure,
  isTransientApiError,
  retryAfterOf,
  toApiError,
} from './api-error';
import { composeAbortSignals, readResponseBody } from './http-body';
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

export type RequestOptions = {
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
  /** Override the default request timeout. */
  timeoutMs?: number;
};

function resolveApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3500';
}

function classifyFetchFailure(
  error: unknown,
  timedOut: boolean,
  timeoutMs: number,
  callerAborted: boolean,
): Error {
  if (timedOut) return new TimeoutError(timeoutMs);
  if (callerAborted || isAbortError(error)) return new RequestAbortedError();
  return new NetworkError('Network request failed', error);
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

  const timeoutMs = options.timeoutMs ?? DEFAULT_API_TIMEOUT_MS;
  const abort = composeAbortSignals(options.signal, timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${resolveApiUrl()}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: hasBody ? (isFormData ? (options.body as FormData) : JSON.stringify(options.body)) : undefined,
      credentials: 'include',
      signal: abort.signal,
    });
  } catch (error) {
    throw classifyFetchFailure(error, abort.didTimeout(), timeoutMs, Boolean(options.signal?.aborted));
  } finally {
    abort.cleanup();
  }

  if (!response.ok) {
    const body = await readResponseBody(response);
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
        if (isTransientApiError(refreshError) || isTemporaryAuthFailure(refreshError)) {
          if (isTransientApiError(refreshError)) {
            useRateLimitStore
              .getState()
              .show(
                retryAfterOf(refreshError),
                isRateLimitError(refreshError) ? 'limited' : 'unavailable',
              );
          }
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

  const body = await readResponseBody(response);
  if (body === undefined) {
    throw new UnexpectedResponseError(
      'Empty success response',
      response.status,
      response.headers.get('X-Request-Id') ?? undefined,
    );
  }
  if (typeof body === 'string') {
    throw new UnexpectedResponseError(
      'Unexpected success response',
      response.status,
      response.headers.get('X-Request-Id') ?? undefined,
    );
  }
  return body as T;
}
