import { Controller, Post } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CSRF_HEADER, WEB_REFRESH_COOKIE_NAME, rateLimitErrorSchema } from '@devlab/contracts';
import { PrismaClient } from '@devlab/database';
import { AccessTokenService } from '../src/auth/access-token.service';
import { AdminOnly } from '../src/auth/admin.decorator';
import { AuthSessionService } from '../src/auth/auth-session.service';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import {
  applyAuthTestEnv,
  rateLimitOverride,
  TEST_ADMIN_ORIGIN,
  TEST_ORIGIN,
} from '../src/auth/test-env';
import { SkipRateLimit } from '../src/rate-limit/rate-limit.decorators';
import { documentRateLimitResponses } from '../src/rate-limit/rate-limit.openapi';
import { RedisService } from '../src/redis/redis.service';
import { clearRateLimits, rateLimitKeys } from './support/rate-limit';

const PASSWORD = 'RateLimitPass1!';
const ALICE = {
  id: 'clratelimitalice000000001',
  username: 'rl.alice',
  email: 'rl.alice@devlab.local',
};
const BOB = { id: 'clratelimitbob00000000001', username: 'rl.bob', email: 'rl.bob@devlab.local' };
const ADMIN = {
  id: 'clratelimitadmin000000001',
  username: 'rl.admin',
  email: 'rl.admin@devlab.local',
};

@AdminOnly()
@Controller('test-admin')
class TestAdminController {
  @Post()
  mutate() {
    return { ok: true };
  }
}

@Controller('test-skip')
class TestSkipController {
  @SkipRateLimit()
  @Post()
  run() {
    return { ok: true };
  }
}

let prisma: PrismaClient;
let ipCounter = 0;
const nextIp = () => {
  ipCounter += 1;
  return `10.${(ipCounter >> 8) & 255}.${ipCounter & 255}.1`;
};

async function startApp(overrides: Record<string, string>, controllers = [TestAdminController]) {
  applyAuthTestEnv(overrides);
  return createAuthTestApp({ controllers });
}

function login(
  app: NestFastifyApplication,
  identifier: string,
  ip = nextIp(),
  password = 'wrong-password',
  origin = TEST_ORIGIN,
) {
  return app.inject({
    method: 'POST',
    url: '/auth/login',
    remoteAddress: ip,
    headers: { origin, 'content-type': 'application/json' },
    payload: { identifier, password },
  });
}

