import { expect, test, type Page } from '@playwright/test';

// Elements are found by role and accessible name, never by CSS class, so layout changes don't break the journey.
// The first step is named "Watch your books arrive" today and "Your books are in" after ticket Q4; both are accepted.
const ARRIVAL = /Watch your books arrive|Your books are in/;

async function pickRole(page: Page, role: RegExp) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Welcome/ })).toBeVisible();
  await page.getByRole('button', { name: role }).click();
}

test('finance lead: from welcome to sign-off', async ({ page }) => {
  // Welcome -> pick the role -> the arrival of the books.
  await pickRole(page, /^Finance lead/);
  await expect(page.getByRole('heading', { level: 1, name: ARRIVAL })).toBeVisible();

  // Skip the replay: the summary of the arrival and the way on appear.
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: /have arrived/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Home.
  await expect(page).toHaveURL(/#\/home/);
  await expect(page.getByRole('heading', { level: 2, name: /questions need you first/ })).toBeVisible();

  // To review: open the first group, pick an answer, confirm.
  await page.getByRole('button', { name: /^To review/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To review' })).toBeVisible();
  await page.getByRole('button', { name: 'Start with the first group' }).click();
  const group = await page.getByRole('heading', { level: 1 }).innerText();
  const answer = page.getByRole('region', { name: 'Your answer' });
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toBeDisabled();
  await answer.getByRole('radio', { name: /Germany/ }).click();
  await expect(answer.getByRole('radio', { name: /Germany/ })).toBeChecked();
  await page.getByRole('button', { name: 'Confirm answer' }).click();

  // The decision shows up as answered: the group moved to Done and left the open ones.
  await page.getByRole('button', { name: /^To review/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To review' })).toBeVisible();
  await page.getByRole('button', { name: /^Done 1$/ }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^${escape(group)}`) })).toBeVisible();

  // Open a number's lineage panel and close it.
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: /^Open receivables/ }).click();
  const lineage = page.getByRole('dialog', { name: /Where open receivables came from/ });
  await expect(lineage).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lineage).toBeHidden();
  await expect(page.getByRole('complementary', { name: 'Guide' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Open receivables/ })).toBeFocused();

  // Hand over -> sign off.
  await page.goto('/#/handover');
  await expect(page.getByRole('heading', { level: 1, name: 'Hand it over' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign off the books' }).click();
  const status = page.getByRole('status');
  await expect(status.getByText('Signed off', { exact: true })).toBeVisible();
  await expect(status).toHaveText(/^Signed off\s*Finance lead signed off on/);
  await expect(page.getByRole('button', { name: 'Sign off the books' })).toHaveCount(0);
});

test('tax advisor: sees the decision record, without decide controls', async ({ page }) => {
  await pickRole(page, /^Tax advisor/);
  // The advisor's sidebar entry for the same page is called "Decision record".
  await page.getByRole('button', { name: /^(To review|Decision record)/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Decision record' })).toBeVisible();

  // Open the first group of the record: its details show, but nothing to answer with.
  await page.getByRole('button', { name: /Open$/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /which country/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
});

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
