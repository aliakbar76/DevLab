import type { Page } from '@playwright/test';

/** Accept the next native confirm/alert dialog (used by delete flows). */
export function acceptNextDialog(page: Page) {
  page.once('dialog', async (dialog) => {
    await dialog.accept();
  });
}

/** Dismiss the next native confirm/alert dialog. */
export function dismissNextDialog(page: Page) {
  page.once('dialog', async (dialog) => {
    await dialog.dismiss();
  });
}
