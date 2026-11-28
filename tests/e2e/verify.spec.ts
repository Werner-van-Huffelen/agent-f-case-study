import { throughOnboarding } from './onboarding';
import { signInAs } from './signin';
import { expect, test, type Locator, type Page } from '@playwright/test';

// Keyboard, focus and reduced-motion verification across the three roles. 
// Every check is a soft expectation named by role, screen and check, so one run lists every failure and never prints customer data.

test.use({ reducedMotion: 'reduce' });

function record(role: string, screen: string, check: string, ok: boolean, detail = '') {
  expect.soft(ok, `[${role}] ${screen}: ${check}${detail ? ` (${detail})` : ''}`).toBe(true);
}

const SIDEBAR_SCREENS = /^(To review|Decision record|Invoices|Bank|Accounts|Customers|Suppliers|VAT|Hand it over)/;

type ScreenDef = { id: string; hash: string; nav: RegExp };

const SCREENS_FULL: ScreenDef[] = [
  { id: 'Home', hash: '#/home', nav: /^Home$/ },
  { id: 'To review', hash: '#/decisions', nav: /^To review/ },
  { id: 'Invoices', hash: '#/books', nav: /^Invoices/ },
  { id: 'Bank', hash: '#/bank', nav: /^Bank/ },
  { id: 'Accounts', hash: '#/accounts', nav: /^Accounts/ },
  { id: 'Customers', hash: '#/customers', nav: /^Customers/ },
  { id: 'Suppliers', hash: '#/suppliers', nav: /^Suppliers/ },
  { id: 'VAT', hash: '#/vat', nav: /^VAT/ },
  { id: 'Hand it over', hash: '#/handover', nav: /^Hand it over/ },
];

const SCREENS_TAX: ScreenDef[] = SCREENS_FULL.map((screen) =>
  screen.id === 'To review' ? { id: 'Decision record', hash: '#/decisions', nav: /^Decision record/ } : screen,
);

const ROLES = [
  { name: 'finance lead', pick: /^Finance lead/, screens: SCREENS_FULL },
  { name: 'tax advisor', pick: /^Tax advisor/, screens: SCREENS_TAX },
  { name: 'managing director', pick: /^Managing director/, screens: [SCREENS_FULL[0]] },
];

const FOCUSABLE = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=menuitem], [role=menuitemradio]';

async function startRole(page: Page, pick: RegExp) {
  await signInAs(page, pick);
  await throughOnboarding(page);
}

/** Opens a screen from the sidebar when the role has it there, otherwise by its address. */
async function openScreen(page: Page, screen: ScreenDef): Promise<'sidebar' | 'address'> {
  const link = page.locator('nav, [role=navigation]').getByRole('button', { name: screen.nav }).first();
  let how: 'sidebar' | 'address' = 'address';
  if (await link.isVisible({ timeout: 1500 }).catch(() => false)) {
    await link.click();
    how = 'sidebar';
  } else {
    await page.goto(`/${screen.hash}`);
  }
  // The review opens with how it works the first time after the onboarding (decision 158): a person
  // reads it once; these checks skip it with its own button, by keyboard as by mouse.
  const skipIntro = page.getByRole('button', { name: 'Skip the intro' });
  if (await skipIntro.isVisible({ timeout: 800 }).catch(() => false)) await skipIntro.click();
  return how;
}

/** Presses Tab until the target has focus. Returns false when Tab never reaches it. */
async function tabUntil(page: Page, target: Locator, max = 300): Promise<boolean> {
  const handle = target.first();
  for (let i = 0; i < max; i++) {
    // The locator is resolved on each check, so a control that the screen re-renders is still found.
    const hit = (await handle.count()) > 0 && (await handle.evaluate((el) => el === document.activeElement).catch(() => false));
    if (hit) return true;
    await page.keyboard.press('Tab');
  }
  return false;
}