function get(app: NestFastifyApplication, url: string, ip: string, token?: string) {
  return app.inject({
    method: 'GET',
    url,
    remoteAddress: ip,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

async function session(app: NestFastifyApplication, userId: string) {
  const created = await app.get(AuthSessionService).createSession({ userId, clientApp: 'WEB' });
  const { accessToken } = await app
    .get(AccessTokenService)
    .sign({ userId, sessionId: created.session.id });
  return { ...created, accessToken };
}

function refresh(app: NestFastifyApplication, token: string, csrf: string, ip = nextIp()) {
  return app.inject({
    method: 'POST',
    url: '/auth/refresh',
    remoteAddress: ip,
    headers: {
      origin: TEST_ORIGIN,
      cookie: `${WEB_REFRESH_COOKIE_NAME}=${token}`,
      [CSRF_HEADER]: csrf,
    },
  });
}

function cookieFrom(header: string | string[] | number | undefined) {
  const values = Array.isArray(header) ? header : [String(header ?? '')];
  const entry = values.find((value) => value.startsWith(`${WEB_REFRESH_COOKIE_NAME}=`));
  return entry?.slice(WEB_REFRESH_COOKIE_NAME.length + 1).split(';')[0] ?? '';
}

beforeAll(async () => {
  applyAuthTestEnv();
  prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
  const app = await createAuthTestApp();
  const passwordHash = await app.get(PasswordHashService).hash(PASSWORD);
  await app.close();
  await prisma.user.deleteMany({ where: { id: { in: [ALICE.id, BOB.id, ADMIN.id] } } });
  for (const [index, user] of [ALICE, BOB, ADMIN].entries()) {
    await prisma.user.create({
      data: {
        ...user,
        name: user.username,
        usernameNormalized: user.username,
        emailNormalized: user.email,
        mobile: `+44791118800${index}`,
        mobileNormalized: `+44791118800${index}`,
        passwordHash,
        isAdmin: user.id === ADMIN.id,
      },
    });
  }
});

afterAll(async () => {
  const ids = [ALICE.id, BOB.id, ADMIN.id];
  await prisma.refreshToken.deleteMany({ where: { session: { userId: { in: ids } } } });
  await prisma.authSession.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('HTTP rate limiting', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await startApp({
      ...rateLimitOverride('global.ip', 8),
      ...rateLimitOverride('global.user', 5),
      ...rateLimitOverride('auth.csrf.ip', 3),
      ...rateLimitOverride('auth.session-revocation.user', 2),
      ...rateLimitOverride('admin.mutation.user', 2),
      ...rateLimitOverride('auth.logout.user', 1),
    });
  });

  beforeEach(() => clearRateLimits(app));
  afterAll(() => app.close());

  it('returns 429 with Retry-After once the IP quota is exhausted', async () => {
    const ip = nextIp();
    for (let i = 0; i < 8; i += 1) {
      expect((await get(app, '/projects', ip)).statusCode).toBe(401);
    }
    const blocked = await app.inject({
      method: 'GET',
      url: '/projects',
      remoteAddress: ip,
      headers: { origin: TEST_ORIGIN },
    });
    expect(blocked.statusCode).toBe(429);
    const body = rateLimitErrorSchema.parse(blocked.json());
    expect(blocked.headers['retry-after']).toBe(String(body.retryAfter));
    expect(blocked.headers['cache-control']).toBe('no-store');
    expect(blocked.headers['access-control-expose-headers']).toContain('Retry-After');
    expect(blocked.body).not.toContain('global.ip');
    expect((await get(app, '/projects', nextIp())).statusCode).toBe(401);
  });

  it('ignores spoofed forwarding headers', async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 9; i += 1) {
      const response = await app.inject({
        method: 'GET',
        url: '/projects',
        remoteAddress: ip,
        headers: { 'x-forwarded-for': `198.51.100.${i}`, 'x-real-ip': `198.51.100.${i}` },
      });
      statuses.push(response.statusCode);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('limits unknown routes, malformed bodies, and invalid tokens', async () => {
    const ip = nextIp();
    const requests = [
      () => get(app, '/does-not-exist', ip),
      () => get(app, '/projects', ip, 'invalid.token.value'),
      () =>
        app.inject({
          method: 'POST',
          url: '/auth/login',
          remoteAddress: ip,
          headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
          payload: '{bad json',
        }),
    ];
    for (let i = 0; i < 8; i += 1) {
      const response = await requests[i % requests.length]!();
      expect(response.statusCode).toBeLessThan(429);
    }
    for (const request of requests) {
      expect((await request()).statusCode).toBe(429);
    }
  });

  it('applies endpoint IP policies alongside the global policy', async () => {
    const ip = nextIp();
    const csrf = () =>
      app.inject({
        method: 'GET',
        url: '/auth/csrf',
        remoteAddress: ip,
        headers: { origin: TEST_ORIGIN },
      });
    for (let i = 0; i < 3; i += 1) expect((await csrf()).statusCode).toBe(200);
    expect((await csrf()).statusCode).toBe(429);
    expect((await get(app, '/projects', ip)).statusCode).toBe(401);
    const keys = await rateLimitKeys(app);
    expect(keys.some((key) => key.includes(':global.ip:'))).toBe(true);
    expect(keys.some((key) => key.includes(':auth.csrf.ip:'))).toBe(true);
  });

  it('shares the user quota across sessions and isolates users', async () => {
    const first = await session(app, ALICE.id);
    const second = await session(app, ALICE.id);
    const bob = await session(app, BOB.id);
    for (let i = 0; i < 5; i += 1) {
      const token = i % 2 ? first.accessToken : second.accessToken;
      expect((await get(app, '/auth/me', nextIp(), token)).statusCode).toBe(200);
    }
    const blocked = await get(app, '/auth/me', nextIp(), first.accessToken);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['cache-control']).toBe('no-store');

    const rotated = await refresh(app, second.refreshToken, second.csrfToken);
    expect(rotated.statusCode).toBe(200);
    expect((await get(app, '/auth/me', nextIp(), rotated.json().accessToken)).statusCode).toBe(429);
    expect((await get(app, '/auth/me', nextIp(), bob.accessToken)).statusCode).toBe(200);
  });

  it('does not let route parameters or query strings bypass limits', async () => {
    const alice = await session(app, ALICE.id);
    const revoke = (id: string, query: string) =>
      app.inject({
        method: 'DELETE',
        url: `/auth/sessions/${id}?${query}`,
        remoteAddress: nextIp(),
        headers: {
          origin: TEST_ORIGIN,
          authorization: `Bearer ${alice.accessToken}`,
          [CSRF_HEADER]: alice.csrfToken,
        },
      });
    expect((await revoke('clmissing0000000000000001', 'a=1')).statusCode).not.toBe(429);
    expect((await revoke('clmissing0000000000000002', 'a=2')).statusCode).not.toBe(429);
    expect((await revoke('clmissing0000000000000003', 'a=3')).statusCode).toBe(429);
  });

  it('limits logout and admin mutations', async () => {
    const admin = await session(app, ADMIN.id);
    const mutate = () =>
      app.inject({
        method: 'POST',
        url: '/test-admin',
        remoteAddress: nextIp(),
        headers: { authorization: `Bearer ${admin.accessToken}` },
      });
    expect((await mutate()).statusCode).toBe(201);
    expect((await mutate()).statusCode).toBe(201);
    expect((await mutate()).statusCode).toBe(429);

    const alice = await session(app, ALICE.id);
    const logout = () =>
      app.inject({
        method: 'POST',
        url: '/auth/logout',
        remoteAddress: nextIp(),
        headers: { origin: TEST_ORIGIN, authorization: `Bearer ${alice.accessToken}` },
      });
    expect((await logout()).statusCode).toBe(401);
    expect((await logout()).statusCode).toBe(429);
  });

  it('preserves authorization and CSRF checks for admitted requests', async () => {
    const alice = await session(app, ALICE.id);
    expect((await get(app, '/admin/stats', nextIp(), alice.accessToken)).statusCode).toBe(403);
    const badCsrf = await refresh(app, alice.refreshToken, 'invalid');
    expect(badCsrf.statusCode).toBe(401);
    expect(badCsrf.json().code).toBe('CSRF_VALIDATION_FAILED');
    const untrusted = await login(app, ALICE.username, nextIp(), PASSWORD, 'http://evil.example');
    expect(untrusted.statusCode).toBe(401);
  });

  it('exempts health checks and CORS preflights only', async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i += 1) {
      expect((await get(app, '/health/live', ip)).statusCode).toBe(200);
      const preflight = await app.inject({
        method: 'OPTIONS',
        url: '/auth/login',
        remoteAddress: ip,
        headers: { origin: TEST_ORIGIN, 'access-control-request-method': 'POST' },
      });
      expect(preflight.statusCode).toBe(204);
    }
    expect(await rateLimitKeys(app)).toEqual([]);
    expect((await get(app, '/health/ready', ip)).json()).toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
    for (let i = 0; i < 8; i += 1) {
      const malformed = await app.inject({
        method: 'OPTIONS',
        url: '/projects',
        remoteAddress: ip,
      });
      expect(malformed.statusCode).toBe(400);
    }
    expect(
      (await app.inject({ method: 'OPTIONS', url: '/projects', remoteAddress: ip })).statusCode,
    ).toBe(429);
  });

  it('documents 429 responses in OpenAPI', () => {
    const document = documentRateLimitResponses(
      SwaggerModule.createDocument(app, new DocumentBuilder().build()),
    );
    expect(document.paths['/auth/login']?.post?.responses['429']).toBeDefined();
    expect(document.paths['/health']?.get?.responses['429']).toBeUndefined();
  });
});

