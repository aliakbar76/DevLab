import { CSRF_HEADER } from '@devlab/contracts';
import {
  getInFlightRefresh,
  isAuthEndpoint,
  isRefreshableFailure,
  refreshAccessToken,
} from './refresh-coordinator';
import {
  getAccessToken,
  getCsrfToken,
  notifyTerminalAuthFailure,
  useAuthStore,
} from './store';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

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
};

function resolveApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4400';
}

function readErrorMessage(body: unknown, status: number): string {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      return message.map(String).join(', ');
    }
  }
  return `Request failed (${status})`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const hasBody = options.body !== undefined;
  if (hasBody) {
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
    body: hasBody ? JSON.stringify(options.body) : undefined,
    credentials: 'include',
  });

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }

    const canRefresh =
      !options.anonymous &&
      !options.skipRefresh &&
      !options._retried &&
      !isAuthEndpoint(path) &&
      !useAuthStore.getState().blockAutoRefresh &&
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
      } catch {
        notifyTerminalAuthFailure();
        throw new ApiError(readErrorMessage(body, response.status), response.status, body);
      }
    }

    if (response.status === 401 && !options.anonymous && !isAuthEndpoint(path)) {
      notifyTerminalAuthFailure();
    }

    throw new ApiError(readErrorMessage(body, response.status), response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
