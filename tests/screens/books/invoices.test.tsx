// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ProfileProvider } from '../../../src/profile';
import { DataList } from '../../../src/screens/books/shared/DataList';
import { invoiceFilter, applyInvoiceFilter } from '../../../src/screens/books';
import { storageKey } from '../../../src/app/state';
import { toCents, sumCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import { books, money, nf, NORDLICHT, normal, openScreen, totals } from './helpers';

beforeEach(() => invoiceFilter.reset());
afterEach(cleanup);

const open = (role = 'finance_lead', extra = {}) => openScreen('#/books', role, 'Invoices', extra);
const status = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Payment status' })).getByRole('radio', { name }));
const kind = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));

describe('Invoices: the real counts and totals', () => {
  it('starts on the open sales invoices, and the total is the open receivables of the home and of summary.json', async () => {
    const b = await books();
    await open();
    const openSales = b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice' && toCents(i.payment.open.amount) > 0);
    expect(totals()).toContain(`${nf.format(openSales.length)} sales invoices`);
    expect(totals()).toContain(money(toCents(summary.open_items_eur_only.receivables)));
    expect(totals()).toContain(money(b.openItems.receivables));
  });

  it('counts every kind on its tab', async () => {
    const b = await books();
    await open();
    expect(screen.getByRole('tab', { name: /^Sales invoices/ }).textContent).toContain(String(b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice').length));
    expect(screen.getByRole('tab', { name: /^Credit notes/ }).textContent).toContain(String(b.invoices.filter((i) => i.type === 'credit_note').length));
    expect(screen.getByRole('tab', { name: /^Supplier invoices/ }).textContent).toContain(String(b.invoices.filter((i) => i.direction === 'payable').length));
  });

  it('shows all 1,280 sales invoices on the "All" status, 25 at a time', async () => {
    const b = await books();
    await open();
    status('All');
    const all = b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice');
    expect(totals()).toContain(`${nf.format(all.length)} sales invoices`);
    expect(totals()).toContain(money(b.openItems.receivables)); // paid ones add nothing open
    expect(document.querySelectorAll('tbody tr')).toHaveLength(25);
  });

  it('changes count and total with the tab: credit notes and supplier invoices match the home figures', async () => {
    const b = await books();
    await open();
    kind(/^Credit notes/);
    expect(totals()).toContain(money(b.openItems.creditNotes));
    kind(/^Supplier invoices/);
    expect(totals()).toContain(money(toCents(summary.open_items_eur_only.payables)));
    expect(totals()).toContain(`${nf.format(b.invoices.filter((i) => i.direction === 'payable' && toCents(i.payment.open.amount) > 0).length)} supplier invoices`);
  });

  it('filters on "no payment found yet" and never says overdue', async () => {
    const b = await books();
    await open();
    kind(/^Supplier invoices/);
    status('No payment found yet');
    const rows = b.invoices.filter((i) => i.direction === 'payable' && i.payment.status === 'overdue');
    expect(rows.length).toBeGreaterThan(0);
    expect(totals()).toContain(`${nf.format(rows.length)} supplier invoices`);
    expect(document.body.textContent!.toLowerCase()).not.toContain('overdue');
    expect(within(document.querySelector('tbody')!).getAllByText('No payment found yet').length).toBeGreaterThan(0);
  });

  it('filters on the number or the name, and says so when nothing matches', async () => {
    const b = await books();
    await open();
    status('All');
    const first = b.invoices.find((i) => i.direction === 'receivable' && i.type === 'invoice')!;
    // The list's own search box is Search and filter now (decision 245): the text filter is set as it would set it.
    act(() => invoiceFilter.set({ text: first.id }));
    expect(totals()).toContain(`${nf.format(applyInvoiceFilter(b.invoices, { kind: 'sales', text: first.id }).length)} sales invoices`);
    act(() => invoiceFilter.set({ text: 'no such invoice' }));
    expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(totals()).toContain(`${nf.format(b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice').length)} sales invoices`);
  });

  it('keeps 1,280 invoices to one page of rows', async () => {
    await open();
    status('All');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(document.querySelectorAll('tbody tr')).toHaveLength(25);
    expect(screen.getByRole('button', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page');
  });
});

describe('Invoices: the typed filter, set from outside', () => {
  it('takes several partners, an amount range and a date range, shows them as chips and removes them one by one', async () => {
    const b = await books();
    const sales = b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice');
    const partnerIds = [...new Set(sales.slice(0, 40).map((i) => i.partner_id))].slice(0, 3);
    const filter = { kind: 'sales' as const, status: 'all' as const, partnerIds, amountMin: 100000, dateFrom: '2026-03-01', dateTo: '2026-06-30' };
    const expected = sales.filter((i) => partnerIds.includes(i.partner_id) && toCents(i.booked.gross.amount) >= 100000 && i.date >= '2026-03-01' && i.date <= '2026-06-30');
    invoiceFilter.set(() => filter);
    await open();
    expect(applyInvoiceFilter(b.invoices, filter).length).toBe(expected.length);
    const chips = within(screen.getByRole('list', { name: 'Active filters' }));
    expect(chips.getAllByRole('listitem')).toHaveLength(partnerIds.length + 3);
    expect(totals()).toContain(expected.length === 0 ? '0' : `${nf.format(expected.length)} sales invoices`);
    // Removing the amount chip widens the result to what a recompute says.
    const widened = sales.filter((i) => partnerIds.includes(i.partner_id) && i.date >= '2026-03-01' && i.date <= '2026-06-30');
    const amountChip = chips.getByText(/^At least/).closest('li')!;
    fireEvent.click(within(amountChip).getByRole('button', { name: 'Remove' }));
    expect(invoiceFilter.get().amountMin).toBeUndefined();
    if (widened.length > 0) expect(totals()).toContain(`${nf.format(widened.length)} sales invoices`);
    act(() => invoiceFilter.reset());
  });
});

describe('Invoices: figures, steps and roles', () => {
  it('opens the lineage of the open receivables from the total, and that completes step 4', async () => {
    const storage = await open('finance_lead', { completed: [0, 1, 2], step: 2 });
    fireEvent.click(within(document.querySelector('.ds-list__totals')!).getByRole('button', { name: /^Open receivables/ }));
    await screen.findByRole('complementary', { name: 'Where this number comes from' });
    expect(JSON.parse(storage.data[storageKey(NORDLICHT)]).completed).toContain(4);
  });

  it('marks the open receivables provisional while questions are open, as the home does', async () => {
    await open();
    const total = within(document.querySelector('.ds-list__totals')!).getByRole('button', { name: /^Open receivables/ });
    expect(total.getAttribute('aria-label')).toMatch(/Provisional/);
  });

  it('opens an invoice from its amount', async () => {
    await open();
    const row = document.querySelector('tbody tr')!;
    fireEvent.click(within(row as HTMLElement).getAllByRole('button', { name: /^Amount of / })[0]);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('shows the tax advisor the same figures', async () => {
    const b = await books();
    await open('tax_advisor');
    expect(totals()).toContain(money(b.openItems.receivables));
  });

  it('lands from the arrival overview on exactly the invoices it counted', async () => {
    const b = await books();
    window.history.replaceState(null, '', '#/arrival');
    await openScreen('#/arrival', 'finance_lead', 'Welcome, Dwight', { completed: [0, 1], step: 1 });
    fireEvent.click(await screen.findByRole('button', { name: /^Open credit notes|Credit notes/ }));
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    expect(totals()).toContain(`${nf.format(b.invoices.filter((i) => i.type === 'credit_note').length)} credit notes`);
    expect(normal(totals())).toContain(money(sumCents(b.invoices.filter((i) => i.type === 'credit_note' && i.payment.open.currency === 'EUR').map((i) => toCents(i.payment.open.amount)))));
  });
});

describe('Invoices: states', () => {
  const list = (props: Partial<Parameters<typeof DataList>[0]>) =>
    render(
      <ProfileProvider search="" defaultCustomer={NORDLICHT}>
        <DataList
          columns={[{ key: 'a', label: 'A', cell: () => 'x' }]}
          items={[]}
          rowKey={() => 'k'}
          search={{ label: 'Search', value: '', onChange: () => {} }}
          filtered={false}
          onClear={() => {}}
          resetKey=""
          count="0"
          sums={null}
          empty={{ title: 'No invoices yet', description: 'Invoices appear here once they are loaded.' }}
          {...props}
        />
      </ProfileProvider>,
    );

  it('shows a skeleton while loading', () => {
    list({ status: 'loading' });
    expect(screen.getByText('Loading your books')).toBeTruthy();
    expect(document.querySelector('table')).toBeNull();
  });

  it('shows a failed load with a retry', () => {
    let retried = 0;
    list({ status: 'error', onRetry: () => (retried += 1) });
    expect(screen.getByText("We couldn't load this list")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retried).toBe(1);
  });

  it('shows an empty state when there are no rows at all', () => {
    list({});
    expect(screen.getByText('No invoices yet')).toBeTruthy();
    expect(screen.queryByText('Nothing matches these filters')).toBeNull();
  });
});
