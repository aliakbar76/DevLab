import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import { CSRF_HEADER, WEB_REFRESH_COOKIE_NAME } from '@devlab/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { RefreshRotationService } from '../src/auth/refresh-rotation.service';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { RateLimitService } from '../src/auth/rate-limit.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';

const USER_ID = 'clauthrotate0000000000001';
const PASSWORD = 'AuthTestPass1!';

function loginHeaders() {
  return {
    origin: TEST_ORIGIN,
    'content-type': 'application/json',
  };
}

function parseCookie(setCookie: string | string[] | undefined, name: string): string | null {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of values) {
    if (entry.startsWith(`${name}=`)) {
      return entry.slice(name.length + 1).split(';')[0] ?? null;
    }
    const match = entry.match(new RegExp(`(?:^|,\\s*)${name}=([^;]+)`));
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

describe('Refresh token rotation', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let rateLimit: RateLimitService;
  let rotation: RefreshRotationService;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });
    applyAuthTestEnv({ API_PORT: '4012', AUTH_REFRESH_MAX_ATTEMPTS: '200' });

    prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await prisma.$connect();
    await prisma.refreshToken.deleteMany();
    await prisma.authSession.deleteMany();
    await prisma.user.deleteMany({ where: { id: USER_ID } });

    app = await createAuthTestApp();
    rateLimit = app.get(RateLimitService);
    rotation = app.get(RefreshRotationService);

    const passwords = app.get(PasswordHashService);
    await prisma.user.create({
      data: {
        id: USER_ID,
        name: 'Rotate Tester',
        username: 'rotate.tester',
        usernameNormalized: 'rotate.tester',
        email: 'rotate.tester@devlab.local',
        emailNormalized: 'rotate.tester@devlab.local',
        mobile: '+447911199011',
        mobileNormalized: '+447911199011',
        passwordHash: await passwords.hash(PASSWORD),
        isAdmin: false,
      },
    });
  });

  beforeEach(async () => {
    rateLimit.reset();
    rotation.failAfterConsumeForTests = false;
    await prisma.refreshToken.deleteMany();
    await prisma.authSession.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  async function login() {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'rotate.tester', password: PASSWORD },
    });
    expect(response.statusCode).toBe(200);
    return {
      accessToken: response.json().accessToken as string,
      csrfToken: response.json().csrfToken as string,
      refresh: parseCookie(response.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!,
    };
  }

  async function refresh(cookie: string, csrf: string) {
    return app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${cookie}`,
        [CSRF_HEADER]: csrf,
      },
    });
  }

  it('rotates sequentially and preserves absolute session expiry', async () => {
    const first = await login();
    const sessionBefore = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });

    const second = await refresh(first.refresh, first.csrfToken);
    expect(second.statusCode).toBe(200);
    const secondCookie = parseCookie(second.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!;
    const third = await refresh(secondCookie, second.json().csrfToken as string);
    expect(third.statusCode).toBe(200);

    const sessionAfter = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    expect(sessionAfter.expiresAt.toISOString()).toBe(sessionBefore.expiresAt.toISOString());
    expect(sessionAfter.currentGeneration).toBe(3);

    const tokens = await prisma.refreshToken.findMany({
      where: { sessionId: sessionAfter.id },
      orderBy: { generation: 'asc' },
    });
    expect(tokens.map((token) => token.generation)).toEqual([1, 2, 3]);
    expect(tokens[0]?.consumedAt).toBeTruthy();
    expect(tokens[1]?.consumedAt).toBeTruthy();
    expect(tokens[2]?.consumedAt).toBeNull();
    expect(tokens[1]?.parentTokenId).toBe(tokens[0]?.id);
    expect(tokens[2]?.parentTokenId).toBe(tokens[1]?.id);
  });

  it('detects reuse of any historical token and revokes the family', async () => {
    const first = await login();
    const second = await refresh(first.refresh, first.csrfToken);
    const secondCookie = parseCookie(second.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!;
    const third = await refresh(secondCookie, second.json().csrfToken as string);
    expect(third.statusCode).toBe(200);
    const latestAccess = third.json().accessToken as string;

    const reuse = await refresh(first.refresh, first.csrfToken);
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().code).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    const session = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    expect(session.revokedAt).toBeTruthy();
    expect(session.revocationReason).toBe('TOKEN_REUSE');

    const me = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${latestAccess}` },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json().code).toBe('SESSION_REVOKED');
  });

  it('does not revoke a valid session when an unknown token is presented', async () => {
    const session = await login();
    const unknown = await refresh('A'.repeat(43), session.csrfToken);
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json().code).toBe('REFRESH_TOKEN_INVALID');

    const stored = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    expect(stored.revokedAt).toBeNull();
  });

  it('does not mutate authentication state when CSRF is invalid', async () => {
    const session = await login();
    const rejected = await refresh(
      session.refresh,
      '1.AAAAAAAAAAAAAAAAAAAAAA.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    );
    expect(rejected.statusCode).toBe(401);
    expect(rejected.json().code).toBe('CSRF_VALIDATION_FAILED');

    const tokens = await prisma.refreshToken.findMany();
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.consumedAt).toBeNull();
  });

  it('does not rotate CSRF bootstrap and keeps GET /auth/csrf read-only', async () => {
    const session = await login();
    const before = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    const bootstrap = await app.inject({
      method: 'GET',
      url: '/auth/csrf',
      headers: {
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${session.refresh}`,
      },
    });
    expect(bootstrap.statusCode).toBe(200);
    expect(bootstrap.headers['cache-control']).toBe('no-store');
    expect(bootstrap.json().authenticated).toBe(true);
    const after = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    expect(after.currentGeneration).toBe(before.currentGeneration);
    expect(after.lastUsedAt.toISOString()).toBe(before.lastUsedAt.toISOString());
  });

  it('rolls back rotation when a simulated failure occurs after consume', async () => {
    const session = await login();
    rotation.failAfterConsumeForTests = true;
    const failed = await refresh(session.refresh, session.csrfToken);
    expect(failed.statusCode).toBeGreaterThanOrEqual(500);

    const tokens = await prisma.refreshToken.findMany();
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.consumedAt).toBeNull();

    rotation.failAfterConsumeForTests = false;
    const recovered = await refresh(session.refresh, session.csrfToken);
    expect(recovered.statusCode).toBe(200);
  });

  it('rejects refresh after logout and after session expiry', async () => {
    const session = await login();
    const logout = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${session.refresh}`,
        [CSRF_HEADER]: session.csrfToken,
      },
    });
    expect(logout.statusCode).toBe(204);

    const afterLogout = await refresh(session.refresh, session.csrfToken);
    expect(afterLogout.statusCode).toBe(401);

    const again = await login();
    await prisma.authSession.updateMany({
      where: { userId: USER_ID, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await prisma.refreshToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await refresh(again.refresh, again.csrfToken);
    expect(expired.statusCode).toBe(401);
  });
});
