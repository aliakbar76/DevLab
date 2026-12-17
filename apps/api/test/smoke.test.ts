import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { PrismaClient } from '@devlab/database';
import { AppModule } from '../src/app.module';
import { loadEnvConfig } from '../src/config/env';

const DEMO_USER_ID = 'clseeduser000000000000001';

describe('API smoke tests', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });

    process.env.NODE_ENV = 'test';
    process.env.IDENTITY_MODE = 'demo';
    process.env.DATABASE_URL =
      process.env.TEST_DATABASE_URL ??
      'postgresql://devlab:devlab@localhost:5434/devlab_test?schema=public';
    process.env.API_PORT = '4010';

    loadEnvConfig(process.env);

    prisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await prisma.$connect();

    // Minimal deterministic fixtures for smoke tests.
    await prisma.task.deleteMany();
    await prisma.projectMembership.deleteMany();
    await prisma.project.deleteMany();
    await prisma.user.deleteMany();

    await prisma.user.create({
      data: {
        id: DEMO_USER_ID,
        name: 'Ava Chen',
        email: 'ava.chen@devlab.local',
      },
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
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
    const headers = { 'x-demo-user-id': DEMO_USER_ID };

    const projectResponse = await app.inject({
      method: 'POST',
      url: '/projects',
      headers,
      payload: {
        name: 'Smoke Project',
        description: 'Created by smoke test',
      },
    });
    expect(projectResponse.statusCode).toBe(201);
    const project = projectResponse.json() as { id: string; name: string };
    expect(project.name).toBe('Smoke Project');

    const taskResponse = await app.inject({
      method: 'POST',
      url: `/projects/${project.id}/tasks`,
      headers,
      payload: {
        title: 'Smoke Task',
        status: 'TODO',
      },
    });
    expect(taskResponse.statusCode).toBe(201);
    const task = taskResponse.json() as { id: string; status: string };
    expect(task.status).toBe('TODO');

    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/tasks/${task.id}`,
      headers,
      payload: { status: 'DONE' },
    });
    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json()).toMatchObject({ id: task.id, status: 'DONE' });
  });

  it('scopes dashboard data to memberships and returns project counts', async () => {
    const avaId = DEMO_USER_ID;
    const marcusId = 'clseeduser000000000000002';
    const headers = { 'x-demo-user-id': avaId };

    await prisma.user.upsert({
      where: { id: marcusId },
      update: { name: 'Marcus Reed', email: 'marcus.reed@devlab.local' },
      create: {
        id: marcusId,
        name: 'Marcus Reed',
        email: 'marcus.reed@devlab.local',
      },
    });

    const created = await app.inject({
      method: 'POST',
      url: '/projects',
      headers,
      payload: { name: 'Counted Project', description: 'counts' },
    });
    expect(created.statusCode).toBe(201);
    const project = created.json() as { id: string };

    for (const task of [
      { title: 'Done work', status: 'DONE', assigneeId: avaId },
      { title: 'Open work', status: 'TODO', assigneeId: avaId },
      { title: 'Unassigned work', status: 'IN_PROGRESS' },
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: `/projects/${project.id}/tasks`,
        headers,
        payload: task,
      });
      expect(response.statusCode).toBe(201);
    }

    const hidden = await prisma.project.create({
      data: {
        name: 'Hidden Project',
        memberships: { create: { userId: marcusId } },
        tasks: {
          create: {
            title: 'Secret task',
            status: 'TODO',
            assigneeId: avaId,
          },
        },
      },
    });

    const listed = await app.inject({ method: 'GET', url: '/projects', headers });
    expect(listed.statusCode).toBe(200);
    const projects = listed.json() as Array<{
      id: string;
      taskCount: number;
      doneCount: number;
      memberCount: number;
    }>;
    const counted = projects.find((item) => item.id === project.id);
    expect(counted).toMatchObject({ taskCount: 3, doneCount: 1, memberCount: 1 });
    expect(projects.some((item) => item.id === hidden.id)).toBe(false);

    const missing = await app.inject({
      method: 'GET',
      url: `/projects/${hidden.id}`,
      headers,
    });
    expect(missing.statusCode).toBe(404);

    const dashboardResponse = await app.inject({ method: 'GET', url: '/dashboard', headers });
    expect(dashboardResponse.statusCode).toBe(200);
    const dashboard = dashboardResponse.json() as {
      totals: {
        projects: number;
        tasks: number;
        activeTasks: number;
        completedTasks: number;
        completionPercent: number;
      };
      tasksByStatus: { TODO: number; IN_PROGRESS: number; DONE: number };
      recentProjects: Array<{
        id: string;
        taskCount: number;
        members: Array<{ id: string; email: string }>;
      }>;
      assignedTasks: Array<{
        title: string;
        assigneeId: string | null;
        project: { id: string };
      }>;
    };

    const memberProjectIds = (
      await prisma.project.findMany({
        where: { memberships: { some: { userId: avaId } } },
        select: { id: true },
      })
    ).map((item) => item.id);

    expect(dashboard.totals.projects).toBe(memberProjectIds.length);
    expect(dashboard.totals.tasks).toBe(
      dashboard.tasksByStatus.TODO +
        dashboard.tasksByStatus.IN_PROGRESS +
        dashboard.tasksByStatus.DONE,
    );
    expect(dashboard.totals.activeTasks).toBe(
      dashboard.tasksByStatus.TODO + dashboard.tasksByStatus.IN_PROGRESS,
    );
    expect(dashboard.totals.completedTasks).toBe(dashboard.tasksByStatus.DONE);
    expect(dashboard.totals.completionPercent).toBe(
      dashboard.totals.tasks === 0
        ? 0
        : Math.round((dashboard.totals.completedTasks / dashboard.totals.tasks) * 100),
    );
    expect(dashboard.recentProjects.length).toBeLessThanOrEqual(5);
    expect(dashboard.assignedTasks.length).toBeLessThanOrEqual(8);
    expect(dashboard.recentProjects.some((item) => item.id === hidden.id)).toBe(false);
    expect(dashboard.assignedTasks.some((task) => task.title === 'Secret task')).toBe(false);
    expect(
      dashboard.assignedTasks.some(
        (task) => task.title === 'Done work' && task.project.id === project.id,
      ),
    ).toBe(true);

    for (const recent of dashboard.recentProjects) {
      expect(memberProjectIds).toContain(recent.id);
      expect(recent.members.length).toBeLessThanOrEqual(4);
    }
    for (const task of dashboard.assignedTasks) {
      expect(task.assigneeId).toBe(avaId);
      expect(memberProjectIds).toContain(task.project.id);
    }

    const recentCounted = dashboard.recentProjects.find((item) => item.id === project.id);
    expect(recentCounted?.taskCount).toBe(3);
    expect(recentCounted?.members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: avaId, email: 'ava.chen@devlab.local' }),
      ]),
    );

    const stats = await app.inject({ method: 'GET', url: '/admin/stats', headers });
    expect(stats.statusCode).toBe(200);
    expect(stats.json()).toMatchObject({
      totals: {
        memberships: expect.any(Number),
      },
    });
    expect(
      (stats.json() as { totals: { memberships: number } }).totals.memberships,
    ).toBeGreaterThan(0);
  });
});
