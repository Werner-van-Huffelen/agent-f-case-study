import { expect, type Page } from '@playwright/test';

/**
 * Goes through the onboarding overlay (decision 146), when it is there: welcome, records (the loads can
 * be skipped), key figures, company details, all set. Ends on the review or on home.
 */
export async function throughOnboarding(page: Page, end: 'review' | 'home' = 'home') {
  const dialog = page.getByRole('dialog');
  const go = dialog.getByRole('button', { name: "Let's go" });
  if (!(await go.isVisible({ timeout: 3000 }).catch(() => false))) return;
  await go.click();
  const skip = dialog.getByRole('button', { name: 'Skip', exact: true });
  if (await skip.isVisible({ timeout: 500 }).catch(() => false)) await skip.click();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await dialog.getByRole('button', { name: 'Looks alright' }).click();
  await dialog.getByRole('button', { name: 'Save and continue' }).click();
  await expect(dialog.getByRole('heading', { name: /^You're all set/ })).toBeVisible();
  await dialog.getByRole('button', { name: end === 'review' ? /^Start with the \d+ that matter most$/ : 'Skip for now' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The review opens with how it works the first time (decision 158).
  if (end === 'review') {
    const skip = page.getByRole('button', { name: 'Skip the intro' });
    await expect(skip).toBeVisible();
    await skip.click();
  }
}
