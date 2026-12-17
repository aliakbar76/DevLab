import { test, expect, SEED_USERS } from '../../fixtures';
import { projectSchema, taskSchema, DEMO_USER_HEADER } from '@devlab/contracts';
// DEMO_USER_HEADER is retained only to prove spoofing no longer authenticates.

test.describe('API E2E — projects and tasks', () => {
  test('creates, lists, gets, updates, and deletes a project', async ({ apiAs, namespace }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const name = `API Project ${namespace}`;

    const created = await api.post('/projects', {
      data: { name, description: 'API create' },
    });
    expect(created.status()).toBe(201);
    const project = projectSchema.parse(await created.json());

    const listed = await api.get('/projects');
    expect(listed.status()).toBe(200);
    const list = await listed.json();
    expect(list.some((p: { id: string }) => p.id === project.id)).toBe(true);

    const got = await api.get(`/projects/${project.id}`);
    expect(got.status()).toBe(200);
    projectSchema.parse(await got.json());

    const updated = await api.patch(`/projects/${project.id}`, {
      data: { name: `${name} Updated` },
    });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).name).toBe(`${name} Updated`);

    const deleted = await api.delete(`/projects/${project.id}`);
    expect(deleted.status()).toBe(200);
    expect(await deleted.json()).toMatchObject({ id: project.id, deleted: true });

    const missing = await api.get(`/projects/${project.id}`);
    expect(missing.status()).toBe(404);
  });

  test('creates, lists, gets, updates, and deletes a task', async ({ apiAs, namespace }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const projectRes = await api.post('/projects', {
      data: { name: `Task Host ${namespace}` },
    });
    const project = projectSchema.parse(await projectRes.json());

    const created = await api.post(`/projects/${project.id}/tasks`, {
      data: { title: `API Task ${namespace}`, status: 'TODO' },
    });
    expect(created.status()).toBe(201);
    const task = taskSchema.parse(await created.json());

    const listed = await api.get(`/projects/${project.id}/tasks`);
    expect(listed.status()).toBe(200);
    expect((await listed.json()).some((t: { id: string }) => t.id === task.id)).toBe(true);

    const got = await api.get(`/tasks/${task.id}`);
    expect(got.status()).toBe(200);
    taskSchema.parse(await got.json());

    const updated = await api.patch(`/tasks/${task.id}`, {
      data: { status: 'DONE' },
    });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).status).toBe('DONE');

    const deleted = await api.delete(`/tasks/${task.id}`);
    expect(deleted.status()).toBe(200);

    const missing = await api.get(`/tasks/${task.id}`);
    expect(missing.status()).toBe(404);

    await api.delete(`/projects/${project.id}`);
  });

  test('rejects invalid project payload', async ({ apiAs }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const response = await api.post('/projects', { data: { name: '' } });
    expect(response.status()).toBe(400);
  });

  test('rejects invalid task payload', async ({ apiAs, namespace }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const projectRes = await api.post('/projects', {
      data: { name: `Invalid Task Host ${namespace}` },
    });
    const project = await projectRes.json();
    const response = await api.post(`/projects/${project.id}/tasks`, {
      data: { title: '' },
    });
    expect(response.status()).toBe(400);
    await api.delete(`/projects/${project.id}`);
  });

  test('rejects missing access token with 401', async ({ request, env }) => {
    const response = await request.get(`${env.API_URL}/projects`);
    expect(response.status()).toBe(401);
  });

  test('ignores spoofed demo identity header without a bearer token', async ({ request, env }) => {
    const response = await request.get(`${env.API_URL}/projects`, {
      headers: { [DEMO_USER_HEADER]: SEED_USERS.ava.id },
    });
    expect(response.status()).toBe(401);
  });

  test('returns 404 for nonexistent project id for a valid member user', async ({ apiAs }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const response = await api.get('/projects/clseedproj000000000009999');
    expect(response.status()).toBe(404);
  });

  test('rejected update does not mutate project', async ({ apiAs, namespace }) => {
    const api = await apiAs(SEED_USERS.ava.id);
    const created = await api.post('/projects', {
      data: { name: `Immutable ${namespace}`, description: 'keep' },
    });
    const project = await created.json();

    const rejected = await api.patch(`/projects/${project.id}`, {
      data: { name: '' },
    });
    expect(rejected.status()).toBe(400);

    const got = await api.get(`/projects/${project.id}`);
    expect((await got.json()).name).toBe(`Immutable ${namespace}`);
    await api.delete(`/projects/${project.id}`);
  });

  test('production configuration refuses invalid JWT secrets at boot', async () => {
    const { spawnSync } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const scriptPath = path.resolve(here, '../../scripts/assert-prod-demo-rejected.ts');
    const result = spawnSync('pnpm', ['exec', 'tsx', scriptPath], {
      cwd: path.resolve(here, '../..'),
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    expect(result.status, output).toBe(0);
    expect(output).toContain('REJECTED_AS_EXPECTED');
  });
});



