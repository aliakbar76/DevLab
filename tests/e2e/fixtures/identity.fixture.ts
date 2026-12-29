import type { Browser, BrowserContext, Page } from '@playwright/test';
import { LOCALE_COOKIE, SEED_USERS } from '../config/constants';
import { E2E_USER_PASSWORD } from '../factories/user.factory';
import { getUserCredentials } from '../factories/credentials';
import { loginSession } from './api.fixture';
import { refreshCookieNameForOrigin } from '../helpers/refresh-cookie';

const SEED_CREDENTIALS: Record<string, { identifier: string }> = {
  [SEED_USERS.ava.id]: { identifier: 'ava.chen' },
  [SEED_USERS.marcus.id]: { identifier: 'marcus.reed' },
  [SEED_USERS.sofia.id]: { identifier: 'sofia.alvarez' },
  [SEED_USERS.noah.id]: { identifier: 'noah.patel' },
  [SEED_USERS.elena.id]: { identifier: 'elena.brooks' },
};

function resolveCredentials(
  userId: string,
  identifier?: string,
  password?: string,
): { identifier: string; password: string } {
  if (identifier) {
    return { identifier, password: password ?? E2E_USER_PASSWORD };
  }
  const registered = getUserCredentials(userId);
  if (registered) {
    return registered;
  }
  const seed = SEED_CREDENTIALS[userId];
  if (seed) {
    return { identifier: seed.identifier, password: password ?? E2E_USER_PASSWORD };
  }
  throw new Error(`Missing login identifier for user ${userId}`);
}

/**
 * Authenticate a browser context for E2E.
 * Injects an in-memory access-token bootstrap and the HttpOnly refresh cookie
 * for the API host when available.
 */
export async function createIdentityContext(
  browser: Browser,
  options: {
    userId: string;
    baseURL: string;
    apiURL?: string;
    identifier?: string;
    password?: string;
  },
): Promise<{ context: BrowserContext; page: Page }> {
  const origin = new URL(options.baseURL).origin;
  const apiURL = options.apiURL ?? process.env.API_URL ?? 'http://localhost:4500';
  const apiOrigin = new URL(apiURL);
  const context = await browser.newContext({ baseURL: options.baseURL });
  await context.addCookies([
    {
      name: LOCALE_COOKIE,
      value: 'en',
      url: origin,
    },
  ]);

  const credentials = resolveCredentials(options.userId, options.identifier, options.password);

  const session = await loginSession({
    baseURL: apiURL,
    identifier: credentials.identifier,
    password: credentials.password,
    origin,
  });

  if (session.refreshCookie) {
    await context.addCookies([
      {
        name: refreshCookieNameForOrigin(
          origin,
          process.env.WEB_URL ?? 'http://localhost:3110',
          process.env.ADMIN_URL ?? 'http://localhost:3111',
        ),
        value: session.refreshCookie,
        domain: apiOrigin.hostname,
        path: '/auth',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      },
    ]);
  }

  await context.addInitScript(
    ({ token, authenticatedUser, csrfToken }) => {
      const win = window as unknown as {
        __DEVLAB_AUTH_BOOTSTRAP__?: {
          accessToken: string;
          user: unknown;
          csrfToken?: string;
        };
        __DEVLAB_AUTH_DISABLED__?: boolean;
      };
      if (
        win.__DEVLAB_AUTH_DISABLED__ ||
        window.sessionStorage.getItem('__devlab_auth_disabled') === '1'
      ) {
        return;
      }
      win.__DEVLAB_AUTH_BOOTSTRAP__ = {
        accessToken: token,
        user: authenticatedUser,
        csrfToken,
      };
    },
    {
      token: session.accessToken,
      authenticatedUser: session.user,
      csrfToken: session.csrfToken,
    },
  );

  const page = await context.newPage();
  await page.goto('/');
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  return { context, page };
}
