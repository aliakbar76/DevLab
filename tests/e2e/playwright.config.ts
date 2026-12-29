import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { loadE2eEnvironment, applyE2eEnvToProcess, E2E_ROOT } from './config/environment';

const env = loadE2eEnvironment();
applyE2eEnvToProcess(env);

const evidenceLabel = process.env.E2E_EVIDENCE_LABEL;
const outputDir = evidenceLabel
  ? path.join(E2E_ROOT, 'evidence', evidenceLabel, 'test-results')
  : path.join(E2E_ROOT, 'test-results');
const htmlReportDir = evidenceLabel
  ? path.join(E2E_ROOT, 'evidence', evidenceLabel, 'playwright-report')
  : path.join(E2E_ROOT, 'playwright-report');

const isCi = Boolean(process.env.CI);
const orchestrated = process.env.E2E_ORCHESTRATED === '1';

/**
 * Playwright projects use non-overlapping testMatch globs.
 * Default `pnpm e2e` runs Chromium suites only (not cross-browser / prod-smoke).
 */
export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: env.E2E_WORKERS ?? (isCi ? 2 : undefined),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: htmlReportDir }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  // Orchestrator owns service lifecycle. Do not start a second stack here.
  webServer: orchestrated
    ? undefined
    : undefined,
  projects: [
    {
      name: 'smoke',
      testMatch: /specs\/smoke\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'beginner',
      testMatch: /specs\/beginner\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'web',
      testMatch: /specs\/web\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'admin',
      testMatch: /specs\/admin\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.ADMIN_URL },
    },
    {
      name: 'api',
      testMatch: /specs\/api\/.*\.spec\.ts/,
      use: { baseURL: env.API_URL },
    },
    {
      name: 'authorization',
      testMatch: /specs\/authorization\/.*\.spec\.ts/,
      use: { baseURL: env.API_URL },
    },
    {
      name: 'resilience',
      testMatch: /specs\/resilience\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'rate-limit',
      testMatch: /specs\/rate-limit\/.*\.spec\.ts/,
      fullyParallel: false,
      workers: 1,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'prod-smoke',
      testMatch: /specs\/smoke\/.*\.spec\.ts/,
      grep: /@prod-smoke/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'cross-browser-chromium',
      testMatch: /specs\/cross-browser\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: env.WEB_URL },
    },
    {
      name: 'cross-browser-firefox',
      testMatch: /specs\/cross-browser\/.*\.spec\.ts/,
      use: { ...devices['Desktop Firefox'], baseURL: env.WEB_URL },
    },
    {
      name: 'cross-browser-webkit',
      testMatch: /specs\/cross-browser\/.*\.spec\.ts/,
      use: { ...devices['Desktop Safari'], baseURL: env.WEB_URL },
    },
  ],
});
