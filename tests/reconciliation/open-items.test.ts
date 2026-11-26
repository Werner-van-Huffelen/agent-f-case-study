import { describe, expect, it } from 'vitest';
import { getInvoices, getSummary } from '../../src/data/api';
import { fromCents, toCents } from '../../src/data/money';
import { isEur, sumBy } from './helpers';

// Open items, EUR only. The invoice's payment state gives the open amount (`payment.open`).
// Findings these tests pin down:
//  - credit notes carry a NEGATIVE gross but a POSITIVE open amount (status `open_credit`);
//  - summary.open_items_eur_only.receivables (5,216,558.36) is the open invoices only; the open credit
//    notes (560,940.33) are left out, so the net position would be 4,655,618.03.
describe('open items, EUR only', () => {
  it('receivables are 5,216,558.36 EUR and payables 999,978.99 EUR, matching summary.json', async () => {
    const invoices = (await getInvoices()).filter(isEur);
    const receivables = sumBy(
      invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice'),
      (i) => i.payment.open.amount,
    );
    const payables = sumBy(
      invoices.filter((i) => i.direction === 'payable'),
      (i) => i.payment.open.amount,
    );
    const { open_items_eur_only } = await getSummary();
    expect(fromCents(receivables)).toBe('5216558.36');
    expect(fromCents(payables)).toBe('999978.99');
    expect(fromCents(receivables)).toBe(open_items_eur_only.receivables);
    expect(fromCents(payables)).toBe(open_items_eur_only.payables);
  });

  it('the summary counts open invoices only: the open credit notes (560,940.33) are left out, so the net position would be 4,655,618.03', async () => {
    const receivable = (await getInvoices()).filter((i) => isEur(i) && i.direction === 'receivable');
    const openInvoices = sumBy(receivable.filter((i) => i.type === 'invoice'), (i) => i.payment.open.amount);
    const openCreditNotes = sumBy(receivable.filter((i) => i.type === 'credit_note'), (i) => i.payment.open.amount);
    const { open_items_eur_only } = await getSummary();
    expect(fromCents(openInvoices)).toBe('5216558.36');
    expect(fromCents(openCreditNotes)).toBe('560940.33');
    expect(fromCents(openInvoices - openCreditNotes)).toBe('4655618.03');
    // the summary equals the invoices alone, not the net position
    expect(open_items_eur_only.receivables).toBe('5216558.36');
    expect(fromCents(openInvoices - openCreditNotes)).not.toBe(open_items_eur_only.receivables);
  });

  it('documents the sign convention: credit notes are negative in gross, positive in open, status open_credit', async () => {
    const creditNotes = (await getInvoices()).filter((i) => i.type === 'credit_note');
    expect(creditNotes.length).toBe(40);
    expect(creditNotes.every((i) => toCents(i.original.gross.amount) < 0)).toBe(true);
    expect(creditNotes.every((i) => toCents(i.payment.open.amount) > 0)).toBe(true);
    expect(creditNotes.every((i) => i.payment.status === 'open_credit')).toBe(true);
    // and the credit notes' open amount is the absolute value of what the summary totals as credit notes
    const { totals_by_currency_original } = await getSummary();
    expect(fromCents(-sumBy(creditNotes, (i) => i.payment.open.amount))).toBe(
      totals_by_currency_original['receivable:credit_note:EUR'],
    );
  });

  it('USD invoices are left out of the EUR figures', async () => {
    const usd = (await getInvoices()).filter((i) => i.payment.open.currency === 'USD');
    expect(usd.length).toBe(55);
    expect(usd.every((i) => i.direction === 'receivable' && i.type === 'invoice')).toBe(true);
    expect(sumBy(usd, (i) => i.payment.open.amount)).toBeGreaterThan(0);
  });

  it('no invoice has a negative open amount, and settled invoices have none open', async () => {
    const invoices = await getInvoices();
    expect(invoices.filter((i) => toCents(i.payment.open.amount) < 0).length).toBe(0);
    const settled = invoices.filter((i) => i.payment.status === 'paid' || i.payment.status === 'overpaid');
    expect(settled.every((i) => toCents(i.payment.open.amount) === 0)).toBe(true);
  });

  it('every open payable is paid or overdue; all 999,978.99 sits in the 70 overdue ones', async () => {
    const payable = (await getInvoices()).filter((i) => isEur(i) && i.direction === 'payable');
    expect(new Set(payable.map((i) => i.payment.status))).toEqual(new Set(['paid', 'overdue']));
    const overdue = payable.filter((i) => i.payment.status === 'overdue');
    const paid = payable.filter((i) => i.payment.status === 'paid');
    expect(overdue.length).toBe(70);
    expect(fromCents(sumBy(overdue, (i) => i.payment.open.amount))).toBe('999978.99');
    expect(paid.length).toBe(380);
    expect(sumBy(paid, (i) => i.payment.open.amount)).toBe(0);
  });
});
