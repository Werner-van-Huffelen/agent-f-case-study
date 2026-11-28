// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../src/app/App';
import { storageKey } from '../../src/app/state';
import type { AppState } from '../../src/app/state';
import { AppStateProvider, useApp } from '../../src/app/AppState';
import { groupDecisions } from '../../src/domain';
import { ProfileProvider, createTranslator, loadProfile, resolvePriorityRules } from '../../src/profile';
import { fakeStorage, loadBooksOnce, savedAs } from './helpers';

const NORDLICHT = 'nordlicht';
const goTo = (hash: string) => window.history.replaceState(null, '', hash || window.location.pathname);

const setWindowWidth = (width: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  fireEvent(window, new Event('resize'));
};

beforeEach(() => {
  setWindowWidth(1920); // a wide window, where opening the guide leaves the sidebar alone
  goTo('');
  document.documentElement.removeAttribute('style');
  window.localStorage.clear(); // the arrival remembers that it was seen, and plays again from a clean start
});
afterEach(cleanup);

const savedOf = (storage: ReturnType<typeof fakeStorage>, customer = NORDLICHT): AppState => JSON.parse(storage.data[storageKey(customer)]);

async function renderApp(props: Partial<Parameters<typeof App>[0]> = {}) {
  const view = render(<App load={loadBooksOnce} {...props} />);
  return view;
}

const button = (name: RegExp | string) => screen.findByRole('button', { name });

/** The customer's own words for a key, so a test says "the text of this key" where the words are not the point. */
const copy = (key: string, params?: Record<string, string | number>) => createTranslator(loadProfile(NORDLICHT), { dev: false }).t(key, params);

const NOW = '2026-11-26T10:00:00.000Z';
const profileRules = () => resolvePriorityRules(loadProfile(NORDLICHT));
/** Every question in the books answered with its first option, as the finance lead. */
const everythingAnswered = async (): Promise<AppState['decisions']> => {
  const books = await loadBooksOnce();
  return Object.fromEntries(books.decisions.map((d) => [d.id, { option: d.options[0].id, by: 'finance_lead', at: NOW }]));
};
const groupHash = (id: string) => `#/decisions/${encodeURIComponent(id)}`;

/** Through the onboarding overlay (decision 146) to its end, then Start review or Skip for now. */
/** Reduced motion, so the onboarding's loads have already played and Next is there (decision 202). */
const reducedMotion = () =>
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
  });

async function throughOverlay(end: RegExp | 'Skip for now' = /^Start with the \d+ that matter most$/) {
  const dialog = () => within(screen.getByRole('dialog'));
  fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: "Let's go" }));
  // Next shows once the loads have played (decision 202); the tests ask for reduced motion, so they have.
  fireEvent.click(dialog().getByRole('button', { name: 'Next' }));
  fireEvent.click(dialog().getByRole('button', { name: 'Looks alright' }));
  fireEvent.click(dialog().getByRole('button', { name: 'Later' }));
  fireEvent.click(dialog().getByRole('button', { name: end }));
  // The review opens with how it works the first time (decision 158).
  if (end !== 'Skip for now') fireEvent.click(await screen.findByRole('button', { name: 'Skip the intro' }));
}

