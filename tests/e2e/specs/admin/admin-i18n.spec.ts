import { test, expect } from '../../fixtures';
import { newEnglishContext } from '../../helpers/locale';
import { LOCALE_COOKIE } from '../../config/constants';

test.describe('Admin localization @admin', () => {
  test('English admin dashboard keeps stable labels', async ({ browser, env }) => {
    const context = await newEnglishContext(browser, env.ADMIN_URL);
    const page = await context.newPage();
    try {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Users' })).toBeVisible();
      await expect(page.getByText(/not production admin authorization/i)).toBeVisible();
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
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { name: 'داشبورد' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'کاربران' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
