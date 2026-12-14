import type { Page } from '@playwright/test';

export class AdminPage {
  constructor(private readonly page: Page) {}

  async gotoDashboard() {
    await this.page.goto('/');
    await this.page.getByRole('heading', { name: /dashboard/i }).waitFor();
  }

  async gotoUsers() {
    await this.page.goto('/users');
    await this.page.getByRole('heading', { name: /users/i }).waitFor();
  }

  async gotoProjects() {
    await this.page.goto('/projects');
    await this.page.getByRole('heading', { name: /projects/i }).waitFor();
  }

  async gotoTasks() {
    await this.page.goto('/tasks');
    await this.page.getByRole('heading', { name: /tasks/i }).waitFor();
  }
}
