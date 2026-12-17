import type { Browser, BrowserContext } from '@playwright/test';
import { LOCALE_COOKIE } from '../config/constants';

export async function newEnglishContext(browser: Browser, baseURL: string): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL });
  await context.addCookies([
    {
      name: LOCALE_COOKIE,
      value: 'en',
      url: new URL(baseURL).origin,
    },
  ]);
  return context;
}
