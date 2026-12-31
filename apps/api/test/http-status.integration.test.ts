import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import {
  API_ERROR_CODES,
  AUTH_ERROR_CODES,
  CSRF_HEADER,
  WEB_REFRESH_COOKIE_NAME,
} from '@devlab/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';
import { ENDPOINT_STATUS_CATALOG } from '../src/openapi/endpoint-status.catalog';
import { buildOpenApiDocument } from '../src/openapi/swagger';

const PASSWORD = 'StatusTestPass1!';
const ADMIN_ID = 'clstatusadmin000000000001';
const MEMBER_ID = 'clstatusmember00000000001';
const OUTSIDER_ID = 'clstatusoutsider000000001';

function parseCookie(setCookie: string | string[] | undefined, name: string): string | null {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of values) {
    const match = entry.match(new RegExp(`(?:^|,\\s*)${name}=([^;]+)`));
    if (match?.[1]) return match[1];
  }
  return null;
}

describe('HTTP status runtime contract', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let adminAuth: Record<string, string>;
  let memberAuth: Record<string, string>;
  let outsiderAuth: Record<string, string>;
  let memberCsrf: { authorization: string; cookie: string; csrf: string };

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });
    applyAuthTestEnv({
      API_PORT: '4022',
      RATE_LIMIT_AUTH_LOGIN_IDENTIFIER_LIMIT: '20',
      RATE_LIMIT_AUTH_LOGIN_ACCOUNT_LIMIT: '20',
    });

    prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
    await prisma.$connect();
    await prisma.authSession.deleteMany();
    await prisma.task.deleteMany();
    await prisma.projectMembership.deleteMany();
    await prisma.project.deleteMany();
    await prisma.userProfile.deleteMany();
    await prisma.user.deleteMany();

    app = await createAuthTestApp();
    const passwords = app.get(PasswordHashService);
    const passwordHash = await passwords.hash(PASSWORD);
    await prisma.user.createMany({
      data: [
        {
          id: ADMIN_ID,
          name: 'Status Admin',
          username: 'status.admin',
          usernameNormalized: 'status.admin',
          email: 'status.admin@devlab.local',
          emailNormalized: 'status.admin@devlab.local',
          mobile: '+447911100301',
          mobileNormalized: '+447911100301',
          passwordHash,
          isAdmin: true,
        },
        {
          id: MEMBER_ID,
          name: 'Status Member',
          username: 'status.member',
          usernameNormalized: 'status.member',
          email: 'status.member@devlab.local',
          emailNormalized: 'status.member@devlab.local',
          mobile: '+447911100302',
          mobileNormalized: '+447911100302',
          passwordHash,
        },
        {
          id: OUTSIDER_ID,
          name: 'Status Outsider',
          username: 'status.outsider',
          usernameNormalized: 'status.outsider',
          email: 'status.outsider@devlab.local',
          emailNormalized: 'status.outsider@devlab.local',
          mobile: '+447911100303',
          mobileNormalized: '+447911100303',
          passwordHash,
        },
      ],
    });

    const adminLogin = await login('status.admin');
    adminAuth = { authorization: `Bearer ${adminLogin.accessToken}` };
    const memberLogin = await login('status.member');
    memberAuth = { authorization: `Bearer ${memberLogin.accessToken}` };
    memberCsrf = {
      authorization: `Bearer ${memberLogin.accessToken}`,
      cookie: `${WEB_REFRESH_COOKIE_NAME}=${memberLogin.refresh}`,
      csrf: memberLogin.csrfToken,
    };
    const outsiderLogin = await login('status.outsider');
    outsiderAuth = { authorization: `Bearer ${outsiderLogin.accessToken}` };
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  async function login(identifier: string) {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { identifier, password: PASSWORD },
    });
    expect(response.statusCode).toBe(200);
    return {
      accessToken: response.json().accessToken as string,
      csrfToken: response.json().csrfToken as string,
      refresh: parseCookie(response.headers['set-cookie'], WEB_REFRESH_COOKIE_NAME) ?? '',
    };
  }

  function documentedStatuses(method: string, path: string): number[] {
    const endpoint = ENDPOINT_STATUS_CATALOG.find(
      (row) => row.method === method && row.path === path,
    );
    expect(endpoint).toBeDefined();
    return [endpoint!.success, ...endpoint!.errors];
  }

  it('covers previously untested success and error statuses', async () => {
    expect((await app.inject({ method: 'GET', url: '/health/live' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/dashboard', headers: memberAuth })).statusCode).toBe(
      200,
    );
    expect((await app.inject({ method: 'GET', url: '/dashboard' })).statusCode).toBe(401);

    expect((await app.inject({ method: 'GET', url: '/users', headers: adminAuth })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/users', headers: memberAuth })).statusCode).toBe(403);
    expect(
      (await app.inject({ method: 'GET', url: `/users/${MEMBER_ID}`, headers: adminAuth })).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/users/clmissinguser000000000099',
          headers: adminAuth,
        })
      ).statusCode,
    ).toBe(404);

    expect((await app.inject({ method: 'GET', url: '/admin/stats', headers: adminAuth })).statusCode).toBe(
      200,
    );
    expect(
      (await app.inject({ method: 'GET', url: '/admin/projects', headers: adminAuth })).statusCode,
    ).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/admin/tasks', headers: adminAuth })).statusCode).toBe(
      200,
    );
    expect(
      (await app.inject({ method: 'GET', url: '/admin/projects', headers: memberAuth })).statusCode,
    ).toBe(403);

    const created = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...memberAuth, 'content-type': 'application/json' },
      payload: { name: 'Status project' },
    });
    expect(created.statusCode).toBe(201);
    const projectId = created.json().id as string;

    expect(
      (await app.inject({ method: 'GET', url: `/projects/${projectId}/members`, headers: memberAuth }))
        .statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/projects/${projectId}/members`,
          headers: outsiderAuth,
        })
      ).statusCode,
    ).toBe(404);

    const assignee = await app.inject({
      method: 'POST',
      url: `/projects/${projectId}/tasks`,
      headers: { ...memberAuth, 'content-type': 'application/json' },
      payload: { title: 'Needs member', assigneeId: OUTSIDER_ID },
    });
    expect(assignee.statusCode).toBe(404);
    expect(assignee.json().code).toBe(API_ERROR_CODES.ASSIGNEE_NOT_MEMBER);

    const patchMissingProfile = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...memberAuth, 'content-type': 'application/json' },
      payload: { fullName: 'Nobody' },
    });
    expect(patchMissingProfile.statusCode).toBe(404);

    const revokeAll = await app.inject({
      method: 'DELETE',
      url: '/auth/sessions',
      headers: {
        authorization: memberCsrf.authorization,
        origin: TEST_ORIGIN,
        cookie: memberCsrf.cookie,
        [CSRF_HEADER]: memberCsrf.csrf,
      },
    });
    expect(revokeAll.statusCode).toBe(204);
  });

  it('standardizes 400, 413, and 415 while preserving CSRF 401', async () => {
    const malformed = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...adminAuth, origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: '{bad-json',
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().code).toBe(API_ERROR_CODES.MALFORMED_REQUEST);

    const unsupported = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...adminAuth, origin: TEST_ORIGIN, 'content-type': 'application/xml' },
      payload: '<project />',
    });
    expect(unsupported.statusCode).toBe(415);
    expect(unsupported.json().code).toBe(API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE);

    const oversized = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...adminAuth, origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: `{"name":"${'a'.repeat(16 * 1024 * 1024)}"}`,
    });
    expect(oversized.statusCode).toBe(413);
    expect(oversized.json().code).toBe(API_ERROR_CODES.PAYLOAD_TOO_LARGE);

    const profileType = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...adminAuth, origin: TEST_ORIGIN, 'content-type': 'text/plain' },
      payload: 'not-json',
    });
    expect(profileType.statusCode).toBe(415);
    expect(profileType.json().code).toBe(API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE);

    const loginXml = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/xml' },
      payload: '<login />',
    });
    expect(loginXml.statusCode).toBe(415);
    expect(loginXml.json().code).toBe(API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE);

    const loginNoOrigin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: { identifier: 'status.admin', password: PASSWORD },
    });
    expect(loginNoOrigin.statusCode).toBe(401);
    expect(loginNoOrigin.json().code).toBe(AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED);
  });

  it('returns 409 when completing a profile twice', async () => {
    const payload = {
      fullName: 'Status Admin',
      mobile: '09121111111',
      nationalId: '0013542419',
      birthDate: '1990-01-15',
      workExperience: 0,
      employmentType: 'employed',
      companyName: 'DevLab',
      skills: ['TypeScript'],
      termsAcceptance: true,
    };
    const first = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...adminAuth, 'content-type': 'application/json' },
      payload,
    });
    expect(first.statusCode).toBe(201);
    const second = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...adminAuth, 'content-type': 'application/json' },
      payload: { ...payload, nationalId: '0499370899', mobile: '09122222222' },
    });
    expect(second.statusCode).toBe(409);
  });

  it('keeps runtime statuses inside the Swagger catalog', async () => {
    const document = buildOpenApiDocument(app);
    const samples: Array<{ method: 'GET' | 'POST'; url: string; path: string; headers?: Record<string, string>; payload?: unknown; expected: number }> = [
      { method: 'GET', url: '/health', path: '/health', expected: 200 },
      { method: 'GET', url: '/health/ready', path: '/health/ready', expected: 200 },
      { method: 'GET', url: '/projects', path: '/projects', expected: 401 },
      {
        method: 'POST',
        url: '/projects',
        path: '/projects',
        headers: { ...adminAuth, 'content-type': 'application/json' },
        payload: { name: '' },
        expected: 400,
      },
    ];

    for (const sample of samples) {
      const response = await app.inject({
        method: sample.method,
        url: sample.url,
        headers: sample.headers,
        payload: sample.payload,
      });
      expect(response.statusCode).toBe(sample.expected);
      const documented = documentedStatuses(sample.method.toLowerCase(), sample.path);
      expect(documented).toContain(response.statusCode);
      const swagger = document.paths[sample.path]?.[sample.method.toLowerCase() as 'get' | 'post'];
      expect(swagger?.responses[String(response.statusCode)]).toBeDefined();
    }
  });
});