/** Walks every Tab stop once, checking the focus style, then lists clickable controls Tab never reached. */
async function checkKeyboard(page: Page, role: string, screen: string) {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  const stops = new Map<string, { tag: string; styled: boolean; viaWrapper: boolean; cls: string }>();
  for (let i = 0; i < 300; i++) {
    await page.keyboard.press('Tab');
    const step = await page.evaluate(() => {
      const w = window as unknown as { __verifySeq?: number };
      w.__verifySeq = w.__verifySeq ?? 1;
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el === document.documentElement) return null;
      if (!el.dataset.vid) el.dataset.vid = String(w.__verifySeq++);
      const ringOn = (node: HTMLElement) => {
        const style = getComputedStyle(node);
        return style.outlineStyle !== 'none' || style.boxShadow !== 'none';
      };
      const own = ringOn(el);
      // A wrapper can draw the ring for the control inside it (for example on :focus-within); that counts, and is noted.
      let viaWrapper = false;
      let node: HTMLElement | null = el.parentElement;
      for (let depth = 0; !own && !viaWrapper && node && depth < 3; depth++, node = node.parentElement) {
        viaWrapper = ringOn(node);
      }
      return {
        vid: el.dataset.vid,
        tag: el.tagName.toLowerCase(),
        styled: own || viaWrapper,
        viaWrapper: !own && viaWrapper,
        cls: String(el.className).split(' ')[0].slice(0, 40),
      };
    });
    if (!step) continue;
    if (stops.has(step.vid)) break;
    stops.set(step.vid, { tag: step.tag, styled: step.styled, viaWrapper: step.viaWrapper, cls: step.cls });
  }
  const values = [...stops.values()];
  const unstyled = values.filter((stop) => !stop.styled);
  const names = [...new Set(unstyled.map((stop) => `${stop.tag}.${stop.cls}`))].join(', ');
  const wrapped = values.filter((stop) => stop.viaWrapper).length;
  record(role, screen, 'Tab stops show a focus style', unstyled.length === 0, `${values.length} stops, ${unstyled.length} without outline or box-shadow${names ? `: ${names}` : ''}${wrapped ? `; ${wrapped} ring drawn by a wrapper` : ''}`);

  const unreached = await page.evaluate((selector) => {
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((el) => {
        if (el.getClientRects().length === 0) return false;
        if ((el as HTMLButtonElement).disabled) return false;
        if (el.closest('[aria-hidden=true], [inert]')) return false;
        // Roving-tabindex groups (radios, tabs, menu items) are reached with the arrow keys; only the group's entry point is a Tab stop.
        if (el.tabIndex < 0 && el.matches('[role=radio], [role=menuitemradio], [role=tab], [role=menuitem]')) return false;
        return !el.dataset.vid;
      })
      .map((el) => `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}`);
  }, FOCUSABLE);
  record(role, screen, 'every clickable control is reachable by Tab', unreached.length === 0, unreached.length ? `${unreached.length} not reached: ${[...new Set(unreached)].join(' | ')}` : '');
}

async function checkScreenBasics(page: Page, role: string, screen: string) {
  const blocked = await page.getByRole('heading', { name: 'Not available for your role' }).isVisible().catch(() => false);
  record(role, screen, 'screen opens for this role', !blocked);
  const heading = await page.getByRole('heading', { level: 1 }).first().isVisible().catch(() => false);
  record(role, screen, 'screen has a visible heading', heading);
}

async function checkPersonalData(page: Page, role: string, screen: string) {
  const text = await page.locator('body').innerText();
  record(role, screen, 'no IBAN pattern in page text', !/[A-Z]{2}\d{2}[A-Z0-9]{10,}/.test(text));
  record(role, screen, 'no e-mail pattern in page text', !/@[a-z0-9-]+\./i.test(text));
}

async function runScreens(page: Page, role: { name: string; screens: ScreenDef[] }, personal: boolean) {
  for (const screen of role.screens) {
    try {
      const how = await openScreen(page, screen);
      if (how === 'address') record(role.name, screen.id, 'listed in the sidebar for this role', false, 'opened by address only');
      await checkScreenBasics(page, role.name, screen.id);
      await checkKeyboard(page, role.name, screen.id);
      if (personal) await checkPersonalData(page, role.name, screen.id);
    } catch (error) {
      record(role.name, screen.id, 'screen could be checked', false, (error as Error).message.split('\n')[0]);
    }
  }
}

async function reducedMotionOn(page: Page) {
  return page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
}

