import { beforeEach, describe, expect, it } from 'vitest';
import { RefreshTokenService } from '../src/auth/refresh-token.service';
import { applyAuthTestEnv } from '../src/auth/test-env';
import { getRefreshCookieOptions, getClearRefreshCookieOptions } from '../src/auth/refresh-cookie';
import { CsrfService } from '../src/auth/csrf.service';

describe('RefreshTokenService', () => {
  const service = new RefreshTokenService();

  beforeEach(() => {
    applyAuthTestEnv();
  });

  it('generates opaque base64url tokens with 256 bits of entropy', () => {
    const token = service.generate();
    expect(service.validateFormat(token)).toBe(true);
    expect(token).toHaveLength(43);
    expect(service.generate()).not.toEqual(token);
  });

  it('digests with HMAC-SHA-256 and never equals the raw token', () => {
    const token = service.generate();
    const digest = service.digest(token);
    expect(digest).toHaveLength(64);
    expect(digest).not.toEqual(token);
    expect(service.digestsEqual(digest, service.digest(token))).toBe(true);
    expect(service.digestsEqual(digest, service.digest(service.generate()))).toBe(false);
  });

  it('rejects malformed refresh tokens when digesting', () => {
    expect(() => service.digest('not-a-token')).toThrow();
    expect(() => service.digest(service.digest(service.generate()))).toThrow();
  });
});

describe('CsrfService', () => {
  const csrf = new CsrfService();

  beforeEach(() => {
    applyAuthTestEnv();
  });

  it('verifies session-bound CSRF tokens', () => {
    const token = csrf.generate();
    const hash = csrf.digest(token);
    expect(() => csrf.verify(token, hash)).not.toThrow();
    expect(() => csrf.verify('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', hash)).toThrow();
    expect(() => csrf.verify(undefined, hash)).toThrow();
  });

  it('requires trusted origins', () => {
    expect(() => csrf.assertTrustedOrigin({ origin: 'http://localhost:3000' })).not.toThrow();
    expect(() => csrf.assertTrustedOrigin({ origin: 'http://evil.example' })).toThrow();
    expect(() =>
      csrf.assertTrustedOrigin({ referer: 'http://localhost:3001/settings' }),
    ).not.toThrow();
  });
});

describe('refresh cookie options', () => {
  beforeEach(() => {
    applyAuthTestEnv({ AUTH_COOKIE_SECURE: 'true' });
  });

  it('uses HttpOnly Path=/auth SameSite=None Secure', () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const options = getRefreshCookieOptions(expiresAt);
    expect(options.httpOnly).toBe(true);
    expect(options.path).toBe('/auth');
    expect(options.sameSite).toBe('none');
    expect(options.secure).toBe(true);
    expect(options.maxAge).toBeGreaterThan(0);

    const cleared = getClearRefreshCookieOptions();
    expect(cleared.maxAge).toBe(0);
    expect(cleared.path).toBe('/auth');
  });
});
