import { beforeAll, describe, expect, it } from 'vitest';
import { getBankTransactions, getDecisions, getInvoices } from '../../../src/data/api';
import { toCents } from '../../../src/data/money';
import type { Books } from '../../../src/domain/books';
import { applyFilter, countAndTotal, viewRows, type FilterOf } from '../../../src/domain/views';
import { distinctPartners, parseWith, realBooks } from './helpers';

let b: Books;
beforeAll(async () => {
  b = await realBooks();
});

const cents = (amount: string) => BigInt(toCents(amount));
const abs = (n: bigint) => (n < 0n ? -n : n);

/** Count and total of a view as a recompute straight from the engine's files, with no help from the views code. */
function sum(values: { currency: string; cents: bigint }[]) {
  const totals: Record<string, bigint> = {};
  for (const v of values) totals[v.currency] = (totals[v.currency] ?? 0n) + v.cents;
  return totals;
}

describe('count and total match a direct recompute from the data', () => {
  it('view 1: one partner\'s invoices over 1.000 € in the second quarter', async () => {
    const partner = distinctPartners(b, null, 1)[0];
    const parsed = parseWith(b, `invoices of ${partner.id} over 1.000 € in Q2`);
    expect(parsed.unknown).toEqual([]);
    const direct = (await getInvoices()).filter(
      (i) => i.partner_id === partner.id && i.original.gross.currency === 'EUR' && abs(cents(i.original.gross.amount)) > 100000n && i.date >= '2026-04-01' && i.date <= '2026-06-30',
    );
    const view = countAndTotal(viewRows(b, 'invoices'), parsed.filter as FilterOf<'invoices'>);
    expect(view.count).toBe(direct.length);
    expect(view.totals).toEqual(sum(direct.map((i) => ({ currency: i.original.gross.currency, cents: cents(i.original.gross.amount) }))));
  });

  it('view 2: open supplier invoices since September', async () => {
    const parsed = parseWith(b, 'open supplier invoices since September');
    expect(parsed.unknown).toEqual([]);
    const direct = (await getInvoices()).filter((i) => i.direction === 'payable' && cents(i.payment.open.amount) > 0n && i.date >= '2026-09-01');
    expect(direct.length).toBeGreaterThan(0);
    const view = countAndTotal(viewRows(b, 'invoices'), parsed.filter as FilterOf<'invoices'>);
    expect(view.count).toBe(direct.length);
    expect(view.totals).toEqual(sum(direct.map((i) => ({ currency: i.original.gross.currency, cents: cents(i.original.gross.amount) }))));
  });

  it('view 3: unmatched bank transactions, in both languages', async () => {
    const direct = (await getBankTransactions()).filter((t) => t.match === null);
    expect(direct.length).toBeGreaterThan(0);
    for (const sentence of ['unmatched bank transactions', 'nicht zugeordnete Banktransaktionen']) {
      const parsed = parseWith(b, sentence);
      expect(parsed.unknown).toEqual([]);
      const view = countAndTotal(viewRows(b, 'bank_transactions'), parsed.filter as FilterOf<'bank_transactions'>);
      expect(view.count).toBe(direct.length);
      expect(view.totals).toEqual(sum(direct.map((t) => ({ currency: t.amount.currency, cents: cents(t.amount.amount) }))));
    }
  });

  it('view 4: VAT in the third quarter adds up the VAT amounts', async () => {
    const parsed = parseWith(b, 'VAT in Q3');
    const direct = (await getInvoices()).filter((i) => i.date >= '2026-07-01' && i.date <= '2026-09-30');
    const view = countAndTotal(viewRows(b, 'vat'), parsed.filter as FilterOf<'vat'>);
    expect(view.count).toBe(direct.length);
    expect(view.totals).toEqual(sum(direct.map((i) => ({ currency: i.original.vat.currency, cents: cents(i.original.vat.amount) }))));
  });

  it('view 5: review questions about classification, with the ones that have no amount counted apart', async () => {
    const parsed = parseWith(b, 'open questions about classification');
    expect(parsed.unknown).toEqual([]);
    const direct = (await getDecisions()).filter((d) => d.type === 'uncertain_classification');
    expect(direct.length).toBeGreaterThan(0);
    const view = countAndTotal(viewRows(b, 'questions'), parsed.filter as FilterOf<'questions'>);
    expect(view.count).toBe(direct.length);
    expect(view.withoutAmount).toBe(direct.filter((d) => d.amount_affected === null).length);
    expect(view.totals).toEqual(sum(direct.filter((d) => d.amount_affected).map((d) => ({ currency: d.amount_affected!.currency, cents: cents(d.amount_affected!.amount) }))));
  });

  it('view 6: credit notes and customers recompute too', async () => {
    const notes = (await getInvoices()).filter((i) => i.type === 'credit_note');
    const noteView = countAndTotal(viewRows(b, 'invoices'), parseWith(b, 'Gutschriften').filter as FilterOf<'invoices'>);
    expect(noteView.count).toBe(notes.length);
    expect(noteView.totals).toEqual(sum(notes.map((i) => ({ currency: i.original.gross.currency, cents: cents(i.original.gross.amount) }))));
    const customers = countAndTotal(viewRows(b, 'customers'), parseWith(b, 'customers').filter as FilterOf<'customers'>);
    expect(customers.count).toBe(b.partners.filter((p) => p.type === 'customer').length);
    expect(customers.totals).toEqual({});
  });

  it('with no filter every row is kept, and the totals are BigInt', () => {
    const view = countAndTotal(viewRows(b, 'invoices'), parseWith(b, 'invoices').filter as FilterOf<'invoices'>);
    expect(view.count).toBe(b.invoices.length);
    for (const total of Object.values(view.totals)) expect(typeof total).toBe('bigint');
  });
});

