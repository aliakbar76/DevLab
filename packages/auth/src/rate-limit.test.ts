import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './api-client';
import { ApiError, DEFAULT_RETRY_AFTER_SECONDS, parseRetryAfter, toApiError } from './api-error';
import { bootstrapSession, logout, resetBootstrapCoordinator } from './auth-actions';
import { shouldRetryQuery } from './query-policy';
import { useRateLimitStore } from './rate-limit-store';
import { refreshAccessToken, resetRefreshCoordinator } from './refresh-coordinator';
import { useAuthStore } from './store';

const user = {
  id: 'clseeduser000000000000001',
  name: 'Ava Chen',
  username: 'ava.chen',
  email: 'ava.chen@devlab.local',
  mobile: '+447911100001',
  isAdmin: true,
};

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function limited(seconds = 12) {
  return json(
    429,
    { statusCode: 429, code: 'RATE_LIMIT_EXCEEDED', message: 'Too many', retryAfter: seconds },
    { 'Retry-After': String(seconds) },
  );
}

function routeFetch(routes: Record<string, () => Response>) {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname;
    const handler = routes[path];
    if (!handler) throw new Error(`Unexpected request ${path}`);
    return handler();
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

describe('client rate limit handling', () => {
  beforeEach(() => {
    resetRefreshCoordinator();
    resetBootstrapCoordinator();
    useRateLimitStore.getState().clear();
    useAuthStore.getState().setAuthenticated({ user, accessToken: 'access', csrfToken: 'csrf' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetRefreshCoordinator();
  });

  it('parses Retry-After values', () => {
    expect(parseRetryAfter('42')).toBe(42);
    expect(parseRetryAfter(new Date(10_000).toUTCString(), undefined, 0)).toBe(10);
    expect(parseRetryAfter(null, { retryAfter: 7 })).toBe(7);
    expect(parseRetryAfter('soon')).toBe(DEFAULT_RETRY_AFTER_SECONDS);
    expect(parseRetryAfter('0')).toBe(1);
  });

  it('reads Retry-After from a rate-limit unavailable response', () => {
    const error = toApiError(
      new Response(null, { status: 503, headers: { 'Retry-After': '26' } }),
      { statusCode: 503, code: 'RATE_LIMIT_UNAVAILABLE', message: 'down', retryAfter: 26 },
    );
    expect(error.retryAfterSeconds).toBe(26);
  });

  it('surfaces 429 without refreshing or clearing auth', async () => {
    const fetchMock = routeFetch({ '/projects': () => limited() });
    await expect(apiRequest('/projects')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 12,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useRateLimitStore.getState().notice?.kind).toBe('limited');
  });

  it('keeps auth and suppresses repeat refreshes during a refresh cooldown', async () => {
    const fetchMock = routeFetch({
      '/auth/csrf': () => json(200, { csrfToken: 'c', authenticated: true }),
      '/auth/refresh': () => limited(),
    });
    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 429 });
    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState()).toMatchObject({
      status: 'authenticated',
      accessToken: 'access',
    });
  });

  it('propagates a rate limited refresh triggered by an expired token', async () => {
    routeFetch({
      '/projects': () => json(401, { statusCode: 401, code: 'ACCESS_TOKEN_EXPIRED', message: 'x' }),
      '/auth/csrf': () => limited(),
    });
    await expect(apiRequest('/projects')).rejects.toMatchObject({ status: 429 });
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('defers bootstrap when rate limited', async () => {
    useAuthStore.getState().clearAuthentication();
    useAuthStore.getState().setStatus('initializing');
    routeFetch({ '/auth/csrf': () => limited(5) });
    await expect(bootstrapSession()).resolves.toBe(false);
    expect(useAuthStore.getState().status).toBe('deferred');
    expect(useAuthStore.getState().deferral?.kind).toBe('limited');
  });

  it('keeps the session when logout is rate limited', async () => {
    routeFetch({ '/auth/logout': () => limited() });
    await expect(logout()).resolves.toEqual({ serverRevoked: false, deferred: true });
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('still clears auth after a failed logout', async () => {
    routeFetch({ '/auth/logout': () => json(500, { message: 'boom' }) });
    await expect(logout()).resolves.toEqual({ serverRevoked: false });
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      blockAutoRefresh: true,
    });
  });

  it('does not retry rate limited queries', () => {
    expect(shouldRetryQuery(0, new ApiError('x', 429))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError('x', 500))).toBe(true);
    expect(shouldRetryQuery(2, new ApiError('x', 500))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError('x', 404))).toBe(false);
  });
});
