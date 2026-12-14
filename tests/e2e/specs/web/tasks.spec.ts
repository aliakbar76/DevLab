import { test, expect } from '../../fixtures';
import { TasksPage } from '../../pages/tasks.page';

test.describe('Web task management', () => {
  test('views tasks inside a project', async ({ asUser, db, factories, namespace }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
      title: `Visible Task ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    const tasks = new TasksPage(page);
    await tasks.goto(project.id);
    await expect(tasks.taskTitle(task.title)).toBeVisible();
  });

  test('creates a task through the UI and persists after refresh', async ({
    asUser,
    db,
    factories,
    namespace,
    apiAs,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const title = `UI Task ${namespace}`;

    const { page } = await asUser(owner.id);
    const tasks = new TasksPage(page);
    await tasks.goto(project.id);
    await tasks.openCreateDialog();
    await tasks.fillCreateForm(title, 'Created in browser');
    await tasks.submitCreate();
    await expect(tasks.taskTitle(title)).toBeVisible();

    await page.reload();
    await expect(tasks.taskTitle(title)).toBeVisible();

    const api = await apiAs(owner.id);
    const response = await api.get(`/projects/${project.id}/tasks`);
    const body = await response.json();
    expect(body.some((t: { title: string }) => t.title === title)).toBe(true);
  });

  test('updates task status through the UI', async ({ asUser, db, factories, namespace }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
      title: `Status Task ${namespace}`,
      status: 'TODO',
    });

    const { page } = await asUser(owner.id);
    await page.goto(`/projects/${project.id}/tasks`);
    const row = page.locator('.rounded-xl.border', {
      has: page.getByRole('heading', { name: task.title }),
    });
    await expect(row).toBeVisible();
    await row.getByRole('combobox').first().click();
    await page.getByRole('option', { name: 'IN PROGRESS' }).click();
    await expect(row.getByText('In progress', { exact: true })).toBeVisible();

    await page.reload();
    const reloaded = page.locator('.rounded-xl.border', {
      has: page.getByRole('heading', { name: task.title }),
    });
    await expect(reloaded.getByText('In progress', { exact: true })).toBeVisible();
  });

  test('assigns and unassigns a task', async ({ asUser, db, factories, namespace }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
      title: `Assignee Task ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    await page.goto(`/projects/${project.id}/tasks`);
    const row = page.locator('.rounded-xl.border', {
      has: page.getByRole('heading', { name: task.title }),
    });
    await expect(row).toBeVisible();
    const assigneeSelect = row.getByRole('combobox').nth(1);
    await assigneeSelect.click();
    await page.getByRole('option', { name: owner.name }).click();
    await expect(row.getByText(`Assignee: ${owner.name}`)).toBeVisible();

    await assigneeSelect.click();
    await page.getByRole('option', { name: 'Unassigned' }).click();
    await expect(row.getByText('Assignee: Unassigned')).toBeVisible();
  });

  test('deletes a task and verifies after refresh', async ({
    asUser,
    db,
    factories,
    namespace,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const project = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
    });
    const task = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: project.id,
      title: `Delete Task ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    const tasks = new TasksPage(page);
    await tasks.goto(project.id);
    await tasks.deleteTask(task.title);
    await expect(tasks.taskTitle(task.title)).toHaveCount(0);
    await page.reload();
    await expect(tasks.taskTitle(task.title)).toHaveCount(0);
  });

  test('keeps tasks associated with the correct project', async ({
    asUser,
    db,
    factories,
    namespace,
  }) => {
    const owner = await factories.createUser(db.prisma, db.owned, namespace, 'owner');
    const projectA = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
      name: `Project A ${namespace}`,
    });
    const projectB = await factories.createProject(db.prisma, db.owned, namespace, {
      ownerId: owner.id,
      name: `Project B ${namespace}`,
    });
    const taskA = await factories.createTask(db.prisma, db.owned, namespace, {
      projectId: projectA.id,
      title: `Only A ${namespace}`,
    });

    const { page } = await asUser(owner.id);
    const tasks = new TasksPage(page);
    await tasks.goto(projectB.id);
    await expect(tasks.taskTitle(taskA.title)).toHaveCount(0);
    await tasks.goto(projectA.id);
    await expect(tasks.taskTitle(taskA.title)).toBeVisible();
  });
});
