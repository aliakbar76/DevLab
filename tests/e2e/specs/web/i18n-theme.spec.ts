import { test, expect, SEED_USERS } from '../../fixtures';
import { LOCALE_COOKIE } from '../../config/constants';

test.describe('Localization and theme @web', () => {
  test('renders English with LTR document direction', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Projects' })).toBeVisible();
  });

  test('renders Persian with RTL document direction', async ({ browser, env }) => {
    const origin = new URL(env.WEB_URL).origin;
    const context = await browser.newContext({ baseURL: env.WEB_URL });
    await context.addCookies([
      { name: LOCALE_COOKIE, value: 'fa', url: origin },
    ]);
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('ava.chen');
      await page
        .locator('#auth-password')
        .fill(process.env.DEV_SEED_PASSWORD ?? 'DevlabSeedPass1!');
      await page.getByRole('button', { name: /ورود|sign in/i }).click();
      await expect(page.getByRole('heading', { name: 'نمای کلی', exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { name: 'نمای کلی', exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'پروژه‌ها' })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('switches language at runtime and persists after refresh', async ({ asUser }) => {
    const { page, context } = await asUser(SEED_USERS.ava.id);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const languageGroup = page.getByRole('radiogroup', { name: 'Language' });
    await languageGroup.getByRole('radio', { name: 'Persian' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'نمای کلی', exact: true })).toBeVisible();

    const cookies = await context.cookies();
    expect(cookies.some((cookie) => cookie.name === LOCALE_COOKIE && cookie.value === 'fa')).toBe(
      true,
    );

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'نمای کلی', exact: true })).toBeVisible();
  });

  test('switches theme and persists after refresh', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/');

    const themeGroup = page.getByRole('radiogroup', { name: 'Theme' });
    await themeGroup.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Light' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('critical project workflow works in Persian', async ({ asUser, namespace }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/');
    await page.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', { name: 'Persian' }).click();
    await page.getByRole('link', { name: 'پروژه‌ها' }).click();
    await expect(page.getByRole('heading', { name: 'پروژه‌ها', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'پروژه جدید' }).first().click();
    const projectName = `پروژه ${namespace}`;
    await page.getByLabel('نام').fill(projectName);
    await page.getByRole('button', { name: 'ایجاد پروژه' }).click();
    await expect(page.getByRole('link', { name: projectName })).toBeVisible();
  });

  test('critical project workflow works in English', async ({ asUser, namespace }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/projects');
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'New project' }).first().click();
    const projectName = `EN Project ${namespace}`;
    await page.getByLabel('Name').fill(projectName);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('link', { name: projectName })).toBeVisible();
  });

  test('representative viewport has no horizontal overflow', async ({ asUser }) => {
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projects');
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth > root.clientWidth + 1;
    });
    expect(overflow).toBe(false);
  });
});
