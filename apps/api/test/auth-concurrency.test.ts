import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import { CSRF_HEADER, WEB_REFRESH_COOKIE_NAME } from '@devlab/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { RateLimitService } from '../src/auth/rate-limit.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';

const USER_ID = 'clauthconc000000000000001';
const PASSWORD = 'AuthTestPass1!';

function parseCookie(setCookie: string | string[] | undefined, name: string): string | null {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of values) {
    if (entry.startsWith(`${name}=`)) {
      return entry.slice(name.length + 1).split(';')[0] ?? null;
    }
  }
  return null;
}

describe('Refresh concurrency', () => {
  let app: NestFastifyApplication;
  let secondApp: NestFastifyApplication;
  let prisma: PrismaClient;
  let rateLimit: RateLimitService;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });
    applyAuthTestEnv({
      API_PORT: '4013',
      AUTH_REFRESH_MAX_ATTEMPTS: '500',
    });

    prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await prisma.$connect();
    await prisma.refreshToken.deleteMany();
    await prisma.authSession.deleteMany();
    await prisma.user.deleteMany({ where: { id: USER_ID } });

    app = await createAuthTestApp();
    secondApp = await createAuthTestApp();
    rateLimit = app.get(RateLimitService);

    const passwords = app.get(PasswordHashService);
    await prisma.user.create({
      data: {
        id: USER_ID,
        name: 'Concurrency Tester',
        username: 'conc.tester',
        usernameNormalized: 'conc.tester',
        email: 'conc.tester@devlab.local',
        emailNormalized: 'conc.tester@devlab.local',
        mobile: '+447911199012',
        mobileNormalized: '+447911199012',
        passwordHash: await passwords.hash(PASSWORD),
        isAdmin: false,
      },
    });
  });

  beforeEach(async () => {
    rateLimit.reset();
    secondApp.get(RateLimitService).reset();
    await prisma.refreshToken.deleteMany();
    await prisma.authSession.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
    await secondApp?.close();
    await prisma?.$disconnect();
  });

  async function login() {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { identifier: 'conc.tester', password: PASSWORD },
    });
    return {
      csrfToken: response.json().csrfToken as string,
      refresh: parseCookie(response.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME)!,
    };
  }

  async function stampede(count: number, cookie: string, csrf: string) {
    const jobs = Array.from({ length: count }, (_, index) => {
      const target = index % 2 === 0 ? app : secondApp;
      return target.inject({
        method: 'POST',
        url: '/auth/refresh',
        headers: {
          origin: TEST_ORIGIN,
          cookie: `${WEB_REFRESH_COOKIE_NAME}=${cookie}`,
          [CSRF_HEADER]: csrf,
        },
      });
    });
    return Promise.all(jobs);
  }

  async function assertConsistentFamily() {
    const session = await prisma.authSession.findFirstOrThrow({ where: { userId: USER_ID } });
    const tokens = await prisma.refreshToken.findMany({ where: { sessionId: session.id } });
    const active = tokens.filter((token) => !token.consumedAt && !token.revokedAt);
    expect(active.length).toBeLessThanOrEqual(1);
    const generations = tokens.map((token) => token.generation);
    expect(new Set(generations).size).toBe(generations.length);
    return { session, tokens, active };
  }

  it.each([2, 10, 50])(
    'allows at most one successor when %s concurrent refreshes share one token',
    async (count) => {
      const session = await login();
      const results = await stampede(count, session.refresh, session.csrfToken);
      const successes = results.filter((result) => result.statusCode === 200);
      const reuse = results.filter(
        (result) => result.statusCode === 401 && result.json().code === 'REFRESH_TOKEN_REUSE_DETECTED',
      );

      expect(successes.length).toBeLessThanOrEqual(1);
      expect(results.every((result) => result.statusCode === 200 || result.statusCode === 401)).toBe(
        true,
      );
      if (successes.length === 1) {
        expect(reuse.length).toBeGreaterThan(0);
      }

      const family = await assertConsistentFamily();
      if (reuse.length > 0) {
        expect(family.session.revokedAt).toBeTruthy();
        expect(family.session.revocationReason).toBe('TOKEN_REUSE');
        expect(family.active).toHaveLength(0);
      } else {
        expect(successes).toHaveLength(1);
        expect(family.active).toHaveLength(1);
      }
    },
  );
});
