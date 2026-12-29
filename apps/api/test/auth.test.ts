import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import {
  ADMIN_REFRESH_COOKIE_NAME,
  CSRF_HEADER,
  DEMO_USER_HEADER,
  WEB_REFRESH_COOKIE_NAME,
} from '@devlab/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AccessTokenService } from '../src/auth/access-token.service';
import { AuthSessionService } from '../src/auth/auth-session.service';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { RateLimitService } from '../src/auth/rate-limit.service';
import { applyAuthTestEnv, TEST_ADMIN_ORIGIN, TEST_ORIGIN } from '../src/auth/test-env';
import { loadEnvConfig, resetEnvConfigCache } from '../src/config/env';

const USER_ID = 'clauthuser000000000000001';
const PASSWORD = 'AuthTestPass1!';

function loginHeaders(extra: Record<string, string> = {}) {
  return {
    origin: TEST_ORIGIN,
    'content-type': 'application/json',
    ...extra,
  };
}

function parseCookie(setCookie: string | string[] | undefined, name: string): string | null {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of values) {
    const match = entry.match(new RegExp(`(?:^|,\\s*)${name}=([^;]+)`));
    if (match?.[1]) {
      return match[1];
    }
  }
  // Fastify may return multiple Set-Cookie as separate headers joined
  for (const entry of values) {
    if (entry.startsWith(`${name}=`)) {
      return entry.slice(name.length + 1).split(';')[0] ?? null;
    }
  }
  return null;
}

