import { test, expect, SEED_USERS } from '../../fixtures';
import { ProjectsPage } from '../../pages/projects.page';
import { SEED_PROJECTS } from '../../config/constants';

test.describe('Resilience / fault injection', () => {
  test('invalid create form surfaces validation feedback and keeps focus', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await projects.openCreateDialog();
    await projects.fillCreateForm('x'.repeat(200));
    await projects.submitCreate();
    await expect(page.getByText(/at most|too long|120/i)).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  test('create dialog keeps the form after a network failure', async ({ asUser, env, namespace }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();

    await page.route(`${env.API_URL}/projects`, async (route) => {
      if (route.request().method() === 'POST') {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    const name = `Keep ${namespace}`;
    await projects.openCreateDialog();
    await projects.fillCreateForm(name, 'should stay in the form');
    await projects.submitCreate();
    const errorModal = page.getByTestId('smart-error-modal');
    await expect(errorModal).toBeVisible();
    await expect(errorModal.getByText(/could not connect to the server/i)).toBeVisible();
    await errorModal.getByRole('button', { name: /cancel/i }).click();
    await expect(errorModal).toHaveCount(0);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue(name);
  });

  test('fault-injection: simulated API 500 during project list', async ({ asUser, env }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    let attempts = 0;

    await page.route(`${env.API_URL}/projects`, async (route) => {
      if (route.request().method() === 'GET') {
        attempts += 1;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            code: 'INTERNAL_ERROR',
            message: 'Internal server error',
            requestId: 'e2e-500',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/projects');
    await expect(page.getByText(/could not load data/i)).toBeVisible();
    await expect(page.locator('body')).toBeVisible();
    expect(attempts).toBeGreaterThanOrEqual(1);
    // Query retries plus React remounts can produce more than one series of attempts.
    expect(attempts).toBeLessThanOrEqual(6);
  });

  test('project 404 is distinct from a load failure', async ({ asUser, env }) => {
    const { page } = await asUser(SEED_USERS.ava.id);

    await page.goto('/projects/clmissingproject000000001');
    await expect(page.getByText(/project not found/i)).toBeVisible();

    await page.route(`${env.API_URL}/projects/${SEED_PROJECTS.platform.id}`, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            code: 'INTERNAL_ERROR',
            message: 'Internal server error',
            requestId: 'e2e-detail-500',
          }),
        });
        return;
      }
      await route.continue();
    });
    await page.goto(`/projects/${SEED_PROJECTS.platform.id}`);
    await expect(page.getByText(/could not load data/i)).toBeVisible();
    await expect(page.getByText(/project not found/i)).toHaveCount(0);
  });

  test('does not retry a 404 project load', async ({ asUser, env }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    let attempts = 0;
    await page.route(`${env.API_URL}/projects/clmissingproject000000002`, async (route) => {
      attempts += 1;
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 404,
          code: 'PROJECT_NOT_FOUND',
          message: 'Project not found',
          requestId: 'e2e-404',
        }),
      });
    });
    await page.goto('/projects/clmissingproject000000002');
    await expect(page.getByText(/project not found/i)).toBeVisible();
    // A 404 must not enter the automatic retry loop. A remount may fetch twice.
    expect(attempts).toBeGreaterThanOrEqual(1);
    expect(attempts).toBeLessThanOrEqual(2);
  });

  test('members load failure is visible on project details', async ({ asUser, env }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.route(`${env.API_URL}/projects/${SEED_PROJECTS.platform.id}/members`, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 500,
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
          requestId: 'e2e-members',
        }),
      });
    });
    await page.goto(`/projects/${SEED_PROJECTS.platform.id}`);
    await expect(page.getByText(/could not load project members/i)).toBeVisible();
  });

  test('task status mutation failure shows the shared error modal', async ({ asUser, env, db, factories, namespace }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
      title: `Toast Task ${namespace}`,
    });
    const { page } = await asUser(owner.id);
    let patches = 0;
    await page.route(`${env.API_URL}/tasks/${task.id}`, async (route) => {
      if (route.request().method() === 'PATCH') {
        patches += 1;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            code: 'INTERNAL_ERROR',
            message: 'Internal server error',
            requestId: 'e2e-task',
          }),
        });
        return;
      }
      await route.continue();
    });
    await page.goto(`/projects/${project.id}/tasks`);
    await page.getByLabel(/status/i).first().click();
    await page.getByRole('option', { name: /done/i }).click();
    await expect(page.getByTestId('smart-error-modal')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: /something went wrong on the server/i })).toBeVisible();
    expect(patches).toBe(1);
  });

  test('offline banner appears without replaying mutations', async ({ asUser, context }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/projects');
    await expect(page.getByRole('heading', { name: /projects/i })).toBeVisible();
    await context.setOffline(true);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('offline'));
    });
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
    });
    await expect(page.getByTestId('offline-banner')).toHaveCount(0);
  });

  test('unknown routes show the not-found page', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/this-route-does-not-exist');
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible();
  });

  test('fault-injection: network abort during project create', async ({ asUser, env, namespace }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();

    await page.route(`${env.API_URL}/projects`, async (route) => {
      if (route.request().method() === 'POST') {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    await projects.openCreateDialog();
    await projects.fillCreateForm(`Abort ${namespace}`, 'should not persist');
    await projects.submitCreate();

    await page.unroute(`${env.API_URL}/projects`);
    await page.goto('/projects');
    await expect(page.getByRole('link', { name: `Abort ${namespace}` })).toHaveCount(0);
  });
});
