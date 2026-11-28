// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { accountFilter, accountRows, applyAccountFilter } from '../../../src/screens/accounts';
import { sumCents, toCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import { books, money, nf, openScreen, totals } from './helpers';

beforeEach(() => accountFilter.reset());
afterEach(cleanup);

const open = (role = 'finance_lead') => openScreen('#/accounts', role, 'Accounts');
const kind = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Kind of account' })).getByRole('radio', { name }));

describe('Accounts: balances from the postings', () => {
  it('lists the whole chart, and the two sides add up to the balance check of summary.json', async () => {
    const b = await books();
    await open();
    expect(totals()).toContain(`${nf.format(b.accounts.length)} accounts`);
    expect(totals()).toContain(money(toCents(summary.balance_check.debits_eur)));
    expect(totals()).toContain(money(toCents(summary.balance_check.credits_eur)));
  });

  it('has debits equal to credits over all accounts, and each balance is debit minus credit', async () => {
    const b = await books();
    const rows = accountRows(b);
    expect(sumCents(rows.map((r) => r.debit))).toBe(sumCents(rows.map((r) => r.credit)));
    for (const row of rows) expect(row.balance).toBe(b.accountBalances.get(row.account));
  });

  it('opens the lineage of an account from its balance, and of the books from a total', async () => {
    await open();
    const row = document.querySelector('tbody tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^Balance of account / }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Total debit/ }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('filters on the kind of account, with a count and totals that follow', async () => {
    const b = await books();
    await open();
    kind('Revenue');
    const revenue = accountRows(b).filter((r) => r.type === 'revenue');
    expect(revenue.length).toBeGreaterThan(0);
    expect(totals()).toContain(`${nf.format(revenue.length)} accounts`);
    expect(totals()).toContain(money(sumCents(revenue.map((r) => r.credit))));
  });

  it('filters on the number or the name, and says so when nothing matches', async () => {
    const b = await books();
    await open();
    const first = b.accounts[0];
    act(() => accountFilter.set({ text: first.account })); // the list's own search box is Search and filter now (decision 245)
    expect(totals()).toContain(`${nf.format(applyAccountFilter(accountRows(b), { text: first.account }).length)} accounts`);
    act(() => accountFilter.set({ text: 'no such account' })); // the list's own search box is Search and filter now (decision 245)
    expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
  });

  it('takes a typed filter from outside: several kinds, a balance range and a period', async () => {
    const b = await books();
    const filter = { types: ['revenue' as const, 'expense' as const], amountMin: 1000000, dateFrom: '2026-03-01', dateTo: '2026-06-30' };
    accountFilter.set(() => filter);
    await open();
    const expected = applyAccountFilter(accountRows(b, filter), filter);
    expect(expected.every((r) => r.type === 'revenue' || r.type === 'expense')).toBe(true);
    expect(totals()).toContain(`${nf.format(expected.length)} accounts`);
    expect(within(screen.getByRole('list', { name: 'Active filters' })).getAllByRole('listitem')).toHaveLength(2 + 3);
    // The period narrows the postings, so the totals are those of the period.
    expect(totals()).not.toContain(money(toCents(summary.balance_check.debits_eur)));
  });

  it('reads number first for the tax advisor and name first for the finance lead', async () => {
    await open('tax_advisor');
    const heads = Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent);
    expect(heads.slice(0, 2)).toEqual(['Account', 'Name']);
    cleanup();
    await open('finance_lead');
    expect(Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent)[0]).toBe('Name');
  });
});
