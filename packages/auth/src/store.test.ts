import { beforeEach, describe, expect, it } from 'vitest';
import { isRefreshableFailure, resetRefreshCoordinator } from './refresh-coordinator';
import { useAuthStore } from './store';
import { resolveSafeNextPath } from './safe-redirect';

describe('useAuthStore', () => {
  beforeEach(() => {
    resetRefreshCoordinator();
    useAuthStore.getState().clearAuthentication();
  });

  it('starts cleared as unauthenticated after clear', () => {
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().csrfToken).toBeNull();
  });

  it('stores authenticated session in memory only', () => {
    useAuthStore.getState().setAuthenticated({
      accessToken: 'token',
      csrfToken: 'csrf',
      user: {
        id: 'clseeduser000000000000001',
        name: 'Ava Chen',
        username: 'ava.chen',
        email: 'ava.chen@devlab.local',
        mobile: '+447911100001',
        isAdmin: true,
      },
    });
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().accessToken).toBe('token');
    expect(useAuthStore.getState().csrfToken).toBe('csrf');
    useAuthStore.getState().clearAuthentication();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });

  it('can block automatic refresh after uncertain logout', () => {
    useAuthStore.getState().clearAuthentication({ blockAutoRefresh: true });
    expect(useAuthStore.getState().blockAutoRefresh).toBe(true);
  });
});

describe('resolveSafeNextPath', () => {
  it('rejects open redirects', () => {
    expect(resolveSafeNextPath('https://evil.example')).toBe('/');
    expect(resolveSafeNextPath('//evil.example')).toBe('/');
    expect(resolveSafeNextPath('/projects')).toBe('/projects');
  });
});

describe('isRefreshableFailure', () => {
  it('only refreshes for eligible 401 codes', () => {
    expect(isRefreshableFailure(401, { code: 'ACCESS_TOKEN_EXPIRED' })).toBe(true);
    expect(isRefreshableFailure(401, { code: 'UNAUTHORIZED' })).toBe(true);
    expect(isRefreshableFailure(403, { code: 'FORBIDDEN' })).toBe(false);
    expect(isRefreshableFailure(404, { message: 'Project not found' })).toBe(false);
    expect(isRefreshableFailure(401, { code: 'SESSION_REVOKED' })).toBe(false);
  });
});
