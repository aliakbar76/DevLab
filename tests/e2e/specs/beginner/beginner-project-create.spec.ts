import { test, expect, SEED_USERS } from '../../fixtures';

/**
 * Beginner-friendly E2E example for the educational recording.
 * Intentionally simple: open Projects → create → see it in the list.
 */
test('beginner: create a project through the UI', async ({ asUser, namespace }) => {
  const projectName = `Beginner Project ${namespace}`;
  const { page } = await asUser(SEED_USERS.ava.id);

  await test.step('Open the projects page', async () => {
    await page.goto('/projects');
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  });

  await test.step('Create a project', async () => {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill(projectName);
    await page.getByLabel('Description').fill('Created by the beginner E2E example');
    await page.getByRole('button', { name: 'Create project' }).click();
  });

  await test.step('See the new project in the list', async () => {
    await expect(page.getByRole('link', { name: projectName })).toBeVisible();
  });
});