/** Signs in (decision 182): any e-mail and password work; a team member's address signs in as them. */
async function signIn(email = 'someone@example.com') {
  fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'anything' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('signing in (step 0)', () => {
  it('asks for an e-mail and a password, with the company named', async () => {
    await renderApp({ storage: fakeStorage() });
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Your books for Nordlicht Werkzeuge GmbH are waiting.')).toBeTruthy();
    expect(screen.getByText(/any e-mail and password work/)).toBeTruthy();
  });

  it('says what is missing and stays put when a field is empty', async () => {
    await renderApp({ storage: fakeStorage() });
    fireEvent.click(await button('Sign in'));
    expect(screen.getByText('Enter your e-mail.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(window.location.hash).toBe('#/welcome');
  });

  it('shows no shell before signing in, whatever the address says', async () => {
    goTo('#/home');
    await renderApp({ storage: fakeStorage() });
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(window.location.hash).toBe('#/welcome');
  });

  it('signs any address in as the finance lead, completes the step and goes home, with the onboarding over it (decision 146)', async () => {
    const storage = fakeStorage();
    await renderApp({ storage });
    await signIn();
    expect(await screen.findByRole('heading', { level: 2, name: 'Welcome, Dwight' })).toBeTruthy();
    expect(window.location.hash).toBe('#/home');
    await waitFor(() => expect(savedOf(storage)).toMatchObject({ role: 'finance_lead', completed: [0] }));
    // The password is never kept.
    expect(JSON.stringify(storage.data)).not.toContain('anything');
  });

  it("signs a team member's address in as them: the managing director gets the one overview screen", async () => {
    await renderApp({ storage: fakeStorage() });
    await signIn('Michael.Scott@nordlicht.example');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your books' })).toBeTruthy();
    expect(window.location.hash).toBe('#/home');
  });
});

describe('the shell', () => {
  it('has the sidebar with counts from the books, the progress card, no top bar, and the role at the bottom of the sidebar', async () => {
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0] }) });
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull(); // no top bar: each screen has its own header
    expect(screen.getByRole('complementary', { name: 'Sidebar navigation' })).toBeTruthy(); // the sidebar's own landmark
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull(); // the guide opens after the arrival
    expect(screen.getByText('Getting started')).toBeTruthy();
    expect(within(screen.getByRole('complementary', { name: 'Sidebar navigation' })).getByText('0 of 5 done')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^To review/ }).textContent).toMatch(/2 do now/);
    expect(within(screen.getByRole('complementary', { name: 'Sidebar navigation' })).getByText('Finance lead')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'You are here' })).toBeNull(); // no breadcrumb
  });

  it('puts the sidebar straight on the canvas and the content in one white card', async () => {
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] }) });
    await screen.findByRole('heading', { level: 1 });
    const css = readFileSync(resolve(__dirname, '../../src/components/AppShell/AppShell.css'), 'utf8');
    const rule = (selector: string) => css.match(new RegExp(`\\n${selector.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule('.ds-shell__sidebar')).not.toMatch(/border:/);
    for (const selector of ['.ds-shell__main', '.ds-shell__panel']) {
      expect(rule(selector), selector).toMatch(/background-color: var\(--ds-content\)/);
      expect(rule(selector), selector).toMatch(/border: 1px solid/);
      expect(rule(selector), selector).toMatch(/border-radius: 16px/);
    }
    expect(readFileSync(resolve(__dirname, '../../src/styles/theme.css'), 'utf8')).toMatch(/--ds-content: #ffffff;/);
  });

  it('gives each screen its own header with title, one line and the search, which opens Search and filter (decision 208)', async () => {
    goTo('#/books');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] }) });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const header = heading.closest('.ds-page-header') as HTMLElement;
    expect(header.querySelector('.ds-page-header__subtitle')!.textContent!.length).toBeGreaterThan(0);
    expect(within(header).getByText('⌘K')).toBeTruthy();
    // The guide is the floating chat, not a header button (decision 129).
    expect(within(header).queryByRole('button', { name: 'Ask your guide' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();
    fireEvent.click(within(header).getByRole('button', { name: /Search/ }));
    expect(await screen.findByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull(); // no palette any more
  });

  it('keeps home bare: the welcome and its line, no search and no button in the header (decision 144)', async () => {
    goTo('#/home');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] }) });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Welcome, Dwight' });
    const header = heading.closest('.ds-page-header') as HTMLElement;
    expect(within(header).queryByRole('button')).toBeNull();
  });

  it('gives the review no search field: it asks in its own chatbox (decision 208)', async () => {
    goTo('#/decisions');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3, 4] }) });
    const heading = await screen.findByRole('heading', { level: 1, name: 'To review' });
    const header = heading.closest('.ds-page-header') as HTMLElement;
    expect(within(header).queryByRole('button', { name: /Search/ })).toBeNull();
  });

  it.each([
    ['#/books', 'Invoices'],
    ['#/handover', 'Hand it over'],
  ])('renders its own header with title, one line, search and the guide on %s', async (hash, title) => {
    goTo(hash);
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3, 4] }) });
    const heading = await screen.findByRole('heading', { level: 1, name: title });
    const header = heading.closest('.ds-page-header') as HTMLElement;
    expect(screen.getByRole('main').contains(header)).toBe(true);
    expect(header.querySelector('.ds-page-header__subtitle')!.textContent!.length).toBeGreaterThan(0);
    expect(within(header).getByRole('button', { name: /Search/ })).toBeTruthy();
    expect(within(header).queryByRole('button', { name: 'Ask your guide' })).toBeNull();
  });

  it('shows a back link, not a breadcrumb, on a level below the list', async () => {
    const books = await loadBooksOnce();
    const first = groupDecisions(books, profileRules())[0];
    goTo(groupHash(first.id));
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'tax_advisor', completed: [0, 1, 2], signedOff: { by: 'finance_lead', at: '2026-11-26T11:00:00.000Z' } }) });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('navigation', { name: 'You are here' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.detail.back') }));
    expect(window.location.hash).toBe('#/decisions');
  });

  it('gives the finance lead Home, To review, and the three sections with their items, and nothing for found-while-checking', async () => {
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] }) });
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    expect(sidebar.getByRole('button', { name: /^Home/ })).toBeTruthy();
    expect(sidebar.getByRole('button', { name: /^To review/ }).textContent).toContain('2 do now');
    const names = (group: string) => within(sidebar.getByRole('group', { name: group })).getAllByRole('button').map((b) => b.textContent);
    expect(names('Books')).toEqual(['Invoices', 'Bank', 'Accounts']);
    expect(names('Contacts')).toEqual(['Customers', 'Suppliers']);
    expect(names('Reports')).toEqual(['VAT', 'Hand it over']);
    expect(sidebar.queryByRole('button', { name: /Found while checking/ })).toBeNull();
    expect(sidebar.queryByRole('button', { name: /^Tax/ })).toBeNull(); // no tier children any more
  });

  it('calls it the Decision record for a role that cannot decide, with what was decided', async () => {
    const decisions = { a: { option: 'accept', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' }, b: { option: 'accept', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' } };
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'tax_advisor', completed: [0, 1, 2], decisions }) });
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    expect(sidebar.getByRole('button', { name: /^Decision record/ }).textContent).toContain('2 decided');
    expect(sidebar.queryByRole('button', { name: /^To review/ })).toBeNull();
    expect(within(sidebar.getByRole('group', { name: 'Reports' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['VAT', 'Hand it over']);
  });

  it('shows the managing director Home only', async () => {
    goTo('#/home');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'owner', completed: [0, 1, 2] }) });
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    expect(sidebar.getByRole('button', { name: /^Home/ })).toBeTruthy();
    expect(sidebar.queryByRole('group')).toBeNull();
    expect(sidebar.queryByRole('button', { name: /Hand it over/ })).toBeNull();
    expect(sidebar.getAllByRole('navigation').flatMap((n) => within(n).queryAllByRole('button'))).toHaveLength(1);
  });

  it.each([
    ['bank', 'Bank'],
    ['accounts', 'Accounts'],
    ['customers', 'Customers'],
    ['suppliers', 'Suppliers'],
    ['vat', 'VAT'],
  ])('opens %s from the sidebar and survives a reload', async (view, title) => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3, 4, 5] });
    goTo('#/home');
    const first = await renderApp({ storage });
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    fireEvent.click(sidebar.getByRole('button', { name: new RegExp(`^${title}$`) }));
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(window.location.hash).toBe(`#/${view}`);
    first.unmount();
    await renderApp({ storage });
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(window.location.hash).toBe(`#/${view}`);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull(); // not an onboarding step
  });

  it("shows the example customer's own words in its sidebar", async () => {
    const storage = savedAs('example-saas', { role: 'finance_lead', completed: [0, 1, 2] });
    await renderApp({ storage, search: '?customer=example-saas' });
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    expect(within(sidebar.getByRole('group', { name: 'Contacts' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Clients', 'Vendors']);
  });

  it('opens Search and filter from the header field and from ⌘K, also where the header has no field (decision 208)', async () => {
    goTo('#/books');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] }) });
    fireEvent.click(await button(/^Search/));
    expect(await screen.findByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(await screen.findByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
  });

  it('moves through the onboarding with the screens\' own buttons, the guide opens after the arrival, and progress counts', async () => {
    reducedMotion();
    const storage = fakeStorage();
    const first = await renderApp({ storage });
    await signIn();

    // 1 and 2: the onboarding over home plays the loads, shows the figures and the company, and starts the review
    expect(await screen.findByRole('heading', { level: 2, name: 'Welcome, Dwight' })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();
    await throughOverlay();
    // The guide opens after the arrival (it is remembered), but not beside the review: that is a conversation of its own.
    await waitFor(() => expect(savedOf(storage).guideOpen).toBe(true));
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();

    // 3 the questions: a finance lead with open questions sees the inbox, and the step is reached, not done
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/decisions/));
    await waitFor(() => expect(savedOf(storage).completed).toEqual([0, 1, 2]));
    expect(await screen.findByText('2 of 5 done')).toBeTruthy();
    first.unmount();

    // 3 to 5, after the questions were answered (a reload with the answers saved)
    const answered = await everythingAnswered();
    const second = fakeStorage({ [storageKey(NORDLICHT)]: JSON.stringify({ ...savedOf(storage), decisions: answered }) });
    goTo('#/decisions');
    await renderApp({ storage: second });
    fireEvent.click(await within(await screen.findByRole('main')).findByRole('button', { name: copy('review.end.handover') }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoices' })).toBeTruthy(); // 4 the books: the step is done when a figure's lineage is opened
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Open receivables/ }));
    await screen.findByRole('complementary', { name: 'Where this number comes from' });
    fireEvent.click(await button('Continue'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hand it over' })).toBeTruthy(); // 5 the hand-over
    fireEvent.click(screen.getByRole('button', { name: 'Sign off the books' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sign off' }));
    await waitFor(() => expect(savedOf(second).completed).toEqual([0, 1, 2, 3, 4, 5]));
    expect(savedOf(second).signedOff).toMatchObject({ by: 'finance_lead' });
    expect(screen.getByRole('status').textContent).not.toContain('Finance lead (Finance lead)');
    expect(screen.getByRole('status').textContent).toMatch(/Dwight Schrute \(Finance lead\) signed off on/); // the person from the company details (decision 157)
    expect(screen.queryByText('Getting started')).toBeNull(); // all done: the card goes away
  });

  it('floats the chat over the content on every screen but the review, and keeps the lineage beside it', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], guideOpen: true });
    goTo('#/home');
    await renderApp({ storage });
    const chat = await screen.findByRole('complementary', { name: 'Search and filter' });
    expect(chat.className).toContain('ds-chat');
    expect(chat.closest('.ds-shell__overlay')).toBeTruthy();
    expect(document.querySelector('.ds-shell__main')!.className).toContain('ds-shell__main--overlay-open');

    // a number opens its lineage in the side column; the chat stays where it was
    fireEvent.click((await screen.findAllByRole('button', { name: /^Debits/ }))[0]);
    const lineage = await screen.findByRole('complementary', { name: 'Where this number comes from' });
    expect(lineage.className).toContain('ds-shell__panel--side');
    expect(screen.getByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
    fireEvent.click(within(lineage).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Where this number comes from' })).toBeNull());
    expect(screen.getByRole('complementary', { name: 'Search and filter' })).toBeTruthy();

    // The review has its own chatbox: no floating chat and no chat button there.
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Sidebar navigation' })).getByRole('button', { name: /^To review/ }));
    await screen.findByRole('heading', { level: 1, name: 'To review' });
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();
    expect(document.querySelector('.ds-shell__overlay')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open search and filter' })).toBeNull();
    expect(screen.getByRole('textbox', { name: copy('review.ask.label') })).toBeTruthy();
  });

  it('closes the lineage panel with Escape, returns focus to the amount and leaves the chat as it was', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], guideOpen: false });
    goTo('#/home');
    await renderApp({ storage });
    const opener = (await screen.findAllByRole('button', { name: /^Debits/ }))[0];
    opener.focus();
    fireEvent.click(opener);
    await screen.findByRole('complementary', { name: 'Where this number comes from' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Where this number comes from' })).toBeNull());
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull(); // still hidden
    expect(document.activeElement).toBe(opener);
  });

  it('hides and shows the chat, and remembers it', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], guideOpen: true });
    await renderApp({ storage });
    const chat = await screen.findByRole('complementary', { name: 'Search and filter' });
    fireEvent.click(within(chat).getByRole('button', { name: 'Hide search and filter' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());
    expect(savedOf(storage).guideOpen).toBe(false);
    expect(screen.queryByRole('button', { name: 'Open search and filter' })).toBeNull(); // no floating bar (decision 208)
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(await screen.findByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
    expect(savedOf(storage).guideOpen).toBe(true);
  });

  it('switches role from an overlay on the role in the sidebar, in two clicks, and keeps the progress', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2], step: 2 });
    goTo('#/home');
    await renderApp({ storage });
    // The role at the bottom of the sidebar opens an overlay with every role.
    fireEvent.click(await button(/switch role/));
    expect(screen.getByRole('menu', { name: 'Switch role' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Tax advisor/ }));
    expect(screen.queryByRole('menu', { name: 'Switch role' })).toBeNull();
    // The tax advisor can see home too, so the view stays.
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Angela' })).toBeTruthy();
    await waitFor(() => expect(savedOf(storage)).toMatchObject({ role: 'tax_advisor', completed: [0, 1, 2] }));
    expect(within(screen.getByRole('complementary', { name: 'Sidebar navigation' })).getByText('Tax advisor')).toBeTruthy();
  });

  it('starts the walkthrough again', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2], step: 2 });
    goTo('#/home');
    await renderApp({ storage });
    fireEvent.click(await button(/switch role/));
    expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull(); // not in the footer any more
    fireEvent.click(screen.getByRole('menuitem', { name: 'Start again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    await waitFor(() => expect(savedOf(storage)).toMatchObject({ role: null, completed: [], decisions: {} }));
  });
});

