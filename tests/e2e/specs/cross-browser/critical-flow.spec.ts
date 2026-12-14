import { test, expect, SEED_USERS } from '../../fixtures';

test.describe('Cross-browser critical flow @cross-browser', () => {
  test('loads projects and creates one through the UI', async ({ asUser, namespace }) => {
    const name = `XB Project ${namespace}`;
    const { page } = await asUser(SEED_USERS.ava.id);

    await page.goto('/projects');
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('link', { name: name })).toBeVisible();


    await page.reload();
    await expect(page.getByRole('link', { name: name })).toBeVisible();
  });
});

