import { expect, type Page } from '@playwright/test';

/**
 * Goes through the onboarding overlay (decision 146), when it is there: welcome, records (the loads can
 * be skipped), key figures, e-mail, bank, all set. Ends on the review or on home.
 */
export async function throughOnboarding(page: Page, end: 'review' | 'home' = 'home') {
  const dialog = page.getByRole('dialog');
  const go = dialog.getByRole('button', { name: "Let's go" });
  if (!(await go.isVisible({ timeout: 3000 }).catch(() => false))) return;
  await go.click();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await dialog.getByRole('button', { name: 'Looks alright' }).click();
  // Connect your e-mail (decision 199): later.
  await dialog.getByRole('button', { name: 'Later', exact: true }).click();
  // Connect your bank (decision 217): later.
  await expect(dialog.getByRole('heading', { name: 'Connect your bank' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Later', exact: true }).click();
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