describe('resuming', () => {
  it('lands on the screen in the address after a reload', async () => {
    goTo('#/books');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3] }) });
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoices' })).toBeTruthy();
    expect(window.location.hash).toBe('#/books');
  });

  it('lands on home when the address names no screen, and writes it to the address (decision 145)', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] });
    await renderApp({ storage });
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Dwight' })).toBeTruthy();
    expect(window.location.hash).toBe('#/home');
  });

  it('survives a reload: render again with the same storage', async () => {
    reducedMotion();
    const storage = fakeStorage();
    const first = await renderApp({ storage });
    await signIn();
    await throughOverlay(); // arrival done
    await screen.findByText('2 of 5 done');
    first.unmount();

    await renderApp({ storage }); // the address still says #/home
    expect(await screen.findByText('2 of 5 done')).toBeTruthy();
    expect(window.location.hash).toMatch(/^#\/decisions/);
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull(); // the review has its own conversation
    expect(savedOf(storage).guideOpen).toBe(true);
  });

  it('ignores an address that names no screen', async () => {
    goTo('#/nowhere');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0] }) });
    expect(await screen.findByRole('heading', { level: 1, name: /^Welcome, / })).toBeTruthy();
    expect(window.location.hash).toBe('#/home');
  });

  it('follows the back button', async () => {
    goTo('#/home');
    await renderApp({ storage: savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3, 4, 5] }) });
    await screen.findByRole('heading', { level: 1, name: 'Welcome, Dwight' });
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Sidebar navigation' })).getByRole('button', { name: /^Invoices/ }));
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    window.history.back();
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Dwight' })).toBeTruthy();
  });
});

