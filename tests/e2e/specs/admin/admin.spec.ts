import { test, expect } from '../../fixtures';
import { SEED_PROJECTS, SEED_USERS } from '../../config/constants';
import { createIdentityContext } from '../../fixtures/identity.fixture';
import { AdminPage } from '../../pages/admin.page';

test.describe('Admin application', () => {
  test('dashboard renders totals from the real API', async ({ browser, env }) => {
    const { context, page } = await createIdentityContext(browser, {
      userId: SEED_USERS.ava.id,
      baseURL: env.ADMIN_URL,
      apiURL: env.API_URL,
    });
    try {
      const admin = new AdminPage(page);
      await admin.gotoDashboard();
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
      await expect(page.locator('p', { hasText: /^Users$/ })).toBeVisible();
      await expect(page.locator('p', { hasText: /^Projects$/ })).toBeVisible();
      await expect(page.locator('p', { hasText: /^Tasks$/ })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('users page lists seeded users', async ({ browser, env }) => {
    const { context, page } = await createIdentityContext(browser, {
      userId: SEED_USERS.ava.id,
      baseURL: env.ADMIN_URL,
      apiURL: env.API_URL,
    });
    try {
      const admin = new AdminPage(page);
      await admin.gotoUsers();
      await expect(page.getByText(SEED_USERS.ava.name)).toBeVisible();
      await expect(page.getByText(SEED_USERS.elena.name)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('projects page lists seeded projects', async ({ browser, env }) => {
    const { context, page } = await createIdentityContext(browser, {
      userId: SEED_USERS.ava.id,
      baseURL: env.ADMIN_URL,
      apiURL: env.API_URL,
    });
    try {
      const admin = new AdminPage(page);
      await admin.gotoProjects();
      await expect(page.getByText(SEED_PROJECTS.platform.name)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('non-admin users cannot open the admin dashboard', async ({ browser, env }) => {
    const origin = new URL(env.ADMIN_URL).origin;
    const context = await browser.newContext({ baseURL: env.ADMIN_URL });
    await context.addCookies([{ name: 'devlab.locale', value: 'en', url: origin }]);
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('elena.brooks');
      await page
        .locator('#auth-password')
        .fill(process.env.DEV_SEED_PASSWORD ?? 'DevlabSeedPass1!');
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/login/);
      await expect(page.getByText(/admin access required/i)).toBeVisible();
    } finally {
      await context.close();
    }
  });
});

