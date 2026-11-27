// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import type { Books } from '../../../src/domain';
import { parseView } from '../../../src/domain/views';
import { loadProfile } from '../../../src/profile';
import { accountFilter } from '../../../src/screens/accounts/filter';
import { bankFilter } from '../../../src/screens/bank/filter';
import { invoiceFilter } from '../../../src/screens/books';
import { customerFilter } from '../../../src/screens/customers/filter';
import { resetGuideSessions } from '../../../src/screens/guide/session';
import { clearChatInbox } from '../../../src/screens/views';
import { supplierFilter } from '../../../src/screens/suppliers/filter';
import { vatFilter } from '../../../src/screens/vat/filter';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';
import { distinctPartners } from '../../domain/views/helpers';

const NORDLICHT = 'nordlicht';
const profile = loadProfile(NORDLICHT);
const NOW = new Date('2026-11-27T10:00:00.000Z');
const today = '2026-11-27';
const normal = (text: string) => text.replace(/\s/g, ' ');

let books: Books;
beforeEach(async () => {
  books ??= await loadBooksOnce();
  for (const store of [invoiceFilter, bankFilter, accountFilter, customerFilter, supplierFilter, vatFilter]) store.reset();
  resetGuideSessions();
  clearChatInbox();
  window.localStorage.clear();
});
afterEach(cleanup);

type Storage = ReturnType<typeof fakeStorage>;
const savedOf = (storage: Storage): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

/** The whole app at a screen, as a role, with the chat open or hidden. */
async function openAt(hash: string, role = 'finance_lead', changes: Partial<AppState> = {}, storage?: Storage) {
  window.history.replaceState(null, '', `/?customer=${NORDLICHT}${hash}`);
  const store = storage ?? savedAs(NORDLICHT, { role, completed: [0, 1, 2, 3, 4], step: 4, guideOpen: true, ...changes });
  const view = render(<App load={loadBooksOnce} storage={store} now={() => NOW} />);
  await screen.findByRole('navigation', { name: /sidebar/i }).catch(() => undefined);
  await waitFor(() => expect(document.querySelector('.ds-shell')).toBeTruthy());
  return { storage: store, ...view };
}

const chat = () => screen.getByRole('complementary', { name: 'Guide' });
const log = () => within(chat()).getByRole('log');
const textbox = () => within(chat()).getByRole('textbox', { name: 'Ask the guide' });

