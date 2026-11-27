// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { selectionRows, partnerOpen } from '../../../src/screens/lineage/rows';
import { invoiceFilter, applyInvoiceFilter } from '../../../src/screens/books';
import { bankFilter, applyBankFilter } from '../../../src/screens/bank';
import { accountFilter, accountRows, applyAccountFilter } from '../../../src/screens/accounts';
import { customerFilter, partnerRows, applyPartnerFilter } from '../../../src/screens/customers';
import { vatFilter, vatLines } from '../../../src/screens/vat';
import { lineFilter, vatInvoices } from '../../../src/screens/vat/filter';
import { sumCents, toCents } from '../../../src/data/money';
import { wordsLocale } from '../../../src/profile';
import type { SelectionTarget } from '../../../src/app/Navigation';
import { formatDate } from '../../../src/screens/lineage/shared';
import { books, money, openScreen, profile, totals } from './helpers';

beforeEach(() => {
  for (const store of [invoiceFilter, bankFilter, accountFilter, customerFilter, vatFilter]) store.reset();
});
afterEach(cleanup);

const none = { groupOfPartner: new Map<string, string>(), seeBankDetails: true };
const panel = () => screen.findByRole('complementary', { name: 'Where this number comes from' });
const sel = (screen_: SelectionTarget['screen'], filter: unknown, measure?: SelectionTarget['measure']) => ({ kind: 'selection', id: 'x', screen: screen_, filter, measure }) as SelectionTarget;

describe('selections add up: the rows behind a filtered total', () => {
  it('invoices: the rows sum to the open amount of the filter', async () => {
    const b = await books();
    const filter = { kind: 'sales' as const, status: 'noPayment' as const, dateFrom: '2026-03-01', dateTo: '2026-06-30', amountMin: 100000 };
    const { rows, total } = selectionRows(b, sel('invoices', filter), none);
    const expected = applyInvoiceFilter(b.invoices, filter).filter((i) => i.payment.open.currency === 'EUR');
    expect(rows.length).toBe(applyInvoiceFilter(b.invoices, filter).length);
    expect(total.cents).toBe(sumCents(expected.map((i) => toCents(i.payment.open.amount))));
    expect(sumCents(rows.filter((r) => r.inTotal).map((r) => r.money.cents))).toBe(total.cents);
  });

  it('bank: the rows sum to the money in and out of the filter', async () => {
    const b = await books();
    const filter = { status: 'unmatched' as const };
    const { rows, total } = selectionRows(b, sel('bank', filter), none);
    const eur = applyBankFilter(b, filter, true).filter((t) => t.amount.currency === 'EUR');
    expect(rows.length).toBe(applyBankFilter(b, filter, true).length);
    expect(total.cents).toBe(sumCents(eur.map((t) => toCents(t.amount.amount))));
  });

  it('accounts: the rows sum to the debits and to the credits of the filter', async () => {
    const b = await books();
    const filter = { types: ['revenue' as const, 'expense' as const] };
    const rows = applyAccountFilter(accountRows(b), filter);
    expect(selectionRows(b, sel('accounts', filter, 'debit'), none).total.cents).toBe(sumCents(rows.map((r) => r.debit)));
    expect(selectionRows(b, sel('accounts', filter, 'credit'), none).total.cents).toBe(sumCents(rows.map((r) => r.credit)));
  });

  it('customers: the rows sum to the open amount of the filter', async () => {
    const b = await books();
    const filter = { status: 'open' as const, amountMin: 1000000 };
    const expected = applyPartnerFilter(partnerRows(b, 'customer', new Map()), filter);
    const { rows, total } = selectionRows(b, sel('customers', filter), none);
    expect(rows.length).toBe(expected.length);
    expect(total.cents).toBe(sumCents(expected.map((r) => r.open)));
  });

  it('VAT: the invoices behind a line sum to the line, and those behind output and input to their totals', async () => {
    const b = await books();
    const filter = { dateFrom: '2026-02-01', dateTo: '2026-08-31' };
    const lines = vatLines(b, filter, new Set());
    for (const line of lines.slice(0, 6)) {
      const behind = selectionRows(b, sel('vat', lineFilter(filter, line)), none);
      expect(behind.total.cents, line.key).toBe(line.vat);
      expect(behind.rows.length, line.key).toBe(line.invoices);
    }
    const output = sumCents(lines.filter((l) => l.direction === 'output').map((l) => l.vat));
    const input = sumCents(lines.filter((l) => l.direction === 'input').map((l) => l.vat));
    expect(selectionRows(b, sel('vat', filter, 'output'), none).total.cents).toBe(output);
    expect(selectionRows(b, sel('vat', filter, 'input'), none).total.cents).toBe(input);
    expect(vatInvoices(b, filter).length).toBe(sumCents(lines.map((l) => l.invoices)));
  });

  it('a partner: the open invoices sum to the figure on the list, and the credit notes stay out of it', async () => {
    const b = await books();
    for (const type of ['customer', 'supplier'] as const) {
      const rows = partnerRows(b, type, new Map()).filter((r) => r.open > 0).slice(0, 5);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        const open = partnerOpen(b, { kind: 'partner', id: row.id })!;
        expect(open.total.cents, row.id).toBe(row.open);
        expect(sumCents(open.invoices.map((l) => l.open.cents)), row.id).toBe(row.open);
      }
    }
    const withCredit = b.invoices.find((i) => i.type === 'credit_note' && toCents(i.payment.open.amount) > 0)!;
    const open = partnerOpen(b, { kind: 'partner', id: withCredit.partner_id })!;
    expect(open.creditNotes.map((l) => l.id)).toContain(withCredit.id);
    expect(open.invoices.map((l) => l.id)).not.toContain(withCredit.id);
  });
});

