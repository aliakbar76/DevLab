import type { Page } from '@playwright/test';

export class ProjectDetailsPage {
  constructor(private readonly page: Page) {}

  async goto(projectId: string) {
    await this.page.goto(`/projects/${projectId}`);
  }

  nameInput() {
    return this.page.getByLabel('Name');
  }

  descriptionInput() {
    return this.page.getByLabel('Description');
  }

  async save() {
    await this.page.getByRole('button', { name: 'Save changes' }).click();
  }

  async deleteAndConfirm() {
    await this.page.getByRole('button', { name: /delete/i }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: /^delete$/i }).click();
  }

  async deleteAndCancel() {
    await this.page.getByRole('button', { name: /delete/i }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: /^cancel$/i }).click();
  }

  tasksLink() {
    return this.page.getByRole('link', { name: /tasks/i });
  }
}
