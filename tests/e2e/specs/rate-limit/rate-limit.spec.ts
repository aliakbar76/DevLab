import { createHash } from 'node:crypto';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { CSRF_HEADER } from '@devlab/contracts';
import { LOCALE_COOKIE } from '../../config/constants';
import type { E2eEnvironment } from '../../config/environment';
import { e2eQuota, isRateLimitProfile } from '../../config/rate-limit';
import { E2E_USER_PASSWORD } from '../../factories/user.factory';
import { expect, test } from '../../fixtures';
import { clearE2eRateLimits } from '../../helpers/redis';

const MESSAGES = {
  en: {
    limited: 'Too many requests. Please wait before trying again.',
    countdown: /You can try again in \d+ seconds\./,
    invalid: 'Invalid username/email or password.',
  },
  fa: {
    limited: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید.',
    countdown: /\d+ ثانیه دیگر می‌توانید دوباره تلاش کنید\./,
    invalid: 'نام کاربری/ایمیل یا رمز عبور نادرست است.',
  },
} as const;

type AppName = 'web' | 'admin';

function appUrl(env: E2eEnvironment, app: AppName) {
  return app === 'web' ? env.WEB_URL : env.ADMIN_URL;
}

async function openApp(browser: Browser, baseURL: string, locale: 'en' | 'fa' = 'en') {
  const context = await browser.newContext({ baseURL });
  await context.addCookies([{ name: LOCALE_COOKIE, value: locale, url: new URL(baseURL).origin }]);
  const page = await context.newPage();
  return { context, page };
}

function submitButton(page: Page) {
  return page.locator('form button[type="submit"]');
}

async function submitLogin(page: Page, identifier: string, password: string) {
  await page.locator('#auth-identifier').fill(identifier);
  await page.locator('#auth-password').fill(password);
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST',
  );
  await submitButton(page).click();
  return response;
}

async function signIn(page: Page, identifier: string) {
  await page.goto('/login');
  const response = await submitLogin(page, identifier, E2E_USER_PASSWORD);
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { accessToken: string };
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return body.accessToken;
}

function countRequests(context: BrowserContext, suffix: string) {
  const counter = { value: 0 };
  context.on('request', (request) => {
    const url = new URL(request.url());
    const apiOrigin = new URL(process.env.API_URL ?? '').origin;
    if (request.method() !== 'OPTIONS' && url.origin === apiOrigin && url.pathname === suffix) {
      counter.value += 1;
    }
  });
  return counter;
}

async function expectCountdown(page: Page, retryAfter: number) {
  const countdown = page.getByTestId('rate-limit-countdown');
  await expect(countdown).toBeVisible();
  const shown = Number(await countdown.getAttribute('data-seconds'));
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThanOrEqual(retryAfter);
  expect(shown).toBeGreaterThanOrEqual(Math.max(1, retryAfter - 2));
  await expect
    .poll(
      async () => Number((await countdown.getAttribute('data-seconds').catch(() => '0')) ?? 0),
      {
        timeout: 4_000,
      },
    )
    .toBeLessThan(shown);
}

function uniqueMobile(seed: string) {
  const digest = createHash('sha1').update(seed).digest('hex');
  const numeric = BigInt(`0x${digest.slice(0, 8)}`) % 100_000_000n;
  return `+4479${numeric.toString().padStart(8, '0')}`;
}

test.describe.configure({ mode: 'default' });

test.beforeAll(() => {
  if (!isRateLimitProfile()) {
    throw new Error('Run this suite with `pnpm e2e:rate-limit`.');
  }
});

test.beforeEach(async ({ env }) => {
  await clearE2eRateLimits(env);
});