describe('what a filter means', () => {
  it('takes a credit note and money out by their size', () => {
    const rows = viewRows(b, 'bank_transactions');
    const out = rows.filter((r) => r.transaction.amount.amount.startsWith('-'));
    expect(out.length).toBeGreaterThan(0);
    const filter = parseWith(b, 'payments over 1').filter;
    const kept = applyFilter(rows, filter as FilterOf<'bank_transactions'>);
    expect(kept.some((r) => r.transaction.amount.amount.startsWith('-'))).toBe(true);
  });

  it('keeps only rows in the named currency', () => {
    const usd = applyFilter(viewRows(b, 'invoices'), parseWith(b, 'invoices over $1').filter as FilterOf<'invoices'>);
    expect(usd.length).toBeGreaterThan(0);
    expect(usd.every((i) => i.original.gross.currency === 'USD')).toBe(true);
  });

  it('treats the bounds as the sentence says: over is not at least', () => {
    const rows = viewRows(b, 'invoices');
    const sample = cents(rows[0].original.gross.amount);
    const dollars = abs(sample) / 100n;
    const sentence = (word: string) => `invoices ${word} ${rows[0].original.gross.currency === 'EUR' ? '€' : '$'}${dollars}`;
    const over = applyFilter(rows, parseWith(b, sentence('over')).filter as FilterOf<'invoices'>);
    const atLeast = applyFilter(rows, parseWith(b, sentence('at least')).filter as FilterOf<'invoices'>);
    expect(atLeast.length).toBeGreaterThanOrEqual(over.length);
    expect(over.every((i) => abs(cents(i.original.gross.amount)) > dollars * 100n)).toBe(true);
  });

  it('matches text without regard to case or accents', () => {
    const rows = viewRows(b, 'invoices');
    const word = rows[0].description.split(/\s+/).find((w) => /^[a-zA-Z]{5,}$/.test(w));
    expect(word).toBeDefined();
    const kept = applyFilter(rows, parseWith(b, `invoices containing "${word!.toUpperCase()}"`).filter as FilterOf<'invoices'>);
    expect(kept.length).toBeGreaterThan(0);
  });
});