describe('Auth API', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let passwords: PasswordHashService;
  let rateLimit: RateLimitService;
  let tokens: AccessTokenService;
  let sessions: AuthSessionService;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });

    applyAuthTestEnv({ API_PORT: '4011' });

    prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await prisma.$connect();

    await prisma.authSession.deleteMany();
    await prisma.task.deleteMany();
    await prisma.projectMembership.deleteMany();
    await prisma.project.deleteMany();
    await prisma.user.deleteMany();

    app = await createAuthTestApp();

    passwords = app.get(PasswordHashService);
    rateLimit = app.get(RateLimitService);
    tokens = app.get(AccessTokenService);
    sessions = app.get(AuthSessionService);

    const passwordHash = await passwords.hash(PASSWORD);
    await prisma.user.create({
      data: {
        id: USER_ID,
        name: 'Auth Tester',
        username: 'auth.tester',
        usernameNormalized: 'auth.tester',
        email: 'auth.tester@devlab.local',
        emailNormalized: 'auth.tester@devlab.local',
        mobile: '+447911199001',
        mobileNormalized: '+447911199001',
        passwordHash,
        isAdmin: false,
      },
    });
  });

  beforeEach(async () => {
    rateLimit.reset();
    await prisma.authSession.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it('logs in with username and email, sets HttpOnly refresh cookie, stores digest only', async () => {
    const byUsername = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    expect(byUsername.statusCode).toBe(200);
    const usernameBody = byUsername.json();
    expect(usernameBody.accessToken).toBeTruthy();
    expect(usernameBody.csrfToken).toBeTruthy();
    expect(usernameBody.refreshToken).toBeUndefined();
    expect(usernameBody.user.passwordHash).toBeUndefined();

    const refresh = parseCookie(byUsername.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME);
    expect(refresh).toBeTruthy();
    const setCookie = String(byUsername.headers['set-cookie']);
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie.toLowerCase()).toContain('path=/auth');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');

    const stored = await prisma.authSession.findMany({ where: { userId: USER_ID } });
    expect(stored).toHaveLength(1);
    const tokens = await prisma.refreshToken.findMany({ where: { sessionId: stored[0]!.id } });
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.tokenHash).not.toEqual(refresh);
    expect(tokens[0]?.tokenHash).toHaveLength(64);

    const byEmail = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'Auth.Tester@DevLab.local', password: PASSWORD },
    });
    expect(byEmail.statusCode).toBe(200);
  });

  it('rejects login without trusted origin / JSON content type', async () => {
    const noOrigin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    expect(noOrigin.statusCode).toBe(401);
    expect(noOrigin.json().code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('rejects invalid credentials without revealing which field failed', async () => {
    const badPassword = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: 'wrong-password' },
    });
    const unknownUser = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'missing.user', password: PASSWORD },
    });
    expect(badPassword.statusCode).toBe(401);
    expect(unknownUser.statusCode).toBe(401);
    expect(badPassword.json().code).toBe('INVALID_CREDENTIALS');
    expect(unknownUser.json().code).toBe('INVALID_CREDENTIALS');
  });

  it('returns current user and rejects demo header spoofing', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    const token = login.json().accessToken as string;

    const me = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().id).toBe(USER_ID);

    const spoofed = await app.inject({
      method: 'GET',
      url: '/projects',
      headers: { [DEMO_USER_HEADER]: USER_ID },
    });
    expect(spoofed.statusCode).toBe(401);
  });

  it('refreshes access token with cookie + CSRF without requiring access token', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    const refresh = parseCookie(login.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!;
    const csrfToken = login.json().csrfToken as string;

    const refreshed = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${refresh}`,
        [CSRF_HEADER]: csrfToken,
      },
    });
    expect(refreshed.statusCode).toBe(200);
    expect(refreshed.json().accessToken).toBeTruthy();
    expect(refreshed.json().csrfToken).toBeTruthy();
    expect(refreshed.json().accessToken).not.toEqual(login.json().accessToken);
    const rotated = parseCookie(refreshed.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME);
    expect(rotated).toBeTruthy();
    expect(rotated).not.toEqual(refresh);

    const sessionCount = await prisma.authSession.count({ where: { userId: USER_ID } });
    expect(sessionCount).toBe(1);
  });

  it('rejects refresh with missing CSRF, bad CSRF, or untrusted origin', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    const refresh = parseCookie(login.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!;
    const csrfToken = login.json().csrfToken as string;

    const missingCsrf = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${refresh}`,
      },
    });
    expect(missingCsrf.statusCode).toBe(401);
    expect(missingCsrf.json().code).toBe('CSRF_VALIDATION_FAILED');

    const badCsrf = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${refresh}`,
        [CSRF_HEADER]: '1.AAAAAAAAAAAAAAAAAAAAAA.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      },
    });
    expect(badCsrf.statusCode).toBe(401);

    const badOrigin = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        origin: 'http://evil.example',
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${refresh}`,
        [CSRF_HEADER]: csrfToken,
      },
    });
    expect(badOrigin.statusCode).toBe(401);
  });

  it('lists and revokes sessions; revoked access tokens fail', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    const accessToken = login.json().accessToken as string;
    const csrfToken = login.json().csrfToken as string;
    const refresh = parseCookie(login.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!;

    const listed = await app.inject({
      method: 'GET',
      url: '/auth/sessions',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().sessions).toHaveLength(1);
    expect(listed.json().sessions[0].current).toBe(true);
    const sessionId = listed.json().sessions[0].id as string;

    const revoked = await app.inject({
      method: 'DELETE',
      url: `/auth/sessions/${sessionId}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        origin: TEST_ORIGIN,
        cookie: `${WEB_REFRESH_COOKIE_NAME}=${refresh}`,
        [CSRF_HEADER]: csrfToken,
      },
    });
    expect(revoked.statusCode).toBe(204);

    const me = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json().code).toBe('SESSION_REVOKED');
  });

  it('registers a new non-admin user without memberships', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/register',
      headers: loginHeaders(),
      payload: {
        name: 'New Person',
        username: 'new.person',
        email: 'new.person@devlab.local',
        mobile: '+447911199002',
        password: 'RegisterPass1!',
        confirmPassword: 'RegisterPass1!',
      },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.user.isAdmin).toBe(false);

    const adminAttempt = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'new.person', password: 'RegisterPass1!' },
    });
    const adminToken = adminAttempt.json().accessToken as string;
    const adminStats = await app.inject({
      method: 'GET',
      url: '/admin/stats',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminStats.statusCode).toBe(403);
  });

  it('rate limits login attempts', async () => {
    for (let i = 0; i < 3; i += 1) {
      await app.inject({
        method: 'POST',
        url: '/auth/login',
        headers: loginHeaders(),
        payload: { identifier: 'rate.limit.user', password: 'wrong-password' },
      });
    }
    const blocked = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'rate.limit.user', password: 'wrong-password' },
    });
    expect(blocked.statusCode).toBe(429);
  });

  it('rejects expired access tokens', async () => {
    const created = await sessions.createSession({ userId: USER_ID, clientApp: 'WEB' });
    process.env.JWT_ACCESS_TTL_SECONDS = '1';
    resetEnvConfigCache();
    loadEnvConfig(process.env);
    const { accessToken } = await tokens.sign({
      userId: USER_ID,
      sessionId: created.session.id,
    });
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const me = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json().code).toBe('ACCESS_TOKEN_EXPIRED');
    process.env.JWT_ACCESS_TTL_SECONDS = '900';
    resetEnvConfigCache();
    loadEnvConfig(process.env);
  });

  it('rejects legacy access tokens without sid', async () => {
    const { SignJWT } = await import('jose');
    const { createSecretKey } = await import('node:crypto');
    const secret = createSecretKey(Buffer.from(process.env.JWT_SECRET!, 'utf8'));
    const legacy = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(USER_ID)
      .setIssuer('devlab-api')
      .setAudience('devlab-clients')
      .setIssuedAt()
      .setExpirationTime('15m')
      .setJti('legacy-jti')
      .sign(secret);

    const me = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${legacy}` },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json().code).toBe('ACCESS_TOKEN_INVALID');
  });

  it('rejects registration without trusted origin / JSON content type', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        name: 'No Origin',
        username: 'no.origin',
        email: 'no.origin@devlab.local',
        mobile: '+447911199099',
        password: 'RegisterPass1!',
        confirmPassword: 'RegisterPass1!',
      },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe('CSRF_VALIDATION_FAILED');
  });

  it('isolates web and admin refresh cookies', async () => {
    const webLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders(),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: loginHeaders({ origin: TEST_ADMIN_ORIGIN }),
      payload: { identifier: 'auth.tester', password: PASSWORD },
    });
    expect(parseCookie(webLogin.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)).toBeTruthy();
    expect(parseCookie(adminLogin.headers['set-cookie'], ADMIN_REFRESH_COOKIE_NAME)).toBeTruthy();
    expect(parseCookie(webLogin.headers['set-cookie'], ADMIN_REFRESH_COOKIE_NAME)).toBeNull();

    const sessions = await prisma.authSession.findMany({ where: { userId: USER_ID, revokedAt: null } });
    expect(sessions).toHaveLength(2);
  });
});
