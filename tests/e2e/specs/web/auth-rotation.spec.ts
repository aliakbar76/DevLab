import type { Browser } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { LOCALE_COOKIE } from '../../config/constants';
import { E2E_USER_PASSWORD } from '../../factories/user.factory';
import { loginSession } from '../../fixtures/api.fixture';
import { ADMIN_REFRESH_COOKIE_NAME, WEB_REFRESH_COOKIE_NAME } from '@devlab/contracts';

async function openEnglishPage(browser: Browser, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const context = await browser.newContext({ baseURL });
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: origin }]);
  const page = await context.newPage();
  return { context, page };
}

test.describe('Refresh rotation browser flows @web', () => {
  test('reload bootstraps from the refresh cookie and keeps tokens out of storage', async ({
    browser,
    env,
  }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('marcus.reed');
      await page.locator('#auth-password').fill(E2E_USER_PASSWORD);
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/$/);

      const storage = await page.evaluate(() => ({
        local: { ...localStorage },
        session: { ...sessionStorage },
        cookie: document.cookie,
      }));
      expect(JSON.stringify(storage)).not.toMatch(/accessToken|refreshToken|Bearer/);
      expect(storage.cookie).not.toContain(WEB_REFRESH_COOKIE_NAME);

      await page.reload();
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('two tabs sharing a session survive reload without reuse logout', async ({ browser, env }) => {
    const { context, page } = await openEnglishPage(browser, env.WEB_URL);
    try {
      await page.goto('/login');
      await page.locator('#auth-identifier').fill('sofia.alvarez');
      await page.locator('#auth-password').fill(E2E_USER_PASSWORD);
      await page.getByRole('button', { name: /sign in/i }).click();
      await expect(page).toHaveURL(/\/$/);

      const second = await context.newPage();
      await second.goto('/');
      await Promise.all([page.reload(), second.reload()]);
      await expect(page).not.toHaveURL(/\/login/);
      await expect(second).not.toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(second.getByRole('heading', { level: 1 })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('web login does not clear an independent admin refresh cookie', async ({
    browser,
    env,
    request,
  }) => {
    const web = await loginSession({
      baseURL: env.API_URL,
      identifier: 'marcus.reed',
      origin: env.WEB_URL,
    });
    const admin = await loginSession({
      baseURL: env.API_URL,
      identifier: 'ava.chen',
      origin: env.ADMIN_URL,
    });
    expect(web.refreshCookie).toBeTruthy();
    expect(admin.refreshCookie).toBeTruthy();

    const apiHost = new URL(env.API_URL);
    const context = await browser.newContext({ baseURL: env.WEB_URL });
    await context.addCookies([
      { name: LOCALE_COOKIE, value: 'en', url: env.WEB_URL },
      {
        name: WEB_REFRESH_COOKIE_NAME,
        value: web.refreshCookie!,
        domain: apiHost.hostname,
        path: '/auth',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      },
      {
        name: ADMIN_REFRESH_COOKIE_NAME,
        value: admin.refreshCookie!,
        domain: apiHost.hostname,
        path: '/auth',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      },
    ]);

    const page = await context.newPage();
    await page.goto('/');
    await expect(page).not.toHaveURL(/\/login/);
    await page.getByRole('button', { name: /log out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    const cookies = await context.cookies(`${env.API_URL}/auth/csrf`);
    expect(cookies.some((cookie) => cookie.name === ADMIN_REFRESH_COOKIE_NAME)).toBe(true);

    const adminRefresh = await request.get(`${env.API_URL}/auth/csrf`, {
      headers: {
        Origin: env.ADMIN_URL,
        Cookie: `${ADMIN_REFRESH_COOKIE_NAME}=${admin.refreshCookie}`,
      },
    });
    expect(adminRefresh.status()).toBe(200);
    expect((await adminRefresh.json()).authenticated).toBe(true);
    await context.close();
  });

  test('refresh cookie is HttpOnly, Secure, and SameSite=Lax', async ({ env, request }) => {
    const login = await request.post(`${env.API_URL}/auth/login`, {
      headers: {
        Origin: env.WEB_URL,
        'Content-Type': 'application/json',
      },
      data: { identifier: 'noah.patel', password: E2E_USER_PASSWORD },
    });
    expect(login.status()).toBe(200);
    const setCookie = login
      .headersArray()
      .filter((header) => header.name.toLowerCase() === 'set-cookie')
      .map((header) => header.value)
      .join('\n')
      .toLowerCase();
    expect(setCookie).toContain(WEB_REFRESH_COOKIE_NAME);
    expect(setCookie).toContain('httponly');
    expect(setCookie).toContain('secure');
    expect(setCookie).toContain('samesite=lax');
    expect(setCookie).toContain('path=/auth');
  });
});
