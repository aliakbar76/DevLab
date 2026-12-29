import { test, expect } from '../../fixtures';
import { loginSession } from '../../fixtures/api.fixture';
import { SEED_USERS } from '../../config/constants';
import { E2E_USER_PASSWORD } from '../../factories/user.factory';
import { parseRefreshCookie } from '../../helpers/refresh-cookie';
import { WEB_REFRESH_COOKIE_NAME } from '@devlab/contracts';

const CSRF_HEADER = 'X-CSRF-Token';

function cookieHeader(value: string) {
  return `${WEB_REFRESH_COOKIE_NAME}=${value}`;
}

test.describe('Session and refresh API @api', () => {
  test('login creates digest-only session and refresh returns a new access token', async ({
    env,
    request,
  }) => {
    const session = await loginSession({
      baseURL: env.API_URL,
      identifier: 'marcus.reed',
      password: E2E_USER_PASSWORD,
      origin: env.WEB_URL,
    });
    expect(session.accessToken).toBeTruthy();
    expect(session.csrfToken).toBeTruthy();
    expect(session.refreshCookie).toBeTruthy();

    const refresh = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(session.refreshCookie!),
        [CSRF_HEADER]: session.csrfToken,
      },
    });
    expect(refresh.status()).toBe(200);
    const body = await refresh.json();
    expect(body.accessToken).toBeTruthy();
    expect(body.accessToken).not.toEqual(session.accessToken);
    expect(body.refreshToken).toBeUndefined();
    const rotated = parseRefreshCookie(
      refresh.headersArray().filter((header) => header.name.toLowerCase() === 'set-cookie').map((header) => header.value),
      WEB_REFRESH_COOKIE_NAME,
    );
    expect(rotated).toBeTruthy();
    expect(rotated).not.toEqual(session.refreshCookie);
  });

  test('rejects refresh without CSRF and with untrusted origin', async ({ env, request }) => {
    const session = await loginSession({
      baseURL: env.API_URL,
      identifier: 'sofia.alvarez',
      origin: env.WEB_URL,
    });

    const missingCsrf = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(session.refreshCookie!),
      },
    });
    expect(missingCsrf.status()).toBe(401);

    const badOrigin = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: 'http://evil.example',
        Cookie: cookieHeader(session.refreshCookie!),
        [CSRF_HEADER]: session.csrfToken,
      },
    });
    expect(badOrigin.status()).toBe(401);
  });

  test('scenario A/C/E: revoke rejects access token; digest cannot refresh; cross-user deny', async ({
    env,
    request,
  }) => {
    const victim = await loginSession({
      baseURL: env.API_URL,
      identifier: 'noah.patel',
      origin: env.WEB_URL,
    });
    const attacker = await loginSession({
      baseURL: env.API_URL,
      identifier: 'elena.brooks',
      origin: env.WEB_URL,
    });

    const victimSessions = await request.get(`${env.API_URL}/auth/sessions`, {
      headers: { Authorization: `Bearer ${victim.accessToken}` },
    });
    expect(victimSessions.status()).toBe(200);
    const victimSessionId = (await victimSessions.json()).sessions[0].id as string;

    const crossRevoke = await request.delete(`${env.API_URL}/auth/sessions/${victimSessionId}`, {
      headers: {
        Authorization: `Bearer ${attacker.accessToken}`,
        Origin: env.WEB_URL,
        Cookie: cookieHeader(attacker.refreshCookie!),
        [CSRF_HEADER]: attacker.csrfToken,
      },
    });
    expect([204, 404]).toContain(crossRevoke.status());

    const stillActive = await request.get(`${env.API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${victim.accessToken}` },
    });
    expect(stillActive.status()).toBe(200);

    const revoke = await request.delete(`${env.API_URL}/auth/sessions/${victimSessionId}`, {
      headers: {
        Authorization: `Bearer ${victim.accessToken}`,
        Origin: env.WEB_URL,
        Cookie: cookieHeader(victim.refreshCookie!),
        [CSRF_HEADER]: victim.csrfToken,
      },
    });
    expect(revoke.status()).toBe(204);

    const afterRevoke = await request.get(`${env.API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${victim.accessToken}` },
    });
    expect(afterRevoke.status()).toBe(401);

    const digestAttempt = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader('a'.repeat(64)),
        [CSRF_HEADER]: victim.csrfToken,
      },
    });
    expect(digestAttempt.status()).toBe(401);
  });

  test('scenario B: copied refresh cookie works only with valid CSRF; reuse is detected', async ({
    env,
    request,
  }) => {
    const session = await loginSession({
      baseURL: env.API_URL,
      identifier: 'ava.chen',
      origin: env.WEB_URL,
    });

    const stolenWithoutCsrf = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(session.refreshCookie!),
      },
    });
    expect(stolenWithoutCsrf.status()).toBe(401);

    const stolenWithCsrf = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(session.refreshCookie!),
        [CSRF_HEADER]: session.csrfToken,
      },
    });
    expect(stolenWithCsrf.status()).toBe(200);
    const nextCsrf = (await stolenWithCsrf.json()).csrfToken as string;
    const nextCookie = parseRefreshCookie(
      stolenWithCsrf
        .headersArray()
        .filter((header) => header.name.toLowerCase() === 'set-cookie')
        .map((header) => header.value),
      WEB_REFRESH_COOKIE_NAME,
    );
    expect(nextCookie).toBeTruthy();

    const reuse = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(session.refreshCookie!),
        [CSRF_HEADER]: session.csrfToken,
      },
    });
    expect(reuse.status()).toBe(401);
    expect((await reuse.json()).code).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    await request.post(`${env.API_URL}/auth/logout`, {
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Origin: env.WEB_URL,
        Cookie: cookieHeader(nextCookie!),
        [CSRF_HEADER]: nextCsrf,
      },
    });

    const afterLogout = await request.post(`${env.API_URL}/auth/refresh`, {
      headers: {
        Origin: env.WEB_URL,
        Cookie: cookieHeader(nextCookie!),
        [CSRF_HEADER]: nextCsrf,
      },
    });
    expect(afterLogout.status()).toBe(401);

    void SEED_USERS;
  });
});
