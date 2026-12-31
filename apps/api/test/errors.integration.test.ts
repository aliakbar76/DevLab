import { Controller, Get } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API_ERROR_CODES, AUTH_ERROR_CODES, REQUEST_ID_HEADER } from '@devlab/contracts';
import { PrismaClient } from '@devlab/database';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';
const USER_ID = 'clerroruser0000000000001';
const MEMBER_ID = 'clerroruser0000000000002';
const PASSWORD = 'ErrorTestPass1!';

@Controller('test-errors')
class TestErrorController {
  @Get('boom')
  boom() {
    throw new Error('SELECT secret FROM users');
  }
}

describe('API error envelope', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let authHeader: Record<string, string>;
  let memberHeader: Record<string, string>;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });

    applyAuthTestEnv({
      API_PORT: '4018',
      RATE_LIMIT_AUTH_LOGIN_IDENTIFIER_LIMIT: '20',
      RATE_LIMIT_AUTH_LOGIN_ACCOUNT_LIMIT: '20',
    });

    prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await prisma.$connect();
    await prisma.authSession.deleteMany();
    await prisma.task.deleteMany();
    await prisma.projectMembership.deleteMany();
    await prisma.project.deleteMany();
    await prisma.user.deleteMany();

    app = await createAuthTestApp({ controllers: [TestErrorController] });
    const passwords = app.get(PasswordHashService);
    const passwordHash = await passwords.hash(PASSWORD);

    await prisma.user.create({
      data: {
        id: USER_ID,
        name: 'Error Owner',
        username: 'error.owner',
        usernameNormalized: 'error.owner',
        email: 'error.owner@devlab.local',
        emailNormalized: 'error.owner@devlab.local',
        mobile: '+447911100201',
        mobileNormalized: '+447911100201',
        passwordHash,
        isAdmin: true,
      },
    });
    await prisma.user.create({
      data: {
        id: MEMBER_ID,
        name: 'Error Member',
        username: 'error.member',
        usernameNormalized: 'error.member',
        email: 'error.member@devlab.local',
        emailNormalized: 'error.member@devlab.local',
        mobile: '+447911100202',
        mobileNormalized: '+447911100202',
        passwordHash,
        isAdmin: false,
      },
    });

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { identifier: 'error.owner', password: PASSWORD },
    });
    authHeader = { authorization: `Bearer ${login.json().accessToken}` };

    const memberLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { identifier: 'error.member', password: PASSWORD },
    });
    memberHeader = { authorization: `Bearer ${memberLogin.json().accessToken}` };
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  function expectEnvelope(
    response: { statusCode: number; json: () => Record<string, unknown>; headers: Record<string, unknown> },
    statusCode: number,
    code: string,
  ) {
    expect(response.statusCode).toBe(statusCode);
    const body = response.json();
    expect(body).toMatchObject({ statusCode, code });
    expect(typeof body.requestId).toBe('string');
    expect(String(body.requestId).length).toBeGreaterThan(0);
    expect(response.headers[REQUEST_ID_HEADER.toLowerCase()]).toBe(body.requestId);
    expect(JSON.stringify(body)).not.toMatch(/stack|SELECT|prisma/i);
  }

  it('keeps health contracts unchanged and still sets X-Request-Id', async () => {
    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok' });
    expect(health.headers[REQUEST_ID_HEADER.toLowerCase()]).toBeTruthy();

    const ready = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
  });

  it('returns INVALID_CREDENTIALS with requestId', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { identifier: 'error.owner', password: 'wrong-password' },
    });
    expectEnvelope(response, 401, AUTH_ERROR_CODES.INVALID_CREDENTIALS);
  });

  it('returns 401 and 403 envelopes', async () => {
    const unauthorized = await app.inject({ method: 'GET', url: '/projects' });
    expectEnvelope(unauthorized, 401, AUTH_ERROR_CODES.ACCESS_TOKEN_MISSING);

    const forbidden = await app.inject({
      method: 'GET',
      url: '/admin/stats',
      headers: memberHeader,
    });
    expectEnvelope(forbidden, 403, AUTH_ERROR_CODES.FORBIDDEN);
  });

  it('returns typed Zod fieldErrors without raw issues', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...authHeader, origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { name: '' },
    });
    expectEnvelope(response, 400, AUTH_ERROR_CODES.VALIDATION_ERROR);
    const body = response.json();
    expect(body.errors).toBeUndefined();
    expect(Array.isArray(body.fieldErrors)).toBe(true);
    expect(body.fieldErrors[0]).toMatchObject({ path: 'name' });
    expect(typeof body.fieldErrors[0].code).toBe('string');
  });

  it('returns unsupported media types as UNSUPPORTED_MEDIA_TYPE', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...authHeader, origin: TEST_ORIGIN, 'content-type': 'application/xml' },
      payload: '<project />',
    });
    expectEnvelope(response, 415, API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE);
  });

  it('returns malformed JSON as MALFORMED_REQUEST', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...authHeader, origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: '{not-json',
    });
    expectEnvelope(response, 400, API_ERROR_CODES.MALFORMED_REQUEST);
  });

  it('hides membership misses as PROJECT_NOT_FOUND', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: { ...authHeader, origin: TEST_ORIGIN, 'content-type': 'application/json' },
      payload: { name: 'Hidden error project' },
    });
    const projectId = created.json().id as string;
    const response = await app.inject({
      method: 'GET',
      url: `/projects/${projectId}`,
      headers: memberHeader,
    });
    expectEnvelope(response, 404, API_ERROR_CODES.PROJECT_NOT_FOUND);
    expect(response.json().message).toBe('Project not found');
  });

  it('returns TASK_NOT_FOUND and USER_NOT_FOUND codes', async () => {
    const missingTask = await app.inject({
      method: 'GET',
      url: '/tasks/missing-task-id',
      headers: authHeader,
    });
    expectEnvelope(missingTask, 404, API_ERROR_CODES.TASK_NOT_FOUND);

    const missingUser = await app.inject({
      method: 'GET',
      url: '/users/clmissinguser000000000001',
      headers: authHeader,
    });
    expect(missingUser.statusCode).toBe(404);
    expect(missingUser.json().code).toBe(API_ERROR_CODES.USER_NOT_FOUND);
  });

  it('returns a public 500 without leaking internals', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/test-errors/boom',
      headers: authHeader,
    });
    expectEnvelope(response, 500, API_ERROR_CODES.INTERNAL_ERROR);
    expect(response.json().message).toBe('Internal server error');
    expect(response.body).not.toContain('SELECT secret');
  });

  it('echoes a safe incoming request id and replaces an unsafe one', async () => {
    const accepted = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { [REQUEST_ID_HEADER]: 'client-id-01' },
    });
    expect(accepted.headers[REQUEST_ID_HEADER.toLowerCase()]).toBe('client-id-01');

    const replaced = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { [REQUEST_ID_HEADER]: 'bad id' },
    });
    expect(replaced.headers[REQUEST_ID_HEADER.toLowerCase()]).not.toBe('bad id');
  });

  it('keeps malformed preflight as text/plain 400', async () => {
    const response = await app.inject({ method: 'OPTIONS', url: '/projects' });
    expect(response.statusCode).toBe(400);
    expect(response.body).toBe('Invalid Preflight Request');
    expect(response.headers[REQUEST_ID_HEADER.toLowerCase()]).toBeTruthy();
  });
});
