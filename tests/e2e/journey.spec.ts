import { expect, test, type Page } from '@playwright/test';
import { throughOnboarding } from './onboarding';
import { signInAs } from './signin';

// Elements are found by role and accessible name, never by CSS class, so layout changes don't break the journey.

const pickRole = (page: Page, role: RegExp) => signInAs(page, role);

test('finance lead: from welcome to sign-off', async ({ page }) => {
  // Welcome -> pick the role -> the onboarding over home (decision 146), ending on the review.
  await pickRole(page, /^Finance lead/);
  await expect(page.getByRole('heading', { level: 2, name: 'Welcome, Dwight' })).toBeVisible();
  await throughOnboarding(page, 'review');
  await expect(page).toHaveURL(/#\/decisions\//);
  await expect(page.getByRole('log')).toBeVisible();

  // The sidebar starts the review over with the briefing.
  await page.getByRole('button', { name: /^To review/ }).click();

  // The review is one conversation: it opens with the briefing, then offers one-go answers, then asks one question at a time.
  await page.getByRole('button', { name: /^Start the review$/ }).click();
  await expect(page.getByRole('log')).toBeVisible();

  // The first question has a suggestion from the data. The card holds the context, the answers sit above the chatbox: use the suggested one.
  const card = page.getByRole('article').last();
  await expect(card).toContainText('Source:');
  await expect(card.getByRole('button', { name: /Germany/ })).toHaveCount(0);
  const group = await card.getByRole('heading', { level: 3 }).innerText();
  const answers = page.getByRole('group', { name: 'Your answer' });
  await answers.getByRole('button', { name: /Germany/ }).click();
  await expect(page.getByRole('button', { name: /^Undo/ })).toBeVisible();
  await expect(page.getByRole('article').last().getByRole('heading', { level: 3 })).not.toHaveText(group);
  await expect(page).toHaveURL(/#\/decisions\//);

  // Reload: the thread continues at the question that was being asked, and the answer is still there.
  const next = await page.getByRole('article').last().getByRole('heading', { level: 3 }).innerText();
  await page.reload();
  await expect(page).toHaveURL(/#\/decisions/);
  await expect(page.getByRole('article', { name: next })).toBeVisible();
  await page.getByRole('button', { name: /^To review/ }).click();
  await page.getByRole('button', { name: /^Answered so far \(1\)$/ }).click();
  await expect(page.getByRole('button', { name: /^Undo/ })).toBeVisible();

  // Open receivables on home opens the filtered list on Invoices (decision 135); its total opens the lineage panel.
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: /^Open receivables/ }).click();
  await expect(page).toHaveURL(/#\/books/);
  const search = page.getByRole('complementary', { name: 'Search and filter' });
  const searchBefore = await search.count();
  await page.locator('.ds-list__totals').getByRole('button', { name: /^Open receivables/ }).click();
  const lineage = page.getByRole('dialog', { name: /Where open receivables came from/ });
  await expect(lineage).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lineage).toBeHidden();
  // Closing the lineage with Esc leaves Search and filter as it was, open or closed (decision 208: it opens from the header or ⌘K).
  await expect(search).toHaveCount(searchBefore);
  await expect(page.locator('.ds-list__totals').getByRole('button', { name: /^Open receivables/ })).toBeFocused();

  // Hand over -> sign off.
  await page.goto('/#/handover');
  await expect(page.getByRole('heading', { level: 1, name: 'Hand it over' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign off the books' }).click();
  // A Do now question is still open (it waits for the customer), so signing off takes a deliberate tick (decision 157).
  await page.getByRole('dialog').getByRole('checkbox', { name: /^I understand/ }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign off', exact: true }).click();
  const status = page.getByRole('status');
  await expect(status.getByText('Signed off', { exact: true })).toBeVisible();
  await expect(status).toHaveText(/^Signed off\s*Dwight Schrute \(Finance lead\) signed off on/);
  await expect(page.getByRole('button', { name: 'Sign off the books' })).toHaveCount(0);
});

test('finance lead: takes an answer back with undo', async ({ page }) => {
  await pickRole(page, /^Finance lead/);
  await throughOnboarding(page, 'review');
  await page.getByRole('button', { name: /^To review/ }).click();
  await page.getByRole('button', { name: /^Start the review$/ }).click();
  const card = page.getByRole('article').last();
  const group = await card.getByRole('heading', { level: 3 }).innerText();
  await page.getByRole('group', { name: 'Your answer' }).getByRole('button', { name: /Germany/ }).click();

  // Undo takes the answer back and the agent asks the question again, with its answers above the chatbox.
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
  await expect(page.getByRole('article', { name: group }).last()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Your answer' }).getByRole('button', { name: /Germany/ })).toBeVisible();
});

test('finance lead: the review starts with the most urgent question, not with an offer', async ({ page }) => {
  await pickRole(page, /^Finance lead/);
  await throughOnboarding(page, 'review');
  await page.getByRole('button', { name: /^To review/ }).click();
  await page.getByRole('button', { name: /^Start the review$/ }).click();
  await expect(page.getByRole('group', { name: 'Your answer' }).getByRole('button', { name: /Germany/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Answer all \d+$/ })).toHaveCount(0);
});

test('managing director: sees one screen, with nothing to decide', async ({ page }) => {
  await pickRole(page, /^Managing director/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your books' })).toBeVisible();
  await expect(page.getByText('Did it work?', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^To review/ })).toHaveCount(0);

  // Another screen's address does not open it.
  await page.goto('/#/decisions');
  await expect(page.getByRole('heading', { name: 'Not available for your role' })).toBeVisible();
  await expect(page.getByRole('log')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign off the books' })).toHaveCount(0);
});

test('tax advisor: sees only the progress before sign-off, and the audit report once the finance lead has signed off', async ({ page }) => {
  await pickRole(page, /^Tax advisor/);
  // Before sign-off the record says the books are still being reviewed, with the progress and nothing else from the list.
  await page.getByRole('button', { name: /^(To review|Decision record)/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Decision record' })).toBeVisible();
  await expect(page.getByText(/still being reviewed by the finance lead/)).toBeVisible();
  await expect(page.getByText(/^\d+ of 168 decided$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Show/ })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);

  // The finance lead signs off, with the invite on.
  // Roles aren't switched from the menu any more (decision 221): sign out, and the finance lead signs in.
  await page.getByRole('button', { name: /: open your menu$/ }).click();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  await pickRole(page, /^Finance lead/);
  await page.goto('/#/handover');
  await expect(page.getByRole('heading', { level: 1, name: 'Hand it over' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Invite your tax advisor' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign off the books' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: /^Invite Angela Martin \(.+\) to the books \(read-only\)$/ })).toBeChecked();
  await dialog.getByRole('checkbox', { name: /^I understand/ }).check();
  await dialog.getByRole('button', { name: 'Sign off', exact: true }).click();
  await expect(page.getByRole('status').getByText(/Angela Martin is invited to the books/)).toBeVisible();

  // Now the tax advisor gets the report: what was left open first, then VAT, then the rest as counts.
  await page.getByRole('button', { name: /: open your menu$/ }).click();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  await pickRole(page, /^Tax advisor/);
  await page.getByRole('button', { name: /^Decision record/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Hand-over from / })).toBeVisible();
  await expect(page.getByText(/^Signed off by the finance lead on /)).toBeVisible();
  await expect(page.getByRole('alert').getByText(/^Left open at sign-off \(\d+\)$/)).toBeVisible();

  // Open a left-open question: the read-only detail, with nothing to answer with.
  await page.getByRole('alert').getByRole('button', { name: /^Show / }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /^In which country is / })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm answer' })).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('log')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('finance lead: types a sentence on Invoices and sees the chips and the count', async ({ page }) => {
  await pickRole(page, /^Finance lead/);
  await throughOnboarding(page);
  await page.goto('/#/books');
  await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();

  // Search and filter may be open after the onboarding; hide it, then open it from the list's Search and filter field (decisions 208, 245): the cursor goes to its field.
  const chat = page.getByRole('complementary', { name: 'Search and filter' });
  if (await chat.isVisible().catch(() => false)) await chat.getByRole('textbox', { name: 'Search or give a command' }).press('Escape');
  await page.locator('.ds-list__toolbar').getByRole('button', { name: /^Search and filter/ }).click();
  await expect(chat).toBeVisible();
  await expect(chat.getByRole('textbox', { name: 'Search or give a command' })).toBeFocused();
  await chat.getByRole('textbox', { name: 'Search or give a command' }).fill('show me all credit notes over 1.000 € from March to June');
  await chat.getByRole('button', { name: 'Send' }).click();

  // What was understood, as chips, in the chat and on the screen.
  const reply = chat.getByRole('article').filter({ hasText: 'Done. Invoices now shows this view.' });
  await expect(reply).toBeVisible();
  const understood = reply.getByRole('list', { name: 'What I understood' });
  await expect(understood).toContainText('Amount: over 1.000');
  await expect(understood).toContainText('1 Mar 2026 to 30 Jun 2026');
  const onScreen = page.getByRole('list', { name: 'Active filters' });
  await expect(onScreen).toContainText('From 01.03.2026');
  await expect(onScreen).toContainText('Until 30.06.2026');

  // The count in the chat is the count under the table.
  const text = await reply.innerText();
  const count = /Matches\s*([\d.,]+)/.exec(text)?.[1];
  expect(count).toBeTruthy();
  await expect(page.getByText(new RegExp(`^${count} credit notes`))).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Credit notes/ })).toHaveAttribute('aria-selected', 'true');

  // Hide it with Escape: no floating button stays behind, and Ctrl+K brings it back.
  await chat.getByRole('textbox', { name: 'Search or give a command' }).press('Escape');
  await expect(chat).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open search and filter' })).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('complementary', { name: 'Search and filter' })).toBeVisible();
});
