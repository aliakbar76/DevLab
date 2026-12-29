import type { Browser } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { LOCALE_COOKIE } from '../../config/constants';
import { E2E_USER_PASSWORD } from '../../factories/user.factory';

async function openEnglishPage(browser: Browser, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const context = await browser.newContext({ baseURL });
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: origin }]);
  const page = await context.newPage();
  return { context, page };
}

test.describe('Session persistence @web', () => {
  test('UI login persists across reload via refresh cookie', async ({ browser, env }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('marcus.reed');
      await page.locator('#auth-password').fill(E2E_USER_PASSWORD);
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/$/);

      const before = await page.evaluate(() => ({
        local: Object.keys(localStorage),
        sessionKeys: Object.keys(sessionStorage).filter((key) => !key.startsWith('__devlab')),
        documentCookie: document.cookie,
      }));
      expect(before.local.join(',')).not.toMatch(/token|refresh|jwt/i);
      expect(before.documentCookie).not.toContain('devlab_web_refresh');
      expect(before.documentCookie).not.toContain('devlab_admin_refresh');

      await page.reload();
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      await page.goto('/settings');
      await expect(page.getByText(/sessions/i).first()).toBeVisible();
      await expect(page.getByText(/this device/i)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('logout clears auth and blocks protected content', async ({ browser, env }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('sofia.alvarez');
      await page.locator('#auth-password').fill(E2E_USER_PASSWORD);
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/$/);

      await page.getByRole('button', { name: /log out/i }).click();
      await expect(page).toHaveURL(/\/login/);

      await page.goto('/projects');
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await context.close();
    }
  });
});