describe('authentication rate limiting', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await startApp({
      ...rateLimitOverride('auth.login.ip', 6),
      ...rateLimitOverride('auth.login.identifier', 3),
      ...rateLimitOverride('auth.login.account', 3),
      ...rateLimitOverride('auth.register.ip', 4),
      ...rateLimitOverride('auth.register.identifier', 2),
      ...rateLimitOverride('auth.refresh.ip', 4),
      ...rateLimitOverride('auth.refresh.session', 2),
    });
  });

  beforeEach(() => clearRateLimits(app));
  afterAll(() => app.close());

  it('limits login attempts per IP across identifiers', async () => {
    const ip = nextIp();
    for (let i = 0; i < 6; i += 1) {
      expect((await login(app, `spray${i}`, ip)).statusCode).toBe(401);
    }
    expect((await login(app, 'spray-next', ip)).statusCode).toBe(429);
  });

  it('treats existing and unknown identifiers alike across IPs', async () => {
    for (const identifier of [ALICE.username, 'no.such.user']) {
      for (let i = 0; i < 3; i += 1) {
        expect((await login(app, identifier)).statusCode).toBe(401);
      }
      const blocked = await login(app, identifier.toUpperCase());
      expect(blocked.statusCode).toBe(429);
      expect(blocked.json()).toMatchObject({ code: 'RATE_LIMIT_EXCEEDED' });
    }
  });

  it('shares the account limit across aliases and apps', async () => {
    expect((await login(app, BOB.username)).statusCode).toBe(401);
    expect(
      (await login(app, BOB.email, nextIp(), 'wrong-password', TEST_ADMIN_ORIGIN)).statusCode,
    ).toBe(401);
    expect((await login(app, BOB.username, nextIp(), PASSWORD)).statusCode).toBe(200);
    expect((await login(app, BOB.email, nextIp(), PASSWORD)).statusCode).toBe(429);
  });

  it('limits repeated registration by identifier and IP', async () => {
    const register = (index: number, ip: string, email = `rl${index}@devlab.local`) =>
      app.inject({
        method: 'POST',
        url: '/auth/register',
        remoteAddress: ip,
        headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
        payload: {
          name: 'Rate Limit',
          username: ALICE.username.replace('alice', `new${index}`),
          email,
          mobile: `+44791117700${index}`,
          password: PASSWORD,
          confirmPassword: PASSWORD,
        },
      });
    expect((await register(1, nextIp(), ALICE.email)).statusCode).toBe(409);
    expect((await register(2, nextIp(), ALICE.email.toUpperCase())).statusCode).toBe(409);
    expect((await register(3, nextIp(), ALICE.email)).statusCode).toBe(429);

    const ip = nextIp();
    for (let i = 4; i < 8; i += 1) {
      expect((await register(i, ip, i % 2 ? BOB.email : ADMIN.email)).statusCode).toBe(409);
    }
    expect((await register(8, ip)).statusCode).toBe(429);
  });

  it('does not consume tokens or revoke sessions when refresh is limited', async () => {
    const alice = await session(app, ALICE.id);
    const first = await refresh(app, alice.refreshToken, alice.csrfToken);
    expect(first.statusCode).toBe(200);
    const secondToken = cookieFrom(first.headers['set-cookie']);
    const second = await refresh(app, secondToken, first.json().csrfToken);
    expect(second.statusCode).toBe(200);
    const thirdToken = cookieFrom(second.headers['set-cookie']);

    const snapshot = () =>
      prisma.authSession.findUniqueOrThrow({
        where: { id: alice.session.id },
        include: { refreshTokens: { orderBy: { generation: 'asc' } } },
      });
    const before = await snapshot();

    expect((await refresh(app, thirdToken, second.json().csrfToken)).statusCode).toBe(429);
    expect((await refresh(app, alice.refreshToken, alice.csrfToken)).statusCode).toBe(429);
    expect(await snapshot()).toEqual(before);

    await clearRateLimits(app);
    expect((await refresh(app, thirdToken, second.json().csrfToken)).statusCode).toBe(200);
    const reuse = await refresh(app, alice.refreshToken, alice.csrfToken);
    expect(reuse.json().code).toBe('REFRESH_TOKEN_REUSE_DETECTED');
  });

  it('limits refresh per IP before session lookup', async () => {
    const ip = nextIp();
    for (let i = 0; i < 4; i += 1) {
      expect((await refresh(app, 'garbage', 'x', ip)).statusCode).toBe(401);
    }
    expect((await refresh(app, 'garbage', 'x', ip)).statusCode).toBe(429);
  });
});

