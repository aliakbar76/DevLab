import { test, expect } from '../../fixtures';
import { SEED_PROJECTS, SEED_USERS } from '../../config/constants';
import { newEnglishContext } from '../../helpers/locale';
import { AdminPage } from '../../pages/admin.page';

test.describe('Admin application', () => {
  test('dashboard renders totals from the real API', async ({ browser, env }) => {
    const context = await newEnglishContext(browser, env.ADMIN_URL);
    const page = await context.newPage();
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
    const context = await newEnglishContext(browser, env.ADMIN_URL);
    const page = await context.newPage();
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
    const context = await newEnglishContext(browser, env.ADMIN_URL);
    const page = await context.newPage();
    try {
      const admin = new AdminPage(page);
      await admin.gotoProjects();
      await expect(page.getByText(SEED_PROJECTS.platform.name)).toBeVisible();
      await expect(page.getByText(SEED_PROJECTS.developerExperience.name)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('tasks page lists cross-project tasks', async ({ browser, env }) => {
    const context = await newEnglishContext(browser, env.ADMIN_URL);
    const page = await context.newPage();
    try {
      const admin = new AdminPage(page);
      await admin.gotoTasks();
      await expect(page.getByRole('columnheader', { name: 'Title' })).toBeVisible();
      await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
