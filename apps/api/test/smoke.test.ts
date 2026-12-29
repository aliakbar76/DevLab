import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';

const DEMO_USER_ID = 'clseeduser000000000000001';
const PASSWORD = 'SmokeTestPass1!';

describe('API smoke tests', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let authHeader: Record<string, string>;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });

    applyAuthTestEnv({
      API_PORT: '4010',
      RATE_LIMIT_AUTH_LOGIN_IDENTIFIER_LIMIT: '20',
      RATE_LIMIT_AUTH_LOGIN_ACCOUNT_LIMIT: '20',
      RATE_LIMIT_AUTH_REGISTER_IDENTIFIER_LIMIT: '20',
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

    app = await createAuthTestApp();

    const passwords = app.get(PasswordHashService);
    const passwordHash = await passwords.hash(PASSWORD);

    await prisma.user.create({
      data: {
        id: DEMO_USER_ID,
        name: 'Ava Chen',
        username: 'ava.chen',
        usernameNormalized: 'ava.chen',
        email: 'ava.chen@devlab.local',
        emailNormalized: 'ava.chen@devlab.local',
        mobile: '+447911100001',
        mobileNormalized: '+447911100001',
        passwordHash,
        isAdmin: true,
      },
    });

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: {
        origin: TEST_ORIGIN,
        'content-type': 'application/json',
      },
      payload: { identifier: 'ava.chen', password: PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    authHeader = { authorization: `Bearer ${login.json().accessToken}` };
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it('starts and connects to the database', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('creates a project, creates a task, and updates task status', async () => {
    const projectResponse = await app.inject({
      method: 'POST',
      url: '/projects',
      headers: authHeader,
      payload: {
        name: 'Smoke Project',
        description: 'Created by smoke test',
      },
    });
    expect(projectResponse.statusCode).toBe(201);
    const project = projectResponse.json();

    const taskResponse = await app.inject({
      method: 'POST',
      url: `/projects/${project.id}/tasks`,
      headers: authHeader,
      payload: {
        title: 'Smoke Task',
        status: 'TODO',
      },
    });
    expect(taskResponse.statusCode).toBe(201);
    const task = taskResponse.json();

    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/tasks/${task.id}`,
      headers: authHeader,
      payload: { status: 'DONE' },
    });
    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json().status).toBe('DONE');
  });

  it('hides projects from non-members', async () => {
    const passwords = app.get(PasswordHashService);
    const passwordHash = await passwords.hash(PASSWORD);
    const outsider = await prisma.user.create({
      data: {
        id: 'clseeduser000000000000099',
        name: 'Outsider',
        username: 'outsider',
        usernameNormalized: 'outsider',
        email: 'outsider@devlab.local',
        emailNormalized: 'outsider@devlab.local',
        mobile: '+447911100099',
        mobileNormalized: '+447911100099',
        passwordHash,
        isAdmin: false,
      },
    });

    const project = await prisma.project.create({
      data: {
        name: 'Hidden Project',
        memberships: { create: { userId: DEMO_USER_ID } },
      },
    });

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: {
        origin: TEST_ORIGIN,
        'content-type': 'application/json',
      },
      payload: { identifier: 'outsider', password: PASSWORD },
    });
    const outsiderHeaders = { authorization: `Bearer ${login.json().accessToken}` };

    const response = await app.inject({
      method: 'GET',
      url: `/projects/${project.id}`,
      headers: outsiderHeaders,
    });
    expect(response.statusCode).toBe(404);

    await prisma.authSession.deleteMany({ where: { userId: outsider.id } });
    await prisma.user.delete({ where: { id: outsider.id } });
  });
});
