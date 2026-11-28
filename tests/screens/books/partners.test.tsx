// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { customerFilter, partnerRows } from '../../../src/screens/customers';
import { supplierFilter } from '../../../src/screens/suppliers';
import { partnerOf } from '../../../src/domain';
import type { Books } from '../../../src/domain';
import { sumCents, toCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import { books, money, nf, openScreen, totals } from './helpers';

const KINDS = [
  { type: 'customer' as const, hash: '#/customers', title: 'Customers', store: customerFilter, noun: 'customers', total: () => toCents(summary.open_items_eur_only.receivables), totalLabel: /^Open receivables/ },
  { type: 'supplier' as const, hash: '#/suppliers', title: 'Suppliers', store: supplierFilter, noun: 'suppliers', total: () => toCents(summary.open_items_eur_only.payables), totalLabel: /^Open payables/ },
];

beforeEach(() => {
  customerFilter.reset();
  supplierFilter.reset();
});
afterEach(cleanup);

/** The partners of a type that a question still open is about, worked out from the decisions themselves. */
const partnersWithQuestions = (b: Books, type: string) => new Set(b.decisions.map((d) => partnerOf(b, d)).filter((id): id is string => id !== undefined && b.partnerById.get(id)?.type === type));

describe.each(KINDS)('$title: the real counts and totals', (kind) => {
  const open = (role = 'finance_lead') => openScreen(kind.hash, role, kind.title);

  it('counts every partner and adds up what is open to the figure of summary.json', async () => {
    const b = await books();
    await open();
    expect(totals()).toContain(`${nf.format(b.partners.filter((p) => p.type === kind.type).length)} ${kind.noun}`);
    expect(totals()).toContain(money(kind.total()));
  });

  it('has the invoices of every partner on its row, adding up to the invoices of the books', async () => {
    const b = await books();
    const rows = partnerRows(b, kind.type, new Map());
    const expected = b.invoices.filter((i) => (kind.type === 'customer' ? i.direction === 'receivable' : i.direction === 'payable')).length;
    expect(sumCents(rows.map((r) => r.invoices))).toBe(expected);
    expect(sumCents(rows.map((r) => r.open))).toBe(kind.total());
  });

  it('opens the open amount into its lineage', async () => {
    await open();
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: kind.totalLabel }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('filters on an open amount, with a count and total that follow', async () => {
    const b = await books();
    await open();
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('radio', { name: 'With an open amount' }));
    const withOpen = partnerRows(b, kind.type, new Map()).filter((r) => r.open > 0);
    expect(withOpen.length).toBeGreaterThan(0);
    expect(totals()).toContain(`${nf.format(withOpen.length)} ${kind.noun}`);
    expect(totals()).toContain(money(kind.total()));
  });

  it('filters on a name, and says so when nothing matches', async () => {
    const b = await books();
    await open();
    const first = b.partners.find((p) => p.type === kind.type)!;
    act(() => kind.store.set({ text: first.id })); // the list's own search box is Search and filter now (decision 245)
    expect(totals()).toContain(`1 ${kind.noun.replace(/s$/, '')}`.replace('1 customer', '1 customers').replace('1 supplier', '1 suppliers'));
    act(() => kind.store.set({ text: 'no such partner' })); // the list's own search box is Search and filter now (decision 245)
    expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
  });

  it('filters to partners with an open question, without a questions column (decision 210)', async () => {
    const b = await books();
    await open();
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('radio', { name: 'With a question' }));
    const expected = partnersWithQuestions(b, kind.type);
    expect(expected.size).toBeGreaterThan(0);
    expect(totals()).toContain(`${nf.format(expected.size)} ${kind.noun}`);
    expect(screen.queryAllByRole('button', { name: /^Open the question about / })).toHaveLength(0);
  });

  it('takes a typed filter from outside: several partners, a range of open amounts', async () => {
    const b = await books();
    const rows = partnerRows(b, kind.type, new Map()).filter((r) => r.open > 0);
    const partnerIds = rows.slice(0, 3).map((r) => r.id);
    const amountMin = rows[2].open;
    kind.store.set(() => ({ status: 'all', partnerIds, amountMin }));
    await open();
    expect(totals()).toContain(`3 ${kind.noun}`);
    expect(totals()).toContain(money(sumCents(rows.slice(0, 3).map((r) => r.open))));
    expect(within(screen.getByRole('list', { name: 'Active filters' })).getAllByRole('listitem')).toHaveLength(4);
  });
});

describe.each(KINDS)('$title: masking and roles', (kind) => {
  it('masks e-mail and IBAN for the finance lead until they ask', async () => {
    const b = await books();
    await openScreen(kind.hash, 'finance_lead', kind.title);
    const first = b.partners.find((p) => p.type === kind.type && p.email !== '' && p.iban !== '')!;
    act(() => kind.store.set({ text: first.id })); // the list's own search box is Search and filter now (decision 245)
    expect(document.body.textContent).not.toContain(first.email);
    expect(document.body.textContent).not.toContain(first.iban);
    const row = document.querySelector('tbody tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Show e-mail address' }));
    expect(row.textContent).toContain(first.email);
    expect(row.textContent).not.toContain(first.iban);
  });

  it('leaves e-mail and IBAN out of the page for the tax advisor', async () => {
    const b = await books();
    await openScreen(kind.hash, 'tax_advisor', kind.title);
    expect(screen.queryByRole('columnheader', { name: 'E-mail' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'IBAN' })).toBeNull();
    const text = document.body.textContent ?? '';
    const secrets = b.partners.filter((p) => p.type === kind.type).flatMap((p) => [p.email, p.iban]).filter((value) => value !== '');
    expect(secrets.length).toBeGreaterThan(0);
    for (const secret of secrets) expect(text).not.toContain(secret);
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
  });

  it('shows the tax advisor the same figures', async () => {
    await openScreen(kind.hash, 'tax_advisor', kind.title);
    expect(totals()).toContain(money(kind.total()));
  });
});

describe('Customers: what is missing shows as unknown', () => {
  it('shows an unknown country as unknown, and a malformed VAT id as looking wrong', async () => {
    const b = await books();
    const noCountry = b.partners.find((p) => p.type === 'customer' && p.country === null);
    const wrongVat = b.partners.find((p) => p.type === 'customer' && p.flags.includes('malformed_vat_id'));
    expect(noCountry).toBeTruthy();
    expect(wrongVat).toBeTruthy();
    await openScreen('#/customers', 'finance_lead', 'Customers');
    act(() => customerFilter.set({ text: noCountry!.id })); // the list's own search box is Search and filter now (decision 245)
    expect(within(document.querySelector('tbody tr') as HTMLElement).getByText('Unknown')).toBeTruthy();
    act(() => customerFilter.set({ text: wrongVat!.id })); // the list's own search box is Search and filter now (decision 245)
    expect(within(document.querySelector('tbody tr') as HTMLElement).getByText('Looks wrong')).toBeTruthy();
  });
});
