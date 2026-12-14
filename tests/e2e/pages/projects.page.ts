import type { Page } from '@playwright/test';

export class ProjectsPage {
  constructor(private readonly page: Page) {}

  async goto() {
    await this.page.goto('/projects');
    await this.page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
  }

  async openCreateDialog() {
    // Header and empty-state both expose "New project".
    await this.page.getByRole('button', { name: 'New project' }).first().click();
    await this.page.getByRole('heading', { name: 'Create project' }).waitFor();
  }

  async fillCreateForm(name: string, description?: string) {
    await this.page.getByLabel('Name').fill(name);
    if (description != null) {
      await this.page.getByLabel('Description').fill(description);
    }
  }

  async submitCreate() {
    await this.page.getByRole('button', { name: 'Create project' }).click();
  }

  projectLink(name: string) {
    return this.page.getByRole('link', { name: new RegExp(name) });
  }

  emptyState() {
    return this.page.getByText('No projects yet');
  }
}
