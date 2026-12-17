import {
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  REFRESHABLE_AUTH_ERROR_CODES,
  refreshResponseSchema,
  type AuthErrorCode,
  type RefreshResponse,
} from '@devlab/contracts';
import { useAuthStore } from './store';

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
    return true;
  }
  return REFRESHABLE_AUTH_ERROR_CODES.has(code);
}

export async function refreshAccessToken(): Promise<RefreshResult> {
  const state = useAuthStore.getState();
  if (state.blockAutoRefresh) {
    throw new Error('Automatic refresh blocked after uncertain logout');
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  useAuthStore.getState().setStatus('refreshing');

  inFlightRefresh = (async () => {
    const headers: Record<string, string> = {};
    const csrf = useAuthStore.getState().csrfToken;
    if (csrf) {
      headers[CSRF_HEADER] = csrf;
    }

    const response = await fetch(`${resolveApiUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }

    if (!response.ok) {
      useAuthStore.getState().clearAuthentication();
      const code = readErrorCode(body) ?? AUTH_ERROR_CODES.UNAUTHORIZED;
      throw Object.assign(new Error('Refresh failed'), { status: response.status, code, body });
    }

    const parsed = refreshResponseSchema.parse(body);
    useAuthStore.getState().setAuthenticated({
      user: parsed.user,
      accessToken: parsed.accessToken,
      csrfToken: parsed.csrfToken,
    });
    return parsed;
  })();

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
