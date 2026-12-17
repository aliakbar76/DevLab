import { test as base, expect } from '@playwright/test';
import type { APIRequestContext, BrowserContext, Page } from '@playwright/test';
import { loadE2eEnvironment } from '../config/environment';
import { SEED_USERS } from '../config/constants';
import { buildTestNamespace } from '../helpers/namespace';
import { createUser } from '../factories/user.factory';
import { createProject } from '../factories/project.factory';
import { createTask } from '../factories/task.factory';
import { createMembership } from '../factories/membership.factory';
import {
  createDatabaseFixture,
  disposeDatabaseFixture,
  type DatabaseFixture,
} from './database.fixture';
import { createIdentityContext } from './identity.fixture';
import { createApiContext } from './api.fixture';

type E2eFixtures = {
  env: ReturnType<typeof loadE2eEnvironment>;
  namespace: string;
  db: DatabaseFixture;
  apiAs: (userId: string) => Promise<APIRequestContext>;
  api: APIRequestContext;
  asUser: (userId: string) => Promise<{ context: BrowserContext; page: Page }>;
  factories: {
    createUser: typeof createUser;
    createProject: typeof createProject;
    createTask: typeof createTask;
    createMembership: typeof createMembership;
  };
};

const env = loadE2eEnvironment();

/* Playwright requires object-destructuring for the first fixture argument. */
/* eslint-disable no-empty-pattern */
export const test = base.extend<E2eFixtures>({
  env: async ({}, use) => {
    await use(env);
  },

  namespace: async ({}, use, testInfo) => {
    const namespace = buildTestNamespace({
      runId: env.runId,
      projectName: testInfo.project.name,
      workerIndex: testInfo.parallelIndex,
      testId: testInfo.testId,
      retryIndex: testInfo.retry,
      repeatIndex: testInfo.repeatEachIndex,
    });
    await use(namespace);
  },

  db: async ({}, use) => {
    const fixture = await createDatabaseFixture(env.DATABASE_URL, env.E2E_ENV_MARKER);
    await use(fixture);
    await disposeDatabaseFixture(fixture, env.DATABASE_URL, env.E2E_ENV_MARKER);
  },

  apiAs: async ({}, use) => {
    const contexts: APIRequestContext[] = [];
    await use(async (userId: string) => {
      const ctx = await createApiContext({ baseURL: env.API_URL, userId });
      contexts.push(ctx);
      return ctx;
    });
    await Promise.all(contexts.map((ctx) => ctx.dispose()));
  },

  api: async ({ apiAs }, use) => {
    const ctx = await apiAs(SEED_USERS.ava.id);
    await use(ctx);
  },

  asUser: async ({ browser }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (userId: string) => {
      const { context, page } = await createIdentityContext(browser, {
        userId,
        baseURL: env.WEB_URL,
        apiURL: env.API_URL,
      });
      opened.push(context);
      return { context, page };
    });
    await Promise.all(opened.map((context) => context.close()));
  },

  factories: async ({}, use) => {
    await use({
      createUser,
      createProject,
      createTask,
      createMembership,
    });
  },
});
/* eslint-enable no-empty-pattern */

export { expect };
export { SEED_USERS };
