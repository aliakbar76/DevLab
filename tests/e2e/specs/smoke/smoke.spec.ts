import { test, expect, SEED_USERS } from '../../fixtures';
import { SEED_PROJECTS } from '../../config/constants';
import { createIdentityContext } from '../../fixtures/identity.fixture';
import { createApiContext } from '../../fixtures/api.fixture';

test.describe('Smoke @smoke @prod-smoke', () => {
  test('web application loads without unexpected error UI', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/unexpected application error/i)).toHaveCount(0);
  });

  test('admin application loads dashboard for admin user', async ({ browser, env }) => {
    const { context, page } = await createIdentityContext(browser, {
      userId: SEED_USERS.ava.id,
      baseURL: env.ADMIN_URL,
      apiURL: env.API_URL,
    });
    try {
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
      await expect(page.getByText(/restricted to designated administrators/i)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('API readiness endpoint responds with ok and reaches PostgreSQL', async ({
    request,
    env,
  }) => {
    const response = await request.get(`${env.API_URL}/health`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test('seeded project data is available through the API', async ({ env }) => {
    const api = await createApiContext({
      baseURL: env.API_URL,
      userId: SEED_USERS.ava.id,
    });
    try {
      const response = await api.get('/projects');
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.some((p: { name: string }) => p.name === SEED_PROJECTS.platform.name)).toBe(true);
    } finally {
      await api.dispose();
    }
  });

  test('web application communicates with the real API', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/projects');
    await expect(page.getByRole('link', { name: SEED_PROJECTS.platform.name })).toBeVisible();
  });

  test('essential navigation works on web', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/');
    await page.getByRole('link', { name: 'Projects' }).click();
    await expect(page).toHaveURL(/\/projects/);
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
  });
});
