import { test, expect, SEED_USERS } from '../../fixtures';
import { SEED_PROJECTS } from '../../config/constants';
import { projectSchema } from '@devlab/contracts';

/**
 * Membership authorization matrix (demo identity ≠ production auth).
 *
 * | Endpoint | Member | Non-member | Notes |
 * |----------|--------|------------|-------|
 * | GET /projects | own memberships only | — | list must not leak |
 * | GET /projects/:id | 200 | 404 Project not found | hide existence |
 * | PATCH /projects/:id | 200 | 404 | no mutation |
 * | DELETE /projects/:id | 200 | 404 | no mutation |
 * | GET /projects/:id/tasks | 200 | 404 | |
 * | POST /projects/:id/tasks | 201 | 404 | |
 * | GET/PATCH/DELETE /tasks/:id | member of task project | 404 | |
 *
 * Admin API is intentionally membership-unscoped in the educational baseline.
 */
test.describe('Membership isolation @authorization', () => {
  test('member can access own project; non-member gets 404', async ({ apiAs }) => {
    const member = await apiAs(SEED_USERS.ava.id);
    const outsider = await apiAs(SEED_USERS.noah.id);

    const ok = await member.get(`/projects/${SEED_PROJECTS.platform.id}`);
    expect(ok.status()).toBe(200);
    projectSchema.parse(await ok.json());

    const denied = await outsider.get(`/projects/${SEED_PROJECTS.platform.id}`);
    expect(denied.status()).toBe(404);
    expect(await denied.text()).toMatch(/Project not found/i);
  });

  test('project list does not leak unauthorized projects', async ({ apiAs }) => {
    const elena = await apiAs(SEED_USERS.elena.id);
    const response = await elena.get('/projects');
    expect(response.status()).toBe(200);
    const projects = await response.json();
    const names = projects.map((p: { name: string }) => p.name);
    expect(names).toContain(SEED_PROJECTS.developerExperience.name);
    expect(names).not.toContain(SEED_PROJECTS.platform.name);
    expect(names).not.toContain(SEED_PROJECTS.collaboration.name);
  });

  test('non-member cannot update another project and state is unchanged', async ({
    apiAs,
  }) => {
    const member = await apiAs(SEED_USERS.ava.id);
    const outsider = await apiAs(SEED_USERS.noah.id);
    const before = await (await member.get(`/projects/${SEED_PROJECTS.platform.id}`)).json();

    const denied = await outsider.patch(`/projects/${SEED_PROJECTS.platform.id}`, {
      data: { name: 'Hacked Name' },
    });
    expect(denied.status()).toBe(404);

    const after = await (await member.get(`/projects/${SEED_PROJECTS.platform.id}`)).json();
    expect(after.name).toBe(before.name);
  });

  test('non-member cannot delete another project', async ({ apiAs }) => {
    const outsider = await apiAs(SEED_USERS.noah.id);
    const member = await apiAs(SEED_USERS.ava.id);

    const denied = await outsider.delete(`/projects/${SEED_PROJECTS.platform.id}`);
    expect(denied.status()).toBe(404);

    const stillThere = await member.get(`/projects/${SEED_PROJECTS.platform.id}`);
    expect(stillThere.status()).toBe(200);
  });

  test('non-member cannot create tasks in a protected project', async ({ apiAs }) => {
    const outsider = await apiAs(SEED_USERS.noah.id);
    const denied = await outsider.post(`/projects/${SEED_PROJECTS.platform.id}/tasks`, {
      data: { title: 'Unauthorized task', status: 'TODO' },
    });
    expect(denied.status()).toBe(404);
  });

  test('non-member cannot list or fetch protected tasks', async ({ apiAs }) => {
    const member = await apiAs(SEED_USERS.ava.id);
    const outsider = await apiAs(SEED_USERS.noah.id);

    const tasksRes = await member.get(`/projects/${SEED_PROJECTS.platform.id}/tasks`);
    expect(tasksRes.status()).toBe(200);
    const tasks = await tasksRes.json();
    expect(tasks.length).toBeGreaterThan(0);
    const taskId = tasks[0].id as string;

    const deniedList = await outsider.get(`/projects/${SEED_PROJECTS.platform.id}/tasks`);
    expect(deniedList.status()).toBe(404);

    const deniedGet = await outsider.get(`/tasks/${taskId}`);
    expect(deniedGet.status()).toBe(404);
  });

  test('non-member cannot update or delete protected tasks', async ({ apiAs }) => {
    const member = await apiAs(SEED_USERS.ava.id);
    const outsider = await apiAs(SEED_USERS.noah.id);
    const tasks = await (await member.get(`/projects/${SEED_PROJECTS.platform.id}/tasks`)).json();
    const task = tasks[0];

    const deniedPatch = await outsider.patch(`/tasks/${task.id}`, {
      data: { status: 'DONE' },
    });
    expect(deniedPatch.status()).toBe(404);

    const deniedDelete = await outsider.delete(`/tasks/${task.id}`);
    expect(deniedDelete.status()).toBe(404);

    const still = await member.get(`/tasks/${task.id}`);
    expect(still.status()).toBe(200);
    expect((await still.json()).status).toBe(task.status);
  });

  test('cross-project task access is rejected for non-members', async ({
    apiAs,
    db,
    factories,
    namespace,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const stranger = await factories.createUser(db.prisma, db.owned, namespace, 'stranger');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
    });

    const strangerApi = await apiAs(stranger.id);
    expect((await strangerApi.get(`/tasks/${task.id}`)).status()).toBe(404);
    expect(
      (await strangerApi.patch(`/tasks/${task.id}`, { data: { title: 'x' } })).status(),
    ).toBe(404);
  });

  test('web UI shows not-found for non-member project navigation', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.noah.id);
    await page.goto(`/projects/${SEED_PROJECTS.platform.id}`);
    await expect(page.getByText(/Project not found for this demo user/i)).toBeVisible();
  });
});