for (const app of ['web', 'admin'] as const) {
  test.describe(`${app} rate limiting @rate-limit`, () => {
    test('signs in under the limit', async ({ browser, env, db, namespace, factories }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const { context, page } = await openApp(browser, appUrl(env, app));
      try {
        await signIn(page, user.username);
        await expect(page.getByTestId('rate-limit-notice')).toHaveCount(0);
      } finally {
        await context.close();
      }
    });

    test('shows a login cooldown and recovers after it', async ({
      browser,
      env,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const { context, page } = await openApp(browser, appUrl(env, app));
      const quota = e2eQuota('auth.login.identifier');
      try {
        await page.goto('/login');
        for (let i = 0; i < quota.limit; i += 1) {
          const response = await submitLogin(page, user.username, 'wrong-password');
          expect(response.status()).toBe(401);
          await expect(page.getByText(MESSAGES.en.invalid)).toBeVisible();
        }
        const blocked = await submitLogin(page, user.username, E2E_USER_PASSWORD);
        expect(blocked.status()).toBe(429);
        const retryAfter = Number(blocked.headers()['retry-after']);
        expect(retryAfter).toBeGreaterThan(0);
        expect(retryAfter).toBeLessThanOrEqual(quota.windowSeconds);

        const notice = page.getByTestId('rate-limit-notice');
        await expect(notice).toContainText(MESSAGES.en.limited);
        await expect(notice).toContainText(MESSAGES.en.countdown);
        await expect(submitButton(page)).toBeDisabled();
        await expectCountdown(page, retryAfter);

        const attempts = countRequests(context, '/auth/login');
        await page.locator('#auth-password').press('Enter');
        await expect(submitButton(page)).toBeEnabled({ timeout: (retryAfter + 3) * 1000 });
        expect(attempts.value).toBe(0);

        await submitButton(page).click();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      } finally {
        await context.close();
      }
    });

    test('shows the Persian rate limit message', async ({
      browser,
      env,
      request,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const base = appUrl(env, app);
      for (let i = 0; i < e2eQuota('auth.login.identifier').limit; i += 1) {
        const response = await request.post(`${env.API_URL}/auth/login`, {
          headers: { Origin: base },
          data: { identifier: user.username, password: 'wrong-password' },
        });
        expect(response.status()).toBe(401);
      }
      const { context, page } = await openApp(browser, base, 'fa');
      try {
        await page.goto('/login');
        expect((await submitLogin(page, user.username, E2E_USER_PASSWORD)).status()).toBe(429);
        const notice = page.getByTestId('rate-limit-notice');
        await expect(notice).toContainText(MESSAGES.fa.limited);
        await expect(notice).toContainText(MESSAGES.fa.countdown);
      } finally {
        await context.close();
      }
    });

    test('protects against repeated registration', async ({
      browser,
      env,
      request,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const base = appUrl(env, app);
      const quota = e2eQuota('auth.register.identifier');
      const payload = {
        name: 'Repeat User',
        username: user.username,
        email: user.email,
        mobile: uniqueMobile(namespace),
        password: 'RegisterPass1!',
        confirmPassword: 'RegisterPass1!',
      };

      if (app === 'admin') {
        const register = () =>
          request.post(`${env.API_URL}/auth/register`, {
            headers: { Origin: base },
            data: payload,
          });
        for (let i = 0; i < quota.limit; i += 1) expect((await register()).status()).toBe(409);
        const blocked = await register();
        expect(blocked.status()).toBe(429);
        expect(blocked.headers()['retry-after']).toBeDefined();
        return;
      }

      const { context, page } = await openApp(browser, base);
      try {
        await page.goto('/register');
        await page.locator('#register-name').fill(payload.name);
        await page.locator('#register-username').fill(payload.username);
        await page.locator('#register-email').fill(payload.email);
        await page.locator('#register-mobile').fill(payload.mobile);
        await page.locator('#register-password').fill(payload.password);
        await page.locator('#register-confirm').fill(payload.confirmPassword);
        for (let i = 0; i < quota.limit; i += 1) {
          const response = page.waitForResponse(
            (r) => r.url().endsWith('/auth/register') && r.request().method() === 'POST',
          );
          await submitButton(page).click();
          expect((await response).status()).toBe(409);
        }
        await submitButton(page).click();
        await expect(page.getByTestId('rate-limit-notice')).toContainText(MESSAGES.en.limited);
        await expect(submitButton(page)).toBeDisabled();
      } finally {
        await context.close();
      }
    });

    test('handles authenticated API limits without retry loops', async ({
      browser,
      env,
      request,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const { context, page } = await openApp(browser, appUrl(env, app));
      try {
        const token = await signIn(page, user.username);
        await page.waitForLoadState('networkidle');
        const quota = e2eQuota('global.user');
        let status = 200;
        for (let i = 0; i <= quota.limit && status !== 429; i += 1) {
          const response = await request.get(`${env.API_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          status = response.status();
        }
        expect(status).toBe(429);

        const target = app === 'web' ? '/projects' : '/users';
        const calls = countRequests(context, target);
        const refreshes = countRequests(context, '/auth/refresh');
        await page.locator(`a[href="${target}"]`).first().click();
        await expect(page.getByTestId('rate-limit-notice')).toContainText(MESSAGES.en.limited);
        await page.waitForTimeout(2_500);
        expect(calls.value).toBe(1);
        expect(refreshes.value).toBe(0);
        await expect(page).not.toHaveURL(/\/login/);

        await expect(page.getByTestId('rate-limit-notice')).toHaveCount(0, {
          timeout: (quota.windowSeconds + 3) * 1000,
        });
        await page
          .getByRole('button', { name: /retry|try again/i })
          .first()
          .click();
        await expect.poll(() => calls.value).toBeGreaterThan(1);
        await expect(page.getByTestId('rate-limit-notice')).toHaveCount(0);
      } finally {
        await context.close();
      }
    });

    test('recovers from a rate limited refresh without losing the session', async ({
      browser,
      env,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const base = appUrl(env, app);
      const { context, page } = await openApp(browser, base);
      const quota = e2eQuota('auth.refresh.session');
      try {
        await signIn(page, user.username);
        for (let i = 0; i < quota.limit; i += 1) {
          const csrf = await context.request.get(`${env.API_URL}/auth/csrf`, {
            headers: { Origin: base },
          });
          const { csrfToken } = (await csrf.json()) as { csrfToken: string };
          const rotated = await context.request.post(`${env.API_URL}/auth/refresh`, {
            headers: { Origin: base, [CSRF_HEADER]: csrfToken },
          });
          expect(rotated.status()).toBe(200);
        }

        const refreshes = countRequests(context, '/auth/refresh');
        await page.reload();
        const recovery = page.getByTestId('smart-error-modal');
        await expect(recovery).toContainText(MESSAGES.en.limited);
        await expect(page).not.toHaveURL(/\/login/);
        await page.waitForTimeout(1_500);
        expect(refreshes.value).toBe(1);

        const retry = recovery.getByRole('button', { name: /try again/i });
        await expect(retry).toBeEnabled({ timeout: (quota.windowSeconds + 3) * 1000 });
        await retry.click();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page).not.toHaveURL(/\/login/);

        const sessions = await db.prisma.authSession.findMany({ where: { userId: user.id } });
        expect(sessions).toHaveLength(1);
        expect(sessions[0]?.revokedAt).toBeNull();
      } finally {
        await context.close();
      }
    });

    test('keeps the session when logout is rate limited', async ({
      browser,
      env,
      request,
      db,
      namespace,
      factories,
    }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const base = appUrl(env, app);
      const { context, page } = await openApp(browser, base);
      try {
        const token = await signIn(page, user.username);
        for (let i = 0; i < e2eQuota('auth.logout.user').limit; i += 1) {
          const response = await request.post(`${env.API_URL}/auth/logout`, {
            headers: { Origin: base, Authorization: `Bearer ${token}` },
          });
          expect(response.status()).toBe(401);
        }
        await page.getByRole('button', { name: /log out/i }).click();
        await expect(page.getByTestId('rate-limit-notice')).toContainText(MESSAGES.en.limited);
        await expect(page).not.toHaveURL(/\/login/);
        const session = await db.prisma.authSession.findFirstOrThrow({
          where: { userId: user.id },
        });
        expect(session.revokedAt).toBeNull();
      } finally {
        await context.close();
      }
    });

    test('keeps cross-tab sessions working', async ({ browser, env, db, namespace, factories }) => {
      const user = await factories.createUser(db.prisma, db.owned, namespace, 'rl', {
        isAdmin: true,
      });
      const { context, page } = await openApp(browser, appUrl(env, app));
      try {
        await signIn(page, user.username);
        const second = await context.newPage();
        await second.goto('/');
        await expect(second.getByRole('heading', { level: 1 })).toBeVisible();
        await Promise.all([page.reload(), second.reload()]);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(second.getByRole('heading', { level: 1 })).toBeVisible();

        await page.getByRole('button', { name: /log out/i }).click();
        await expect(page).toHaveURL(/\/login/);
        await expect(second).toHaveURL(/\/login/);
      } finally {
        await context.close();
      }
    });
  });
}
