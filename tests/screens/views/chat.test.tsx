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
import { resetSearchSessions } from '../../../src/screens/views/SearchPanel';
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
  resetSearchSessions();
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

const chat = () => screen.getByRole('complementary', { name: 'Search and filter' });
/** The one search (decision 208): the page header's search field opens Search and filter. */
const headerSearch = () => document.querySelector('.ds-page-header__search') as HTMLElement;
const openSearch = async () => {
  await waitFor(() => expect(headerSearch()).toBeTruthy());
  fireEvent.click(headerSearch());
  return screen.findByRole('complementary', { name: 'Search and filter' });
};
const log = () => within(chat()).getByRole('log');
const textbox = () => within(chat()).getByRole('textbox', { name: 'Search or give a command' });

/** Types a sentence into the chat and sends it. */
async function say(sentence: string) {
  const field = await screen.findByRole('textbox', { name: 'Search or give a command' });
  fireEvent.change(field, { target: { value: sentence } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

const lastReply = () => {
  const replies = log().querySelectorAll('.ds-views__reply');
  return replies[replies.length - 1] as HTMLElement;
};

describe('the overlay', () => {
  it('is one search: the header field opens it, there is no floating button, and it hides and remembers (decision 208)', async () => {
    const { storage } = await openAt('#/books', 'finance_lead', { guideOpen: false });
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    expect(screen.queryByRole('button', { name: 'Open search and filter' })).toBeNull(); // no floating button
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();
    expect(document.querySelector('.ds-shell__main')!.className).not.toContain('ds-shell__main--overlay'); // no room kept for a bar

    await openSearch();
    expect(document.querySelector('.ds-shell__main')!.className).toContain('ds-shell__main--overlay-open'); // room for the drawer
    await waitFor(() => expect(savedOf(storage).guideOpen).toBe(true));
    expect(log().getAttribute('aria-live')).toBe('polite');

    fireEvent.click(within(chat()).getByRole('button', { name: 'Hide search and filter' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());
    await waitFor(() => expect(savedOf(storage).guideOpen).toBe(false));
  });

  it('is search and filter: it starts with ready-made searches from the data, and one sets the filter (decision 205)', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    expect(await openSearch()).toBeTruthy();
    expect(within(chat()).getByRole('heading', { name: 'Search and filter' })).toBeTruthy();
    const presets = within(chat()).getByRole('list', { name: 'Ready-made searches' });
    fireEvent.click(within(presets).getByRole('button', { name: /^Open invoices over 10\.000 €/ }));
    await waitFor(() => expect(invoiceFilter.get()).toMatchObject({ status: 'open', amountMin: 1000001 }));
    expect(lastReply().textContent).toContain('Done. Invoices now shows this view.');
  });

  it('fits its ready-made searches to the screen it opens on (decision 244)', async () => {
    await openAt('#/bank', 'finance_lead', { guideOpen: false });
    const presets = within(await openSearch()).getByRole('list', { name: 'Ready-made searches' });
    expect(within(presets).getByRole('button', { name: /^Money going out/ })).toBeTruthy();
    expect(within(presets).queryByRole('button', { name: /^Credit notes over 1\.000 €/ })).toBeNull();
    fireEvent.click(within(presets).getByRole('button', { name: /^Unmatched bank transactions/ }));
    await waitFor(() => expect(bankFilter.get()).toMatchObject({ status: 'unmatched' }));
  });

  it('runs "the company with the most open invoices" for the company the data names, without a name in the label', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    const presets = within(await openSearch()).getByRole('list', { name: 'Ready-made searches' });
    const open = new Map<string, number>();
    for (const inv of books.invoices) if (inv.direction === 'receivable' && inv.type === 'invoice' && Number(inv.payment.open.amount) > 0) open.set(inv.partner_id, (open.get(inv.partner_id) ?? 0) + 1);
    const shared = (id: string) => books.partners.filter((p) => p.name === books.partnerById.get(id)!.name).length > 1;
    const top = [...open.entries()].sort((x, y) => y[1] - x[1]).map(([id]) => id).find((id) => !shared(id))!;
    expect(within(presets).getByRole('button', { name: /^The company with the most open invoices/ }).textContent).not.toContain(books.partnerById.get(top)!.name);
    fireEvent.click(within(presets).getByRole('button', { name: /^The company with the most open invoices/ }));
    await waitFor(() => expect(invoiceFilter.get()).toMatchObject({ status: 'open', partnerIds: [top] }));
  });

  it('opens with ⌘K (or Ctrl+K), with the cursor in the field, and hides with Esc or ⌘K again', async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: false });
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    await screen.findByRole('complementary', { name: 'Search and filter' });
    await waitFor(() => expect(document.activeElement).toBe(textbox()));
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull(); // the palette is gone
    fireEvent.keyDown(textbox(), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await screen.findByRole('complementary', { name: 'Search and filter' });
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull());
  });

  it('works with the sidebar collapsed, and on every screen but the review', { timeout: 30_000 }, async () => {
    await openAt('#/books', 'finance_lead', { guideOpen: true, sidebarCollapsed: true });
    expect(await screen.findByRole('complementary', { name: 'Search and filter' })).toBeTruthy();
    expect(document.querySelector('.ds-shell__sidebar--collapsed')).toBeTruthy();
    for (const hash of ['#/home', '#/bank', '#/accounts', '#/customers', '#/suppliers', '#/vat']) {
      cleanup();
      await openAt(hash, 'finance_lead', { guideOpen: true });
      expect(await screen.findByRole('complementary', { name: 'Search and filter' }), hash).toBeTruthy();
    }
  });

  it('is not on the review pages, which have their own chatbox', async () => {
    await openAt('#/decisions', 'finance_lead', { guideOpen: true });
    await screen.findByRole('heading', { level: 1, name: 'To review' });
    expect(screen.queryByRole('complementary', { name: 'Search and filter' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open search and filter' })).toBeNull();
    expect(headerSearch()).toBeNull(); // the review asks in its own chatbox
    expect(document.querySelector('.ds-shell__overlay')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask your guide' })).toBeNull();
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

  it('opens a screen on "go to VAT", and keeps "show me all invoices…" a search', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('go to VAT');
    expect(await screen.findByRole('heading', { level: 1, name: 'VAT' })).toBeTruthy();
    expect(within(log()).getByText(/Opened VAT\./)).toBeTruthy();
  });

  it('reads an attached CSV in the browser: what it holds, what is already in the books, and the way to the list', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const known = books.partners.find((p) => p.type === 'customer')!;
    const csv = `Kunde;Ort\n${known.name};Köln\nNeue Firma GmbH;Bonn\n`;
    const file = new File([csv], 'kunden.csv', { type: 'text/csv' });
    const input = chat().querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    const card = await within(log()).findByRole('article', { name: 'kunden.csv' });
    expect(card.textContent).toContain('2 customers');
    expect(card.textContent).toContain('1 already in your books');
    expect(card.textContent).toContain('1 new');
    fireEvent.click(within(card).getByRole('button', { name: 'Open Customers' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' })).toBeTruthy();
  });

  it('takes every partner that fits on "all of them", and offers "All N" as a button (decision 209)', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('credit notes over 1000 euros from metal companies');
    await waitFor(() => expect(lastReply().textContent).toMatch(/“metal” fits (\d+) partners/));
    const count = Number(/fits (\d+) partners/.exec(lastReply().textContent ?? '')![1]);
    expect(count).toBeGreaterThan(1);
    expect(within(lastReply()).getByRole('button', { name: `All ${count}` })).toBeTruthy();
    expect(invoiceFilter.get().partnerIds ?? []).toEqual([]); // nothing set while it asks

    await say('all of them');
    await waitFor(() => expect(invoiceFilter.get().partnerIds).toHaveLength(count));
    expect(invoiceFilter.get()).toMatchObject({ kind: 'credit', amountMin: 100001 });
    expect(lastReply().textContent).toContain('Done. Invoices now shows this view.');
    expect(lastReply().textContent).not.toContain("I didn't understand");
  });

  it('takes every partner from the "All N" button too', async () => {
    await openAt('#/books');
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    await say('credit notes over 1000 euros from metal companies');
    const button = await within(log()).findByRole('button', { name: /^All \d+$/ });
    const count = Number(button.textContent!.replace(/\D/g, ''));
    fireEvent.click(button);
    await waitFor(() => expect(invoiceFilter.get().partnerIds).toHaveLength(count));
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
    expect(buttons).toHaveLength(candidates.length + 1); // one per candidate, and "All N" (decision 209)
    expect(within(lastReply()).getByRole('button', { name: `All ${candidates.length}` })).toBeTruthy();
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