test.describe('finance lead', () => {
  test.setTimeout(300_000);
  const role = ROLES[0];

  test('all screens: focus styles, reachability, reduced motion', async ({ page }) => {
    await startRole(page, role.pick);
    record(role.name, 'all', 'reduced motion is on', await reducedMotionOn(page));
    await runScreens(page, role, false);
  });

  // Each flow starts from a fresh browser state, so an earlier step cannot change what this one sees.
  test('search on Invoices: Control+K, type, Enter, Escape', async ({ page }) => {
    await startRole(page, role.pick);

    // Search and filter: Control+K on Invoices, type, Enter, then Escape (decision 208).
    try {
      await openScreen(page, SCREENS_FULL[2]);
      await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();
      // It may already be open after the onboarding: start from closed, as someone who wants to open it.
      const already = page.getByRole('complementary', { name: 'Search and filter' });
      if (await already.isVisible({ timeout: 1000 }).catch(() => false)) {
        await already.getByRole('textbox', { name: 'Search or give a command' }).press('Escape');
        await already.waitFor({ state: 'hidden' });
      }
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.setAttribute('data-verify-opener', '1'));
      await page.keyboard.press('Control+k');
      const guide = page.getByRole('complementary', { name: 'Search and filter' });
      if (!(await guide.isVisible({ timeout: 2000 }).catch(() => false))) {
        await page.keyboard.press('Meta+k');
      }
      const opened = await guide.isVisible({ timeout: 3000 }).catch(() => false);
      record(role.name, 'Invoices', 'Control+K opens search and filter', opened);
      if (opened) {
        const field = guide.getByRole('textbox', { name: 'Search or give a command' });
        const focusedOnOpen = await field.evaluate((el) => el === document.activeElement).catch(() => false);
        record(role.name, 'Invoices', 'chat field has focus when opened', focusedOnOpen);
        if (!focusedOnOpen) await field.focus();
        await page.keyboard.type('invoices over 20.000 € from March to June');
        await page.keyboard.press('Enter');
        const replied = await expect
          .poll(() => guide.innerText(), { timeout: 10_000 })
          .toMatch(/Done\. Invoices now shows this view/)
          .then(() => true)
          .catch(() => false);
        record(role.name, 'Invoices', 'reply appears in the chat', replied);
        const chips = await page.getByRole('list', { name: 'Active filters' }).isVisible({ timeout: 8000 }).catch(() => false);
        record(role.name, 'Invoices', 'filter chips appear on the table', chips);
        await field.press('Escape');
        const closed = await guide.isHidden({ timeout: 3000 }).catch(() => false);
        record(role.name, 'Invoices', 'Escape closes the chat', closed);
        // Focus goes back once the drawer has closed, a moment after it hides (decision 224: it starts closed now).
        const focusBack = await page
          .waitForFunction(() => {
            const active = document.activeElement as HTMLElement | null;
            if (!active || active === document.body) return false;
            return active.matches('[data-verify-opener]') || active.matches('.ds-page-header__search');
          }, undefined, { timeout: 1500 })
          .then(() => true)
          .catch(() => false);
        record(role.name, 'Invoices', 'focus returns after Escape', focusBack);
      }
    } catch (error) {
      record(role.name, 'Invoices', 'chat check could be run', false, (error as Error).message.split('\n')[0]);
    }

  });

  test('To review: keyboard only, answer the first question with Enter', async ({ page }) => {
    await startRole(page, role.pick);
    // To review: keyboard only, start the thread, answer the first question with Enter.
    try {
      await openScreen(page, SCREENS_FULL[1]);
      const start = page.getByRole('button', { name: /^Start the review$/ });
      const reachedStart = await tabUntil(page, start);
      record(role.name, 'To review', 'start button reachable by Tab', reachedStart);
      if (reachedStart) await page.keyboard.press('Enter');
      await expect(page.getByRole('log')).toBeVisible({ timeout: 8000 });

      // The first question's answer is the suggested one in the group above the chatbox.
      const answer = page.getByRole('group', { name: 'Your answer' }).getByRole('button').first();
      const reachedAnswer = await tabUntil(page, answer);
      record(role.name, 'To review', 'first answer reachable by Tab', reachedAnswer);
      await page.keyboard.press('Enter');

      const answeredRow = await page
        .getByRole('button', { name: /^Undo/ })
        .isVisible({ timeout: 6000 })
        .catch(() => false);
      record(role.name, 'To review', 'answered row appears after Enter', answeredRow);

      await page.waitForTimeout(400);
      // Focus goes to the suggested answer above the chatbox for the new question.
      const movedFocus = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        return !!active && active.matches('[data-autofocus]') && active.closest('.ds-review__suggestions') !== null;
      });
      record(role.name, 'To review', 'focus moves to the suggested answer of the next question', movedFocus);
    } catch (error) {
      record(role.name, 'To review', 'keyboard review flow could be run', false, (error as Error).message.split('\n')[0]);
    }
  });
});