describe('the rows and the filter line read in words', () => {
  it('a bank row shows its booking date in the profile\'s format, not as an ISO string', async () => {
    const b = await books();
    const { rows } = selectionRows(b, sel('bank', { status: 'unmatched' as const }), { ...none, locale: profile.locale });
    const first = b.bankTransactions.find((t) => t.id === rows[0].key)!;
    expect(rows[0].sub).toBe(formatDate(first.booking_date, profile.locale));
    expect(rows[0].sub).not.toBe(first.booking_date);
  });

  it('the filter line names a country in the profile\'s words', async () => {
    const b = await books();
    const code = partnerRows(b, 'customer', new Map()).find((r) => r.open > 0 && r.country)!.country!;
    customerFilter.set(() => ({ countries: [code], status: 'open' }));
    await openScreen('#/customers', 'finance_lead', 'Customers');
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getAllByRole('button')[0]);
    const line = (await panel()).querySelector('.ds-lineage__note')!.textContent!;
    expect(line).toContain(new Intl.DisplayNames([wordsLocale(profile)], { type: 'region' }).of(code));
    expect(line).not.toContain(` ${code}`);
  });
});

describe('selections open from the footers', () => {
  it('a filtered invoice total opens the rows behind it', async () => {
    const b = await books();
    const filter = { kind: 'sales' as const, status: 'open' as const, dateFrom: '2026-03-01', dateTo: '2026-06-30' };
    invoiceFilter.set(() => filter);
    await openScreen('#/books', 'finance_lead', 'Invoices');
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Open receivables/ }));
    const side = within(await panel());
    const rows = applyInvoiceFilter(b.invoices, filter);
    const expected = money(sumCents(rows.filter((i) => i.payment.open.currency === 'EUR').map((i) => toCents(i.payment.open.amount))));
    expect(totals()).toContain(expected);
    expect(side.getByText(/^Filters:/).textContent).toContain('Sales invoices');
    expect(side.getAllByRole('listitem').length).toBeGreaterThan(0);
    expect((side.getByText('Rows').nextSibling as HTMLElement).textContent).toBe(String(rows.length));
    expect(side.getAllByText((_, el) => (el?.textContent ?? '').replace(/\s/g, ' ') === expected).length).toBeGreaterThan(0);
    // A row's amount opens that invoice.
    fireEvent.click(side.getAllByRole('button', { name: /^Amount of RE-/ })[0]);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('a VAT line and a VAT total open the invoices behind them', async () => {
    await openScreen('#/vat', 'finance_lead', 'VAT');
    const row = document.querySelector('tbody tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^VAT at / }));
    expect(within(await panel()).getAllByRole('listitem').length).toBeGreaterThan(0);
    cleanup();
    await openScreen('#/vat', 'finance_lead', 'VAT');
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Input VAT/ }));
    expect(within(await panel()).getByText('Total')).toBeTruthy();
  });

  it('a partner amount opens its open invoices', async () => {
    await openScreen('#/customers', 'finance_lead', 'Customers');
    const row = document.querySelector('tbody tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^Open receivables of / }));
    const side = within(await panel());
    expect(side.getByText('Open invoices')).toBeTruthy();
    expect(side.getAllByRole('button', { name: /^Open amount of / }).length).toBeGreaterThan(0);
  });

  it('a filtered bank total opens the payments behind it', async () => {
    bankFilter.set(() => ({ status: 'unmatched' }));
    await openScreen('#/bank', 'finance_lead', 'Bank');
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Money in and out/ }));
    expect(within(await panel()).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('a filtered account total opens the accounts behind it', async () => {
    accountFilter.set(() => ({ types: ['revenue'] }));
    await openScreen('#/accounts', 'finance_lead', 'Accounts');
    fireEvent.click(within(document.querySelector('.ds-list__totals') as HTMLElement).getByRole('button', { name: /^Total credit/ }));
    expect(within(await panel()).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});
