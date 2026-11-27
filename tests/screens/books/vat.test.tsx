// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { vatFilter, vatLines } from '../../../src/screens/vat';
import { postingRole } from '../../../src/domain';
import { sumCents, toCents } from '../../../src/data/money';
import { books, money, nf, openScreen, totals } from './helpers';

beforeEach(() => vatFilter.reset());
afterEach(cleanup);

const open = (role = 'finance_lead', extra = {}) => openScreen('#/vat', role, 'VAT', extra);
const none = new Set<string>();

describe('VAT: from the postings', () => {
  it('adds output and input VAT up to what the VAT postings of the invoices say', async () => {
    const b = await books();
    const lines = vatLines(b, {}, none);
    const vatOf = (direction: 'receivable' | 'payable') =>
      b.invoices
        .filter((i) => i.direction === direction)
        .flatMap((i) => i.postings.filter((p) => postingRole(i, p) === 'vat').map((p) => (direction === 'receivable' ? toCents(p.credit) - toCents(p.debit) : toCents(p.debit) - toCents(p.credit))))
        .reduce((sum, cents) => sum + cents, 0);
    expect(sumCents(lines.filter((l) => l.direction === 'output').map((l) => l.vat))).toBe(vatOf('receivable'));
    expect(sumCents(lines.filter((l) => l.direction === 'input').map((l) => l.vat))).toBe(vatOf('payable'));
    expect(sumCents(lines.map((l) => l.invoices))).toBe(b.invoices.length);
    await open();
    expect(totals()).toContain(`${nf.format(lines.length)} lines`);
    expect(totals()).toContain(money(vatOf('receivable')));
    expect(totals()).toContain(money(vatOf('payable')));
  });

  it('has a line for every rate the invoices carry', async () => {
    const b = await books();
    const rates = new Set(b.invoices.map((i) => i.original.vat_rate_percent));
    expect(new Set(vatLines(b, {}, none).map((l) => l.rate))).toEqual(rates);
  });

  it('opens the lineage of the VAT account from a line', async () => {
    await open();
    const row = Array.from(document.querySelectorAll('tbody tr')).find((tr) => tr.querySelector('button.ds-amount')) as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^VAT at / }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('filters on output and input VAT, with count and totals that follow', async () => {
    const b = await books();
    await open();
    fireEvent.click(within(screen.getByRole('group', { name: 'Kind of VAT' })).getByRole('radio', { name: 'Input VAT' }));
    const lines = vatLines(b, { direction: 'input' }, none);
    expect(totals()).toContain(`${nf.format(lines.length)} lines`);
    expect(totals()).toContain(money(sumCents(lines.map((l) => l.vat))));
    expect(totals()).not.toContain('Output VAT');
  });

  it('takes a typed filter from outside: a rate, a period and an amount range', async () => {
    const b = await books();
    const filter = { rates: [19], dateFrom: '2026-03-01', dateTo: '2026-06-30', amountMin: 100000 };
    vatFilter.set(() => filter);
    await open();
    const lines = vatLines(b, filter, none);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.rate === 19 && l.period >= '2026-03' && l.period <= '2026-06' && Math.abs(l.vat) >= 100000)).toBe(true);
    expect(totals()).toContain(`${nf.format(lines.length)} lines`);
    expect(within(screen.getByRole('list', { name: 'Active filters' })).getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(vatFilter.get()).toEqual({});
  });
});

describe('VAT: provisional figures and the review', () => {
  it('marks the lines behind open tax questions provisional and links to the review', async () => {
    await open();
    expect(screen.getByText('Some figures are provisional')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } });
    expect(document.querySelectorAll('.ds-amount--provisional').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Review the tax questions' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/decisions\/.+/));
  });

  it('has no provisional figure and no warning once the tax questions are answered', async () => {
    const b = await books();
    const answers: Record<string, { option: string; by: string; at: string }> = {};
    for (const decision of b.decisions) answers[decision.id] = { option: decision.options[0].id, by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' };
    await open('finance_lead', { decisions: answers });
    expect(screen.queryByText('Some figures are provisional')).toBeNull();
    expect(document.querySelectorAll('.ds-amount--provisional')).toHaveLength(0);
  });

  it('shows the tax advisor the same VAT, read only', async () => {
    const b = await books();
    await open('tax_advisor');
    expect(totals()).toContain(`${nf.format(vatLines(b, {}, none).length)} lines`);
  });
});
