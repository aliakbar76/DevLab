import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('refresh coordinator single-flight', () => {
  beforeEach(() => {
    resetRefreshCoordinator();
    useAuthStore.getState().clearAuthentication();
    useAuthStore.getState().setAuthenticated({
      user,
      accessToken: 'old-access',
      csrfToken: 'old-csrf',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetRefreshCoordinator();
  });

  it('shares one refresh across concurrent callers', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf')) {
        return new Response(JSON.stringify({ csrfToken: 'fresh-csrf', authenticated: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          accessToken: 'new-access',
          tokenType: 'Bearer',
          expiresIn: 900,
          csrfToken: 'rotated-csrf',
          user,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const [first, second, third] = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
      refreshAccessToken(),
    ]);

    expect(first.accessToken).toBe('new-access');
    expect(second.accessToken).toBe('new-access');
    expect(third.accessToken).toBe('new-access');
    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
  });
});
