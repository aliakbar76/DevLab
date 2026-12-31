import { test, expect } from '../../fixtures';
import { SEED_USERS } from '../../config/constants';
import { createIdentityContext } from '../../fixtures/identity.fixture';
import { LOCALE_COOKIE } from '../../config/constants';

test.describe('Admin localization @admin', () => {
  test('English admin dashboard keeps stable labels', async ({ browser, env }) => {
    const { context, page } = await createIdentityContext(browser, {
      userId: SEED_USERS.ava.id,
      baseURL: env.ADMIN_URL,
      apiURL: env.API_URL,
    });
    try {
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Users' })).toBeVisible();
      await expect(page.getByText(/restricted to designated administrators/i)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('Persian admin dashboard uses RTL', async ({ browser, env }) => {
    const origin = new URL(env.ADMIN_URL).origin;
    const context = await browser.newContext({ baseURL: env.ADMIN_URL });
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'fa', url: origin }]);
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('ava.chen');
      await page
        .locator('#auth-password')
        .fill(process.env.DEV_SEED_PASSWORD ?? 'DevlabSeedPass1!');
      await page.getByRole('button', { name: /ورود|sign in/i }).click();
      await expect(page.getByRole('heading', { name: 'داشبورد' })).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { name: 'داشبورد' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'کاربران' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
