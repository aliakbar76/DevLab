import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { SEED_USERS } from '../../config/constants';

const NATIONAL_ID = '0013542419';

async function fillRequiredProfile(page: Page) {
  await page.locator('#fullName').fill('Ava Profile');
  await page.locator('#mobile').fill('09121234567');
  await page.locator('#nationalId').fill(NATIONAL_ID);
  await page.locator('#birthDate').fill('1990-01-15');
  await page.locator('#workExperience').fill('0');
  await page.locator('#employmentType').click();
  await page.getByRole('option', { name: 'Employed', exact: true }).click();
  await page.locator('#companyName').fill('DevLab');
  await page.locator('#skills').fill('TypeScript');
  await page.locator('#termsAcceptance').check();
}

test.describe('Web profile @web', () => {
  test('completes a profile and persists it after reload', async ({ asUser, db }) => {
    await db.prisma.userProfile.deleteMany({ where: { userId: SEED_USERS.ava.id } });
    const { page } = await asUser(SEED_USERS.ava.id);
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible();
    await expect(page.locator('#email')).toHaveValue(/ava\.chen@devlab\.local/);
    await expect(page.locator('#termsAcceptance')).not.toBeChecked();

    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#mobile')).toBeFocused();
    await expect(page.getByText('Enter a valid Iranian mobile number')).toBeVisible();

    await fillRequiredProfile(page);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();

    await page.reload();
    await expect(page.locator('#fullName')).toHaveValue('Ava Profile');
    await expect(page.locator('#workExperience')).toHaveValue('0');
    await expect(page.locator('#companyName')).toHaveValue('DevLab');

    await page.locator('#fullName').fill('Ava Edited');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();
    await page.reload();
    await expect(page.locator('#fullName')).toHaveValue('Ava Edited');
    await expect(page.locator('#termsAcceptance')).toHaveCount(0);
  });

  test('clears company name when employment type forbids it', async ({ asUser, db }) => {
    await db.prisma.userProfile.deleteMany({ where: { userId: SEED_USERS.marcus.id } });
    const { page } = await asUser(SEED_USERS.marcus.id);
    await page.goto('/profile');
    await page.locator('#employmentType').click();
    await page.getByRole('option', { name: 'Employed', exact: true }).click();
    await page.locator('#companyName').fill('Should Clear');
    await page.locator('#employmentType').click();
    await page.getByRole('option', { name: 'Student', exact: true }).click();
    await expect(page.locator('#companyName')).toHaveCount(0);
  });
});