/** Types a sentence into the chat and sends it. */
async function say(sentence: string) {
  const field = await screen.findByRole('textbox', { name: 'Ask the guide' });
  fireEvent.change(field, { target: { value: sentence } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

const lastReply = () => {
  const replies = log().querySelectorAll('.ds-views__reply');
  return replies[replies.length - 1] as HTMLElement;
};

describe('the overlay', () => {
  it('opens, hides and remembers, as a small bar and a compact thread', async () => {
    const { storage } = await openAt('#/books', 'finance_lead', { guideOpen: false });
    const bar = await screen.findByRole('button', { name: 'Open the chat' });
    expect(bar.textContent).toContain('Ask');
    expect(bar.textContent).toContain('⌘/'); // the shortcut is shown
    expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
    expect(document.querySelector('.ds-shell__main')!.className).toContain('ds-shell__main--overlay'); // room for the bar

    fireEvent.click(bar);
    expect(await screen.findByRole('complementary', { name: 'Guide' })).toBeTruthy();
    expect(document.querySelector('.ds-shell__main')!.className).toContain('ds-shell__main--overlay-open'); // room for the thread
    await waitFor(() => expect(savedOf(storage).guideOpen).toBe(true));
    expect(log().getAttribute('aria-live')).toBe('polite');

    fireEvent.click(within(chat()).getByRole('button', { name: 'Hide the chat' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull());
    await waitFor(() => expect(savedOf(storage).guideOpen).toBe(false));
  });

  it('is the guide: its first message is what comes next, and "Ask your guide" in the header opens it', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Ask your guide' }));
    expect(await screen.findByRole('complementary', { name: 'Guide' })).toBeTruthy();
    expect(log().querySelectorAll('.ds-guide__turn').length).toBeGreaterThan(0);
    expect(within(chat()).getByRole('heading', { name: 'Migration guide' })).toBeTruthy();
  });

  it('opens with ⌘/ and hides with Esc, and focus goes back to where it came from', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    const opener = await screen.findByRole('button', { name: 'Ask your guide' });
    opener.focus();
    fireEvent.keyDown(document, { key: '/', metaKey: true });
    await screen.findByRole('complementary', { name: 'Guide' });
    await waitFor(() => expect(document.activeElement).toBe(textbox()));

    fireEvent.keyDown(textbox(), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull());
    expect(document.activeElement).toBe(opener);

    // Ctrl+/ does the same, and the shortcut also hides it from inside.
    fireEvent.keyDown(document, { key: '/', ctrlKey: true });
    await screen.findByRole('complementary', { name: 'Guide' });
    await waitFor(() => expect(document.activeElement).toBe(textbox()));
    fireEvent.keyDown(textbox(), { key: '/', ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull());
  });

  it('does not clash with the palette: ⌘K still opens it, and ⌘/ does not', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    await screen.findByRole('button', { name: 'Open the chat' });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  });

  it('works with the sidebar collapsed, and on every screen but the review', { timeout: 30_000 }, async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: true, sidebarCollapsed: true });
    expect(await screen.findByRole('complementary', { name: 'Guide' })).toBeTruthy();
    expect(document.querySelector('.ds-shell__sidebar--collapsed')).toBeTruthy();
    for (const hash of ['#/home', '#/bank', '#/accounts', '#/customers', '#/suppliers', '#/vat']) {
      cleanup();
      await openAt(hash, 'finance_lead', { guideOpen: true });
      expect(await screen.findByRole('complementary', { name: 'Guide' }), hash).toBeTruthy();
    }
  });

  it('is not on the review pages, which are a conversation already, and "Ask your guide" goes to the composer', async () => {
    await openAt('#/decisions', 'finance_lead', { guideOpen: true });
    await screen.findByRole('heading', { level: 1, name: 'To review' });
    expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open the chat' })).toBeNull();
    expect(document.querySelector('.ds-shell__overlay')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ask your guide' }));
    await waitFor(() => expect(document.activeElement?.tagName).toBe('TEXTAREA'));
    expect(screen.queryByRole('complementary', { name: 'Guide' })).toBeNull();
  });
});

describe('a sentence on Invoices', () => {
  it("sets the filter for Werner's example, shows the chips and says nothing matches when nothing does", async () => {
    const [a, b, c] = distinctPartners(books, 'customer', 3);
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say(`show me all invoices over 100.000 € from March to June of companies ${a.name}, ${b.name} and ${c.name}`);

    await waitFor(() => expect(invoiceFilter.get().partnerIds).toEqual([a.id, b.id, c.id]));
    expect(invoiceFilter.get()).toMatchObject({ status: 'all', amountMin: 10000001, dateFrom: '2026-03-01', dateTo: '2026-06-30' });
    const reply = lastReply();
    expect(reply.textContent).toContain('Done. Invoices now shows this view.');
    const chips = within(reply).getByRole('list', { name: 'What I understood' });
    expect(normal(chips.textContent ?? '')).toContain('Amount: over 100.000 €');
    expect(chips.textContent).toContain('1 Mar 2026 to 30 Jun 2026');
    for (const partner of [a, b, c]) expect(chips.textContent).toContain(partner.name);
    expect(reply.textContent).toContain('Nothing matches. Try loosening');
    // The screen shows the same chips, ready to edit.
    const onScreen = screen.getByRole('list', { name: 'Active filters' });
    expect(onScreen.textContent).toContain(a.name);
  });

  it.each([
    'show me all invoices over 20.000 € from March to June',
    'sales invoices over 5.000 € since April',
    'credit notes since March',
    'supplier invoices over 1.000 € from March to June',
    'open sales invoices from April to June',
  ])('shows what the table footer shows for "%s": the same count and the same totals', async (sentence) => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say(sentence);
    await waitFor(() => expect(lastReply().textContent).toContain('Done. Invoices now shows this view.'));
    const reply = lastReply();
    const footer = normal(document.querySelector('.ds-list__totals')?.textContent ?? '');
    const count = normal(reply.querySelector('dd')!.textContent ?? '');
    expect(footer).toMatch(new RegExp(`^${count} `));
    const amounts = [...reply.querySelectorAll('dd .ds-amount')].map((el) => normal(el.textContent ?? ''));
    expect(amounts.length).toBeGreaterThan(0);
    for (const amount of amounts) expect(footer).toContain(amount);
    expect(footer.match(/\d[\d.,]*\s?€/g)?.length).toBe(amounts.length);
  });

  it("opens the rows behind the reply's total", async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('sales invoices over 5.000 € since April');
    await waitFor(() => expect(lastReply().textContent).toContain('Done.'));
    fireEvent.click(within(lastReply()).getByRole('button', { name: /Open receivables/ }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it("doesn't put the guide's next step after an answer, and brings it back when asked", async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const turns = () => log().querySelectorAll('.ds-guide__turn:not(.ds-views__reply)').length;
    expect(turns()).toBe(1); // the opening message
    await say('credit notes since March');
    await waitFor(() => expect(lastReply()).toBeTruthy());
    expect(turns()).toBe(0);
    fireEvent.click(within(chat()).getByRole('button', { name: "What's next?" }));
    await waitFor(() => expect(turns()).toBe(1));
  });

  it('names a word it did not understand, and keeps the rest', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('invoices over 10.000 € big ones');
    await waitFor(() => expect(invoiceFilter.get().amountMin).toBe(1000001));
    expect(lastReply().textContent).toMatch(/I didn't understand “[^”]*big[^”]*”/);
  });

  it('says so when nothing in the sentence is a view, and sets nothing', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const before = invoiceFilter.get();
    await say('hello there');
    await waitFor(() => expect(lastReply()).toBeTruthy());
    expect(lastReply().textContent).toContain("I didn't understand");
    expect(invoiceFilter.get()).toBe(before);
  });

  it('asks which partner when a name fits several, with a button per candidate, and sets nothing until one is chosen', async () => {
    const words = new Set(books.partners.flatMap((p) => p.name.split(/\s+/).filter((w) => w.length >= 5)));
    let word = '';
    for (const candidate of words) {
      const parsed = parseView(`invoices of ${candidate}`, { partners: books.partners, accounts: books.accounts, locale: profile.locale, profileWords: profile.vocabulary, today, screen: 'invoices' });
      if (parsed.ambiguous.length === 1 && parsed.unknown.length === 0) {
        word = candidate;
        break;
      }
    }
    expect(word).not.toBe('');
    const parsed = parseView(`invoices of ${word}`, { partners: books.partners, accounts: books.accounts, locale: profile.locale, profileWords: profile.vocabulary, today, screen: 'invoices' });
    const candidates = parsed.ambiguous[0].candidates;

    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const before = invoiceFilter.get();
    await say(`invoices of ${word}`);
    await waitFor(() => expect(lastReply().textContent).toMatch(/fits \d+ partners/));
    const buttons = within(lastReply()).getAllByRole('button');
    expect(buttons).toHaveLength(candidates.length);
    for (const id of candidates) expect(within(lastReply()).getByRole('button', { name: new RegExp(`\\(${id}\\)`) })).toBeTruthy();
    expect(invoiceFilter.get()).toBe(before); // never picked

    fireEvent.click(within(lastReply()).getByRole('button', { name: new RegExp(`\\(${candidates[1]}\\)`) }));
    await waitFor(() => expect(invoiceFilter.get().partnerIds).toEqual([candidates[1]]));
    expect(lastReply().textContent).toContain('Done. Invoices now shows this view.');
  });
});

describe('a sentence for another screen', () => {
  it('offers to go there with the filter set, and does not touch this screen', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const before = invoiceFilter.get();
    await say('bank transactions over 1.000 € since March');
    await waitFor(() => expect(lastReply()).toBeTruthy());
    expect(lastReply().textContent).toContain('That view belongs on Bank.');
    expect(bankFilter.get().amountMin).toBeUndefined(); // offered, not carried out
    expect(invoiceFilter.get()).toBe(before);

    fireEvent.click(within(lastReply()).getByRole('button', { name: 'Show on Bank' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bank' })).toBeTruthy();
    expect(window.location.hash).toBe('#/bank');
    expect(bankFilter.get()).toMatchObject({ amountMin: 100001, dateFrom: '2026-03-01' });
    expect(screen.getByRole('list', { name: 'Active filters' })).toBeTruthy();
  });

  it('from the home, a sentence about invoices is offered on the Invoices screen', async () => {
    await openAt('#/home');
    await screen.findByRole('heading', { level: 1 });
    await say('invoices over 5.000 €');
    await waitFor(() => expect(lastReply()).toBeTruthy());
    expect(lastReply().textContent).toContain('That view belongs on Invoices.');
    expect(within(lastReply()).getByRole('button', { name: 'Show on Invoices' })).toBeTruthy();
  });
});

describe('saved views', () => {
  it('are saved from the reply, listed under My views, survive a reload and open the screen with their filter', async () => {
    const { storage, unmount } = await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const sentence = 'credit notes over 1.000 € since March';
    await say(sentence);
    await waitFor(() => expect(invoiceFilter.get().kind).toBe('credit'));
    fireEvent.click(within(lastReply()).getByRole('button', { name: 'Save this view' }));
    expect(await within(log()).findByText('Saved in My views.')).toBeTruthy();
    expect(within(lastReply()).queryByRole('button', { name: 'Save this view' })).toBeNull();

    const sidebar = screen.getByRole('complementary', { name: 'Sidebar navigation' });
    expect(within(sidebar).getByRole('group', { name: 'My views' })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: sentence })).toBeTruthy();
    await waitFor(() => expect(savedOf(storage).savedViews.finance_lead).toHaveLength(1));

    // A reload: a new page, the same storage, the filter back at the start.
    unmount();
    cleanup();
    invoiceFilter.reset();
    resetGuideSessions();
    await openAt('#/home', 'finance_lead', {}, storage);
    const again = await screen.findByRole('button', { name: sentence });
    fireEvent.click(again);
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoices' })).toBeTruthy();
    expect(invoiceFilter.get()).toMatchObject({ kind: 'credit', amountMin: 100001, dateFrom: '2026-03-01' });
    expect(screen.getByRole('list', { name: 'Active filters' }).textContent).toContain('01.03.2026');
  });

  it('can be deleted, and belong to one person', async () => {
    const { storage } = await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('supplier invoices since September');
    await waitFor(() => expect(invoiceFilter.get().kind).toBe('supplier'));
    fireEvent.click(within(lastReply()).getByRole('button', { name: 'Save this view' }));
    const sidebar = screen.getByRole('complementary', { name: 'Sidebar navigation' });
    await within(sidebar).findByRole('button', { name: 'supplier invoices since September' });

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Remove supplier invoices since September' }));
    await waitFor(() => expect(within(sidebar).queryByRole('button', { name: 'supplier invoices since September' })).toBeNull());
    expect(savedOf(storage).savedViews.finance_lead).toEqual([]);
  });

  it("are not another role's: the tax advisor starts with none", async () => {
    const storage = savedAs(NORDLICHT, {
      role: 'tax_advisor',
      completed: [0, 1, 2, 4],
      step: 4,
      guideOpen: true,
      savedViews: { finance_lead: [{ id: 'v1', label: 'mine', filter: JSON.stringify({ target: 'invoices', kinds: [], partnerIds: [], amount: null, dates: null, status: [], accounts: [], decidedBy: [], text: null }), at: NOW.toISOString() }] },
    });
    await openAt('#/books', 'tax_advisor', {}, storage);
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    expect(screen.queryByRole('button', { name: 'mine' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'My views' })).toBeNull();
  });
});

describe('roles', () => {
  it('gives the tax advisor no bank or contact details in the chat, and nothing found by searching for them', async () => {
    const tx = books.bankTransactions.find((candidate) => candidate.counterparty_name.length > 3)!;
    await openAt('#/bank', 'tax_advisor', { completed: [0, 1, 2, 4] });
    await screen.findByRole('heading', { level: 1, name: 'Bank' });
    await say(`bank transactions containing "${tx.counterparty_name}"`);
    await waitFor(() => expect(lastReply()).toBeTruthy());
    expect(within(lastReply()).getAllByText('0').length).toBeGreaterThan(0);
    await say('customers');
    await waitFor(() => expect(log().querySelectorAll('.ds-views__reply').length).toBe(2));
    const text = chat().textContent ?? '';
    expect(text).not.toMatch(/[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/); // an IBAN
    expect(text).not.toMatch(/[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i); // an e-mail address
  });

  it('gives the managing director totals only: no way to the rows, nothing to save', async () => {
    await openAt('#/home', 'owner', { completed: [0, 1, 2], step: 2 });
    await screen.findByRole('heading', { level: 1 });
    await say('invoices over 10.000 € since March');
    await waitFor(() => expect(lastReply()).toBeTruthy());
    const reply = lastReply();
    expect(reply.textContent).toContain('Your role sees totals only.');
    expect(within(reply).getByText('Matches')).toBeTruthy();
    expect(reply.querySelectorAll('dd .ds-amount').length).toBeGreaterThan(0);
    expect(within(reply).queryByRole('button')).toBeNull(); // no go, no save, no lineage
    expect(invoiceFilter.get().amountMin).toBeUndefined();
  });
});

describe('the command palette', () => {
  it('offers "Show this view" first for a typed sentence, and opens the screen with the filter', async () => {
    await openAt('#/home', 'finance_lead', { guideOpen: false });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    const input = await screen.findByRole('combobox', { name: 'Search your books' });
    fireEvent.change(input, { target: { value: 'suppliers in the last quarter' } });
    const options = await within(screen.getByRole('dialog', { name: 'Search' })).findAllByRole('option');
    expect(options[0].textContent).toContain('Show this view');
    fireEvent.click(options[0]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Suppliers' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull());
  });

  it('shows no view for words that are not one', async () => {
    await openAt('#/home', 'finance_lead', { guideOpen: false });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    const input = await screen.findByRole('combobox', { name: 'Search your books' });
    fireEvent.change(input, { target: { value: 'hello there' } });
    expect(within(screen.getByRole('dialog', { name: 'Search' })).queryByRole('option')).toBeNull();
  });

  it('hands a name that fits several partners to the chat, which asks', async () => {
    const words = new Set(books.partners.flatMap((p) => p.name.split(/\s+/).filter((w) => w.length >= 5)));
    let word = '';
    for (const candidate of words) {
      const parsed = parseView(`invoices of ${candidate}`, { partners: books.partners, accounts: books.accounts, locale: profile.locale, profileWords: profile.vocabulary, today, screen: 'invoices' });
      if (parsed.ambiguous.length === 1 && parsed.unknown.length === 0) {
        word = candidate;
        break;
      }
    }
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    const input = await screen.findByRole('combobox', { name: 'Search your books' });
    fireEvent.change(input, { target: { value: `invoices of ${word}` } });
    const options = await within(screen.getByRole('dialog', { name: 'Search' })).findAllByRole('option');
    expect(options[0].textContent).toContain('Ask the guide about this view');
    fireEvent.click(options[0]);
    await screen.findByRole('complementary', { name: 'Guide' });
    await waitFor(() => expect(log().textContent).toMatch(/fits \d+ partners/));
  });
});
