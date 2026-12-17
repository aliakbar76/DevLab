import type { Browser, BrowserContext, Page } from '@playwright/test';
import { DEMO_USER_STORAGE_KEY, LOCALE_COOKIE } from '../config/constants';

/**
 * Demo identity is a local educational fixture — not production authentication.
 * Web reads localStorage before selecting a default user; set it before first navigation.
 */
export async function createIdentityContext(
  browser: Browser,
  options: {
    userId: string;
    baseURL: string;
  },
): Promise<{ context: BrowserContext; page: Page }> {
  const origin = new URL(options.baseURL).origin;
  const context = await browser.newContext({ baseURL: options.baseURL });
  await context.addCookies([
    {
      name: LOCALE_COOKIE,
      value: 'en',
      url: origin,
    },
  ]);

  await context.addInitScript(
    ({ key, userId, trustedOrigin }) => {
      if (window.location.origin === trustedOrigin) {
        window.localStorage.setItem(key, userId);
      }
    },
    {
      key: DEMO_USER_STORAGE_KEY,
      userId: options.userId,
      trustedOrigin: origin,
    },
  );

  const page = await context.newPage();
  return { context, page };
}
