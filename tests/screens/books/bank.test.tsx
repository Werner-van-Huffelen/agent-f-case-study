// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { bankFilter, applyBankFilter } from '../../../src/screens/bank';
import { sumCents, toCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import { books, money, nf, openScreen, totals } from './helpers';

beforeEach(() => bankFilter.reset());
afterEach(cleanup);

const open = (role = 'finance_lead') => openScreen('#/bank', role, 'Bank');
const status = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Match status' })).getByRole('radio', { name }));

describe('Bank: the real counts and totals', () => {
  it('counts every payment, and the matched ones as summary.json does', async () => {
    const b = await books();
    await open();
    expect(totals()).toContain(`${nf.format(summary.counts.bank_transactions_loaded)} payments, ${nf.format(summary.counts.bank_transactions_matched)} matched`);
    expect(b.bankTransactions.filter((t) => t.match !== null).length).toBe(summary.counts.bank_transactions_matched);
  });

  it('adds up money in and out in the base currency', async () => {
    const b = await books();
    await open();
    const eur = b.bankTransactions.filter((t) => t.amount.currency === 'EUR');
    expect(totals()).toContain(money(sumCents(eur.map((t) => toCents(t.amount.amount)))));
  });

  it('filters on matched and not matched, with a count that follows', async () => {
    const b = await books();
    await open();
    status('Not matched');
    const unmatched = b.bankTransactions.filter((t) => t.match === null);
    expect(unmatched.length).toBeGreaterThan(0);
    expect(totals()).toContain(`${nf.format(unmatched.length)} payments, 0 matched`);
    expect(totals()).toContain(money(sumCents(unmatched.filter((t) => t.amount.currency === 'EUR').map((t) => toCents(t.amount.amount)))));
    status('Matched');
    expect(totals()).toContain(`${nf.format(summary.counts.bank_transactions_matched)} payments, ${nf.format(summary.counts.bank_transactions_matched)} matched`);
  });

  it('shows the matched invoice of a payment and opens it', async () => {
    await open();
    status('Matched');
    const row = document.querySelector('tbody tr') as HTMLElement;
    fireEvent.click(within(row).getAllByRole('button', { name: /^Open invoice / })[0]);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('takes a typed filter from outside: partners, amounts and dates', async () => {
    const b = await books();
    const matched = b.bankTransactions.filter((t) => t.match && t.match.invoices.length > 0);
    const partnerIds = [...new Set(matched.slice(0, 30).map((t) => b.invoiceById.get(t.match!.invoices[0])!.partner_id))].slice(0, 2);
    const filter = { status: 'all' as const, partnerIds, dateFrom: '2026-02-01', dateTo: '2026-07-31', amountMin: 50000 };
    const expected = matched.filter(
      (t) =>
        t.booking_date >= '2026-02-01' &&
        t.booking_date <= '2026-07-31' &&
        Math.abs(toCents(t.amount.amount)) >= 50000 &&
        t.match!.invoices.some((id) => partnerIds.includes(b.invoiceById.get(id)!.partner_id)),
    );
    bankFilter.set(() => filter);
    await open();
    expect(applyBankFilter(b, filter, true).length).toBe(expected.length);
    expect(within(screen.getByRole('list', { name: 'Active filters' })).getAllByRole('listitem')).toHaveLength(partnerIds.length + 3);
    expect(totals()).toContain(`${nf.format(expected.length)} payments`);
  });
});

describe('Bank: bank details are masked, and not there for the tax advisor', () => {
  it('shows the counterparty and the reference as they are to the finance lead (decision 239)', async () => {
    await open();
    const row = document.querySelector('tbody tr') as HTMLElement;
    expect(within(row).queryByRole('button', { name: /^Show / })).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Show name' })).toHaveLength(0);
  });

  it('opens where a payment came from when its row is clicked (decision 240)', async () => {
    await open();
    const row = document.querySelector('tbody tr') as HTMLElement;
    const id = row.querySelector('.ds-list__primary')!.textContent!;
    fireEvent.click(row.querySelectorAll('td')[1]);
    expect(await screen.findByRole('dialog', { name: `Where payment ${id} came from` })).toBeTruthy();
  });

  it('matches a payment from Bank in the review\'s side-by-side view (decision 241)', async () => {
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Not matched' }));
    expect(await screen.findByRole('button', { name: 'Match side by side' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Find a match' })[0]);
    const view = within(await screen.findByRole('dialog', { name: 'Match payments' }));
    fireEvent.click(view.getAllByRole('button', { name: /^Match/ }).find((b) => b.textContent === 'Match')!);
    fireEvent.click(view.getByRole('button', { name: 'Back to Bank' }));
    expect(await screen.findAllByText('Matched by you')).toHaveLength(1);
  });

  it('gives the tax advisor neither column nor value', async () => {
    const b = await books();
    await open('tax_advisor');
    expect(screen.queryByRole('columnheader', { name: 'Paid by or to' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Reference' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
    const text = document.body.textContent ?? '';
    const secrets = b.bankTransactions.slice(0, 200).flatMap((t) => [t.counterparty_iban, t.counterparty_name]).filter((value) => value !== '');
    expect(secrets.length).toBeGreaterThan(0);
    for (const secret of secrets) expect(text).not.toContain(secret);
  });

  it('does not match a typed name for a role that cannot see it', async () => {
    const b = await books();
    await open('tax_advisor');
    const name = b.bankTransactions.find((t) => t.counterparty_name.length > 3)!.counterparty_name;
    act(() => bankFilter.set({ text: name })); // the list's own search box is Search and filter now (decision 245)
    expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
  });
});

describe('Bank: the match banner instead of the load notice (decision 243)', () => {
  it('offers Match side by side on any view, and no longer explains the re-run load here', async () => {
    await open();
    expect(screen.queryByText(/stopped and ran again/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Match side by side' })).toBeTruthy();
  });
});

describe('Bank: where the statements come from (decision 223)', () => {
  it('says they came as a file and offers to connect, for whoever may sign off', async () => {
    await open();
    expect(screen.getByText(/These came in as a file/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Connect your bank' }));
    expect(window.location.hash).toBe('#/settings');
  });

  it('says the bank is connected once it is, marked Demo', async () => {
    await openScreen('#/bank', 'finance_lead', 'Bank', { bankConnection: { method: 'ebics', by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' } });
    expect(screen.getByText(/New statements come from your bank \(EBICS\)/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect your bank' })).toBeNull();
  });

  it('offers no Connect to the tax advisor', async () => {
    await open('tax_advisor');
    expect(screen.queryByRole('button', { name: 'Connect your bank' })).toBeNull();
  });
});