test.describe('tax advisor', () => {
  test.setTimeout(300_000);
  const role = ROLES[1];

  test('decision record and books, focus, chat, no personal data', async ({ page }) => {
    await startRole(page, role.pick);
    record(role.name, 'all', 'reduced motion is on', await reducedMotionOn(page));
    await runScreens(page, role, true);

    // Decision record: before sign-off only the progress, nothing to open and nothing to answer with.
    try {
      await openScreen(page, SCREENS_TAX[1]);
      await expect(page.getByText(/still being reviewed/)).toBeVisible();
      await expect(page.getByRole('button', { name: /Open$/ })).toHaveCount(0);
      const decideControls = await page.getByRole('button', { name: 'Confirm answer' }).count()
        + await page.getByRole('radio').count()
        + await page.getByRole('log').count()
        + await page.getByRole('textbox').count();
      record(role.name, 'Decision record', 'no decide controls before sign-off', decideControls === 0, `${decideControls} found`);
    } catch (error) {
      record(role.name, 'Decision record', 'record could be opened', false, (error as Error).message.split('\n')[0]);
    }

    // Search and filter on Invoices, opened with Control+K.
    try {
      await openScreen(page, SCREENS_TAX[2]);
      await page.keyboard.press('Control+k');
      const guide = page.getByRole('complementary', { name: 'Search and filter' });
      if (!(await guide.isVisible({ timeout: 2000 }).catch(() => false))) await page.keyboard.press('Meta+k');
      const opened = await guide.isVisible({ timeout: 3000 }).catch(() => false);
      record(role.name, 'Invoices', 'Control+K opens search and filter', opened);
      if (opened) {
        const field = guide.getByRole('textbox', { name: 'Search or give a command' });
        if (!(await field.evaluate((el) => el === document.activeElement).catch(() => false))) await field.focus();
        await page.keyboard.type('invoices over 20.000 € from March to June');
        await page.keyboard.press('Enter');
        const replied = await expect.poll(() => guide.innerText(), { timeout: 10_000 }).toMatch(/Done\. Invoices now shows this view/).then(() => true).catch(() => false);
        record(role.name, 'Invoices', 'reply appears in the chat', replied);
        await field.press('Escape');
        record(role.name, 'Invoices', 'Escape closes the chat', await guide.isHidden({ timeout: 3000 }).catch(() => false));
      }
    } catch (error) {
      record(role.name, 'Invoices', 'chat check could be run', false, (error as Error).message.split('\n')[0]);
    }
  });
});

test.describe('managing director', () => {
  test.setTimeout(180_000);
  const role = ROLES[2];

  test('only the overview is reachable', async ({ page }) => {
    await startRole(page, role.pick);
    record(role.name, 'all', 'reduced motion is on', await reducedMotionOn(page));

    const sidebarNames = await page.locator('nav, [role=navigation]').getByRole('button').allInnerTexts();
    const otherScreens = sidebarNames.filter((name) => SIDEBAR_SCREENS.test(name.trim()));
    record(role.name, 'sidebar', 'no screens other than the overview in the sidebar', otherScreens.length === 0, `${otherScreens.length} listed`);

    for (const screen of SCREENS_FULL.slice(1)) {
      await page.goto(`/${screen.hash}`);
      const blocked = await page.getByRole('heading', { name: 'Not available for your role' }).isVisible({ timeout: 4000 }).catch(() => false);
      record(role.name, screen.id, 'address shows Not available for your role', blocked);
    }

    await page.goto('/#/home');
    await runScreens(page, { name: role.name, screens: [SCREENS_FULL[0]] }, false);
  });
});
