import { test, expect, SEED_USERS } from '../../fixtures';
import { SEED_PROJECTS } from '../../config/constants';
import { ProjectsPage } from '../../pages/projects.page';
import { ProjectDetailsPage } from '../../pages/project-details.page';
test.describe('Web project management', () => {
  test('views the membership-scoped project list', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await expect(projects.projectLink(SEED_PROJECTS.platform.name)).toBeVisible();
    await expect(projects.projectLink(SEED_PROJECTS.collaboration.name)).toBeVisible();
  });

  test('opens a project detail page', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await projects.projectLink(SEED_PROJECTS.platform.name).click();
    await expect(page.getByRole('heading', { name: SEED_PROJECTS.platform.name })).toBeVisible();
  });

  test('creates a project through the UI and persists after refresh', async ({
    asUser,
    namespace,
    apiAs,
  }) => {
    const name = `UI Create ${namespace}`;
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);

    await test.step('Create via UI', async () => {
      await projects.goto();
      await projects.openCreateDialog();
      await projects.fillCreateForm(name, 'Persistent project');
      await projects.submitCreate();
      await expect(projects.projectLink(name)).toBeVisible();
    });

    await test.step('Reload proves persistence (not only optimistic UI)', async () => {
      await page.reload();
      await expect(projects.projectLink(name)).toBeVisible();
    });

    await test.step('API cross-check', async () => {
      const api = await apiAs(SEED_USERS.ava.id);
      const response = await api.get('/projects');
      const body = await response.json();
      expect(body.some((p: { name: string }) => p.name === name)).toBe(true);
    });
  });

  test('edits project information and persists after refresh', async ({
    asUser,
    db,
    factories,
    namespace,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
      name: `Edit Me ${namespace}`,
    });
    const updatedName = `Edited ${namespace}`;

    const { page } = await asUser(owner.id);
    const details = new ProjectDetailsPage(page);
    await details.goto(project.id);
    await details.nameInput().fill(updatedName);
    await details.save();
    await expect(page.getByRole('heading', { name: updatedName })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: updatedName })).toBeVisible();
  });

  test('deletes a project through the UI and persists deletion', async ({
    asUser,
    db,
    factories,
    namespace,
    apiAs,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
      name: `Delete Me ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    const details = new ProjectDetailsPage(page);
    await details.goto(project.id);
    await details.deleteAndConfirm();
    await expect(page).toHaveURL(/\/projects/);
    await expect(page.getByRole('link', { name: project.name })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('link', { name: project.name })).toHaveCount(0);

    const api = await apiAs(owner.id);
    const response = await api.get(`/projects/${project.id}`);
    expect(response.status()).toBe(404);
  });

  test('cancels destructive project delete via native confirm', async ({
    asUser,
    db,
    factories,
    namespace,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
      name: `Keep Me ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    const details = new ProjectDetailsPage(page);
    await details.goto(project.id);
    await details.deleteAndCancel();
    await expect(page.getByRole('heading', { name: project.name })).toBeVisible();
  });

  test('shows required-field validation on create', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await projects.openCreateDialog();
    await projects.submitCreate();
    await expect(page.getByText(/required|at least|string must contain/i)).toBeVisible();
  });

  test('shows empty state for a user with no projects', async ({ asUser, db, factories, namespace }) => {
    const loner = await factories.createUser(db.prisma, db.owned, namespace, 'loner');
    const { page } = await asUser(loner.id);
    const projects = new ProjectsPage(page);
    await projects.goto();
    await expect(projects.emptyState()).toBeVisible();
  });
});