describe('decisions and who can take them', () => {
  const preloaded = (role: string, changes: Partial<AppState> = {}) => savedAs(NORDLICHT, { role, completed: [0, 1, 2], ...changes });

  it('lets a finance lead answer and undo, and the sidebar count follows', async () => {
    goTo('#/decisions');
    const storage = preloaded('finance_lead');
    await renderApp({ storage });
    expect((await button(/^To review/)).textContent).toContain('2 do now');

    // the first group is the missing country, with a suggestion: one click answers it
    fireEvent.click(await button(copy('review.start')));
    fireEvent.click(await button(/Germany/));
    await waitFor(() => expect(Object.keys(savedOf(storage).decisions)).toHaveLength(1));
    expect(Object.values(savedOf(storage).decisions)[0]).toMatchObject({ by: 'finance_lead', option: 'DE', at: expect.any(String), groupId: expect.any(String) });
    expect(screen.getByRole('button', { name: /^To review/ }).textContent).toContain('1 do now');

    // the answer is a readable row in the thread, and can be taken back until sign-off
    fireEvent.click(await button(/^Undo/));
    await waitFor(() => expect(savedOf(storage).decisions).toEqual({}));
    expect(screen.getByRole('button', { name: /^To review/ }).textContent).toContain('2 do now');
  });

  it('shows no undo once the books are signed off', async () => {
    const books = await loadBooksOnce();
    const group = groupDecisions(books, profileRules()).find((g) => g.kind === 'overpayment')!;
    const answered = Object.fromEntries(group.decisionIds.map((id) => [id, { option: 'keep_as_credit', by: 'finance_lead', at: NOW }]));
    goTo(groupHash(group.id));
    const storage = preloaded('finance_lead', { decisions: answered, signedOff: { by: 'finance_lead', at: '2026-11-26T11:00:00.000Z' } });
    await renderApp({ storage });
    expect(await screen.findByText(copy('review.signedOff'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Undo/  })).toBeNull();
  });

  it('gives the tax advisor only the progress before sign-off, and no decide controls', async () => {
    goTo('#/decisions');
    const storage = preloaded('tax_advisor');
    await renderApp({ storage });
    expect(await screen.findByRole('heading', { level: 1, name: 'Decision record' })).toBeTruthy();
    expect(screen.getByText(/still being reviewed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy('review.start') })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: copy('decisions.confirm') })).toBeNull();
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
    expect(savedOf(storage).decisions).toEqual({});
  });

  it('keeps the store from recording a decision or a sign-off for a role that cannot make one', () => {
    const results: Record<string, AppState> = {};
    function Probe({ role }: { role: string }) {
      const { state, actions } = useApp();
      useEffect(() => {
        actions.selectRole(role);
      }, [actions, role]);
      useEffect(() => {
        if (state.role === role) {
          actions.decide(['d1'], 'accept');
          actions.signOff();
        }
      }, [state.role, role, actions]);
      results[role] = state;
      return null;
    }
    for (const role of ['tax_advisor', 'owner', 'finance_lead']) {
      render(
        <ProfileProvider search="" defaultCustomer="nordlicht">
          <AppStateProvider storage={null} now={() => new Date('2026-11-26T10:00:00Z')}>
            <Probe role={role} />
          </AppStateProvider>
        </ProfileProvider>,
      );
    }
    expect(results.tax_advisor.decisions).toEqual({});
    expect(results.tax_advisor.signedOff).toBeNull();
    expect(results.owner.decisions).toEqual({});
    expect(results.finance_lead.decisions).toEqual({ d1: { option: 'accept', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' } });
    expect(results.finance_lead.signedOff).toEqual({ by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' });
  });

  it('tells the managing director calmly that decisions are not theirs to open', async () => {
    goTo('#/decisions');
    await renderApp({ storage: preloaded('owner') });
    expect(await screen.findByRole('heading', { name: 'Not available for your role' })).toBeTruthy();
    expect(screen.getByText(/The Managing director view doesn't include this screen/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Accept|Undo/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^To review/ })).toBeNull(); // not in the sidebar either
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Switch role' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
  });

  it('treats a role the profile does not define as the most restricted', async () => {
    goTo('#/decisions');
    await renderApp({ storage: preloaded('auditor') });
    expect(await screen.findByRole('heading', { name: 'Not available for your role' })).toBeTruthy();
    expect(screen.getByText(/The Auditor view/)).toBeTruthy();
  });
});

describe('the customer', () => {
  it('shows Nordlicht by default, with its brand', async () => {
    await renderApp({ storage: fakeStorage() });
    await screen.findByRole('heading', { level: 1 });
    expect(document.documentElement.style.getPropertyValue('--ds-brand')).toBe(loadProfile('nordlicht').brand.accent);
  });

  it('loads another profile and its brand with ?customer=', async () => {
    const other = loadProfile('example-saas');
    await renderApp({ storage: fakeStorage(), search: '?customer=example-saas' });
    expect(await screen.findByText(`Your books for ${other.displayName} are waiting.`)).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue('--ds-brand')).toBe(other.brand.accent);
    expect(document.documentElement.style.getPropertyValue('--ds-brand-dark')).toBe(other.brand.accentDark);
    expect(document.documentElement.lang).toBe(other.language);
  });

  it('keeps each customer\'s progress apart', async () => {
    const storage = fakeStorage();
    const first = await renderApp({ storage });
    await signIn();
    await screen.findByRole('heading', { level: 1, name: /^Welcome, / });
    first.unmount();
    goTo('');
    await renderApp({ storage, search: '?customer=example-saas' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(savedOf(storage, NORDLICHT)).toMatchObject({ role: 'finance_lead' });
    expect(savedOf(storage, 'example-saas')).toMatchObject({ role: null, completed: [] });
  });

  it('says so and shows the default when the customer asked for does not exist', async () => {
    await renderApp({ storage: fakeStorage(), search: '?customer=nobody' });
    expect(await screen.findByText('There is no version set up for "nobody"')).toBeTruthy();
    expect(screen.getByText(/You are looking at Nordlicht Werkzeuge GmbH instead/)).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue('--ds-brand')).toBe(loadProfile('nordlicht').brand.accent);
  });
});

describe('loading and failing (F14)', () => {
  it('shows a skeleton while the books load, then the sign-in', async () => {
    let resolve!: (books: Awaited<ReturnType<typeof loadBooksOnce>>) => void;
    const pending = new Promise<Awaited<ReturnType<typeof loadBooksOnce>>>((r) => (resolve = r));
    const load = () => pending;
    await renderApp({ storage: fakeStorage(), load });
    expect(screen.getByRole('status').textContent).toContain('Loading your books');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    resolve(await loadBooksOnce());
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows an error with a way to try again, then recovers', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(loadBooksOnce);
    await renderApp({ storage: fakeStorage(), load });
    expect(await screen.findByText("We couldn't load your books")).toBeTruthy();
    expect(screen.getByText(/Nothing in your books has changed/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('the role switcher', () => {
  it('closes with Escape and sends a role that cannot see the view to where it picks up', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2, 3], step: 3 });
    goTo('#/decisions');
    await renderApp({ storage });
    fireEvent.click(await button(/switch role/));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Switch role' })).toBeNull();
    fireEvent.click(await button(/switch role/));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Managing director/ }));
    // The managing director only sees welcome and home.
    expect(await screen.findByRole('heading', { level: 1, name: 'Your books' })).toBeTruthy();
  });
});

describe('the collapsible sidebar', () => {
  const saved = (changes: Partial<AppState> = {}) => savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], ...changes });
  const sidebar = () => document.querySelector('.ds-shell__sidebar') as HTMLElement;
  const isCollapsed = () => sidebar().classList.contains('ds-shell__sidebar--collapsed');
  const toggle = () => screen.getByRole('button', { name: /(Collapse|Expand) the menu/ });

  it('collapses to an icon rail and expands again, with labelled icons, counts and the role avatar', async () => {
    const storage = saved();
    await renderApp({ storage });
    await screen.findByRole('heading', { level: 1 });
    expect(isCollapsed()).toBe(false);
    expect(screen.getByText('Getting started')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }));
    expect(isCollapsed()).toBe(true);
    // Every item is still a labelled button, with its count; labels and the progress card are gone.
    const review = screen.getByRole('button', { name: /^To review/ });
    expect(review.querySelector('.ds-nav-item__rail-badge')).toBeTruthy();
    expect(screen.queryByText('Getting started')).toBeNull();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /switch role/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Expand the menu' })).toBeTruthy();
    await waitFor(() => expect(savedOf(storage).sidebarCollapsed).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Expand the menu' }));
    expect(isCollapsed()).toBe(false);
    expect(screen.getByText('Getting started')).toBeTruthy();
  });

  it('shows only the Agent F mark, with the company name beside it while expanded', async () => {
    await renderApp({ storage: saved() });
    await screen.findByRole('heading', { level: 1 });
    const mark = () => sidebar().querySelector<HTMLImageElement>('img.ds-app__brand-mark')!;
    expect(mark().alt).toBe('Agent F');
    expect(mark().src).toContain('agent-f-mark');
    expect(sidebar().querySelectorAll('img')).toHaveLength(1); // not the wordmark
    expect(within(sidebar()).getByText('Nordlicht Werkzeuge GmbH')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }));
    expect(mark().alt).toBe('Agent F');
    expect(within(sidebar()).queryByText('Nordlicht Werkzeuge GmbH')).toBeNull();
  });

  it('shows a tooltip with the label when an icon is focused, and navigates from the rail', async () => {
    await renderApp({ storage: saved({ sidebarCollapsed: true }) });
    await screen.findByRole('heading', { level: 1 });
    const books = screen.getAllByRole('button').find((b) => b.getAttribute('aria-label') === 'Invoices')!;
    fireEvent.focus(books);
    expect(within(books.closest('.ds-tooltip') as HTMLElement).getByRole('tooltip').textContent).toBe('Invoices');
    fireEvent.click(books);
    expect(window.location.hash).toBe('#/books');
  });

  it('toggles with the keyboard shortcut, Cmd or Ctrl and backslash', async () => {
    await renderApp({ storage: saved() });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.keyDown(document, { key: '\\', metaKey: true });
    expect(isCollapsed()).toBe(true);
    fireEvent.keyDown(document, { key: '\\', ctrlKey: true });
    expect(isCollapsed()).toBe(false);
    fireEvent.keyDown(document, { key: '\\' });
    expect(isCollapsed()).toBe(false);
  });

  it.each([1280, 1919, 1920])('leaves the sidebar alone while the chat is open at %ipx: the chat floats and needs no room', async (width) => {
    setWindowWidth(width);
    const storage = saved({ guideOpen: true });
    await renderApp({ storage });
    await screen.findByRole('complementary', { name: 'Search and filter' });
    expect(isCollapsed()).toBe(false);
    fireEvent.click(toggle());
    expect(isCollapsed()).toBe(true);
    expect(screen.getByRole('complementary', { name: 'Search and filter' })).toBeTruthy(); // the chat works with the sidebar collapsed
    await waitFor(() => expect(savedOf(storage).sidebarCollapsed).toBe(true));
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Search and filter' })).getByRole('button', { name: 'Hide search and filter' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());
    expect(isCollapsed()).toBe(true); // hiding the chat doesn't touch the sidebar either
  });

  it('keeps a collapse made by the customer across a reload', async () => {
    const storage = saved();
    const first = await renderApp({ storage });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(toggle());
    await waitFor(() => expect(savedOf(storage).sidebarCollapsed).toBe(true));
    first.unmount();
    cleanup();
    await renderApp({ storage });
    await screen.findByRole('heading', { level: 1 });
    expect(isCollapsed()).toBe(true);
  });

  it('keeps the collapse button and every icon in the rail labelled and focusable', async () => {
    await renderApp({ storage: saved({ sidebarCollapsed: true }) });
    await screen.findByRole('heading', { level: 1 });
    const buttons = within(sidebar()).getAllByRole('button');
    for (const b of buttons) {
      expect((b as HTMLButtonElement).tabIndex).toBeGreaterThanOrEqual(0);
      expect((b.getAttribute('aria-label') ?? b.textContent ?? '').trim().length).toBeGreaterThan(0);
    }
    toggle().focus();
    expect(document.activeElement).toBe(toggle());
  });
});