describe('window recovery, proxies, and outages', () => {
  it('admits requests again after the window slides', async () => {
    const app = await startApp(rateLimitOverride('auth.csrf.ip', 1, 1));
    try {
      const ip = nextIp();
      const csrf = () =>
        app.inject({
          method: 'GET',
          url: '/auth/csrf',
          remoteAddress: ip,
          headers: { origin: TEST_ORIGIN },
        });
      expect((await csrf()).statusCode).toBe(200);
      const blocked = await csrf();
      expect(blocked.statusCode).toBe(429);
      expect(blocked.headers['retry-after']).toBe('1');
      await expect
        .poll(async () => (await csrf()).statusCode, { timeout: 4_000, interval: 200 })
        .toBe(200);
    } finally {
      await app.close();
    }
  });

  it('uses forwarded client IPs from configured proxies', async () => {
    const app = await startApp({
      ...rateLimitOverride('global.ip', 1),
      TRUSTED_PROXY_CIDRS: '192.0.2.0/24',
    });
    try {
      const via = (client: string) =>
        app.inject({
          method: 'GET',
          url: '/projects',
          remoteAddress: '192.0.2.10',
          headers: { 'x-forwarded-for': client },
        });
      expect((await via('198.51.100.1')).statusCode).toBe(401);
      expect((await via('198.51.100.1')).statusCode).toBe(429);
      expect((await via('198.51.100.2')).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('returns 503 when Redis is unavailable', async () => {
    const app = await startApp({
      REDIS_URL: 'redis://127.0.0.1:1/0',
      REDIS_CONNECT_TIMEOUT_MS: '200',
    });
    try {
      const response = await get(app, '/projects', nextIp());
      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe('RATE_LIMIT_UNAVAILABLE');
      expect(response.headers['cache-control']).toBe('no-store');
      expect((await get(app, '/health/live', nextIp())).statusCode).toBe(200);
      expect((await get(app, '/health/ready', nextIp())).statusCode).toBe(503);
    } finally {
      await app.close();
    }
  });

  it('keeps auth endpoints closed in fail-open mode', async () => {
    const app = await startApp({
      REDIS_URL: 'redis://127.0.0.1:1/0',
      REDIS_CONNECT_TIMEOUT_MS: '200',
      RATE_LIMIT_GENERAL_FAILURE_MODE: 'open',
    });
    try {
      expect((await get(app, '/projects', nextIp())).statusCode).toBe(401);
      expect((await login(app, ALICE.username)).statusCode).toBe(503);
    } finally {
      await app.close();
    }
  });

  it('times out slow Redis commands', async () => {
    const app = await startApp({ REDIS_COMMAND_TIMEOUT_MS: '100' });
    try {
      const redis = app.get(RedisService);
      await redis.client.client('PAUSE', 600);
      const response = await get(app, '/projects', nextIp());
      expect(response.statusCode).toBe(503);
      await expect
        .poll(async () => (await get(app, '/projects', nextIp())).statusCode, { timeout: 5_000 })
        .toBe(401);
    } finally {
      await app.close();
    }
  });

  it('refuses to start with an unexpected exemption', async () => {
    await expect(
      startApp({}, [TestSkipController as unknown as typeof TestAdminController]),
    ).rejects.toThrow(/@SkipRateLimit/);
  });
});
