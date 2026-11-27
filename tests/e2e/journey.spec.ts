import { expect, test, type Page } from '@playwright/test';

// Elements are found by role and accessible name, never by CSS class, so layout changes don't break the journey.
const ARRIVAL = /Your books are in/;

async function pickRole(page: Page, role: RegExp) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Welcome/ })).toBeVisible();
  await page.getByRole('button', { name: role }).click();
}

test('finance lead: from welcome to sign-off', async ({ page }) => {
  // Welcome -> pick the role -> the arrival of the books.
  await pickRole(page, /^Finance lead/);
  await expect(page.getByRole('heading', { level: 1, name: ARRIVAL })).toBeVisible();

  // Skip the replay: the summary of what came over appears, and the way on opens the first group.
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.getByText('What needs you', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Start with the \d+ that need you$/ }).click();
  await expect(page).toHaveURL(/#\/decisions\//);

  // The first group: pick an answer, confirm.
  const group = await page.getByRole('heading', { level: 1 }).innerText();
  const answer = page.getByRole('region', { name: 'Your answer' });
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toBeDisabled();
  await answer.getByRole('radio', { name: /Germany/ }).click();
  await expect(answer.getByRole('radio', { name: /Germany/ })).toBeChecked();
  await page.getByRole('button', { name: 'Confirm answer' }).click();

  // Reload: the person continues on the screen they were on, and the answer is still there.
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(group);
  const next = await page.getByRole('heading', { level: 1 }).innerText();
  await page.reload();
  await expect(page).toHaveURL(/#\/decisions/);
  await expect(page.getByRole('heading', { level: 1, name: next })).toBeVisible();

  // The decision shows up as answered: the group moved to Done and left the open ones.
  await page.getByRole('button', { name: /^To review/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To review' })).toBeVisible();
  await page.getByRole('button', { name: /^Done \(1\)$/ }).click();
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

test('finance lead: takes an answer back with undo', async ({ page }) => {
  await pickRole(page, /^Finance lead/);
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await page.getByRole('button', { name: /^Start with the \d+ that need you$/ }).click();
  const group = await page.getByRole('heading', { level: 1 }).innerText();
  const answer = page.getByRole('region', { name: 'Your answer' });
  await answer.getByRole('radio', { name: /Germany/ }).click();
  await page.getByRole('button', { name: 'Confirm answer' }).click();

  // Back to the answered group: it can be undone until sign-off.
  await page.getByRole('button', { name: /^To review/ }).click();
  await page.getByRole('button', { name: /^Done \(1\)$/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${escape(group)}`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: group })).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();

  // The question is open again: nothing is answered, and the options are back.
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Your answer' }).getByRole('radio', { name: /Germany/ })).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toBeDisabled();
});

test('managing director: sees one screen, with nothing to decide', async ({ page }) => {
  await pickRole(page, /^Managing director/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your books' })).toBeVisible();
  await expect(page.getByText('Did it work?', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^To review/ })).toHaveCount(0);

  // Another screen's address does not open it.
  await page.goto('/#/decisions');
  await expect(page.getByRole('heading', { name: 'Not available for your role' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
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
