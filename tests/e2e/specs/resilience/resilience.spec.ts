import { test, expect, SEED_USERS } from '../../fixtures';
import { ProjectsPage } from '../../pages/projects.page';

test.describe('Resilience / fault injection', () => {
  test('invalid create form surfaces validation feedback', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await projects.openCreateDialog();
    await projects.fillCreateForm('x'.repeat(200));
    await projects.submitCreate();
    await expect(page.getByText(/at most|too long|120/i)).toBeVisible();
  });

  test('fault-injection: simulated API 500 during project list', async ({ asUser, env }) => {
    const { page } = await asUser(SEED_USERS.ava.id);

    await page.route(`${env.API_URL}/projects`, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Injected failure' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/projects');
    // App may show empty/error/skeleton; assert it does not crash the document.
    await expect(page.locator('body')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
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

    // Dialog may remain open or error; project must not appear after reload.
    await page.unroute(`${env.API_URL}/projects`);
    await page.goto('/projects');
    await expect(page.getByRole('link', { name: `Abort ${namespace}` })).toHaveCount(0);
  });
});
