import type { Page } from '@playwright/test';

export class TasksPage {
  constructor(private readonly page: Page) {}

  async goto(projectId: string) {
    await this.page.goto(`/projects/${projectId}/tasks`);
    await this.page.getByRole('heading', { level: 1 }).waitFor();
  }

  async openCreateDialog() {
    // Empty state and header both expose "New task"; the first control is enough.
    await this.page.getByRole('button', { name: /new task/i }).first().click();
  }

  async fillCreateForm(title: string, description?: string) {
    await this.page.getByLabel('Title').fill(title);
    if (description != null) {
      await this.page.getByLabel('Description').fill(description);
    }
  }

  async submitCreate() {
    await this.page.getByRole('button', { name: /create task/i }).click();
  }

  taskTitle(title: string) {
    return this.page.getByText(title, { exact: true });
  }

  async deleteTask(title: string) {
    const row = this.page.locator('div', { hasText: title }).first();
    await row.getByRole('button', { name: /delete/i }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: /^delete$/i }).click();
  }
}
