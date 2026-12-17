import { createHash } from 'node:crypto';
import type { Browser } from '@playwright/test';
import { test, expect, SEED_USERS } from '../../fixtures';
import { LOCALE_COOKIE } from '../../config/constants';
import { E2E_USER_PASSWORD } from '../../factories/user.factory';

/** UK mobiles: +44 7xxxxxxxxx (10-digit national number). */
function uniqueE164Mobile(namespace: string, label: string): string {
  const digest = createHash('sha1').update(`${namespace}:${label}`).digest('hex');
  const numeric = BigInt(`0x${digest.slice(0, 8)}`) % 100_000_000n;
  return `+4479${numeric.toString().padStart(8, '0')}`;
}

async function openEnglishPage(browser: Browser, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const context = await browser.newContext({ baseURL });
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: origin }]);
  const page = await context.newPage();
  return { context, page };
}

test.describe('Web authentication @web', () => {
  test('renders login form and validates required fields', async ({ browser, env }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page.locator('#auth-identifier')).toBeVisible();
      await expect(page.getByText(/invalid|required|at least|string must/i).first()).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('logs in with username and rejects bad password', async ({ browser, env }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('ava.chen');
      await page.locator('#auth-password').fill('definitely-wrong');
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page.getByText(/invalid username\/email or password/i)).toBeVisible();

      await page.locator('#auth-password').fill(E2E_USER_PASSWORD);
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('registers a new user and redirects to login', async ({ browser, env, namespace }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    const username = `reg${namespace}`.replace(/[^a-z0-9]/gi, '').slice(0, 16).toLowerCase();
    const mobile = uniqueE164Mobile(namespace, 'register-web');
    try {
      await page.goto('/register');
      await page.locator('#register-name').fill('Registered User');
      await page.locator('#register-username').fill(username);
      await page.locator('#register-email').fill(`${username}@e2e.devlab.local`);
      await page.locator('#register-mobile').fill(mobile);
      await page.locator('#register-password').fill('RegisterPass1!');
      await page.locator('#register-confirm').fill('RegisterPass1!');
      await page.getByRole('button', { name: /create account/i }).click();
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await context.close();
    }
  });

  test('protects routes and clears private data on logout', async ({ asUser }) => {
    const { page, context } = await asUser(SEED_USERS.ava.id);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const storage = await page.evaluate(() => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
    }));
    expect(JSON.stringify(storage)).not.toMatch(/accessToken|Bearer/);

    await page.getByRole('button', { name: /log out/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/projects');
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });
});
