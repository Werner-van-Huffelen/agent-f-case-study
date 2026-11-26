import { describe, expect, it } from 'vitest';
import { getInvoices, getSummary } from '../../src/data/api';
import { fromCents, sumCents, toCents } from '../../src/data/money';
import { sumBy } from './helpers';

// Where postings live: on invoices only (`invoice.postings`, in EUR). Bank transactions carry no postings.
describe('the books balance', () => {
  it('total debits equal total credits, 24,929,183.08 EUR each, recomputed from the invoice postings', async () => {
    const postings = (await getInvoices()).flatMap((i) => i.postings);
    const debits = sumCents(postings.map((p) => toCents(p.debit)));
    const credits = sumCents(postings.map((p) => toCents(p.credit)));
    expect(fromCents(debits)).toBe('24929183.08');
    expect(fromCents(credits)).toBe('24929183.08');
    expect(debits).toBe(credits);
  });

  it('matches the balance check in summary.json', async () => {
    const { balance_check } = await getSummary();
    const postings = (await getInvoices()).flatMap((i) => i.postings);
    expect(fromCents(sumCents(postings.map((p) => toCents(p.debit))))).toBe(balance_check.debits_eur);
    expect(fromCents(sumCents(postings.map((p) => toCents(p.credit))))).toBe(balance_check.credits_eur);
    expect(balance_check.balanced).toBe(true);
  });

  it('every single invoice balances on its own', async () => {
    const unbalanced = (await getInvoices()).filter(
      (i) =>
        sumCents(i.postings.map((p) => toCents(p.debit))) !== sumCents(i.postings.map((p) => toCents(p.credit))),
    );
    expect(unbalanced.map((i) => i.id)).toEqual([]);
  });

  it("every invoice's postings total (debits) equals its booked gross, credit notes included", async () => {
    const invoices = await getInvoices();
    const off = invoices.filter(
      (i) => sumCents(i.postings.map((p) => toCents(p.debit))) !== toCents(i.booked.gross.amount),
    );
    expect(off.map((i) => i.id)).toEqual([]);
    expect(invoices.length).toBeGreaterThan(0);
  });

  it('every posting has a debit or a credit, never both', async () => {
    const postings = (await getInvoices()).flatMap((i) => i.postings);
    const both = postings.filter((p) => toCents(p.debit) !== 0 && toCents(p.credit) !== 0);
    expect(both.length).toBe(0);
  });
});

describe('totals by currency', () => {
  it('recomputed from the invoices, they match summary.totals_by_currency_original to the cent', async () => {
    const invoices = await getInvoices();
    const groups = new Map<string, typeof invoices>();
    for (const invoice of invoices) {
      const key = `${invoice.direction}:${invoice.type}:${invoice.original.gross.currency}`;
      groups.set(key, [...(groups.get(key) ?? []), invoice]);
    }
    const recomputed: Record<string, string> = {};
    for (const [key, group] of groups) recomputed[key] = fromCents(sumBy(group, (i) => i.original.gross.amount));

    const { totals_by_currency_original } = await getSummary();
    expect(recomputed).toEqual(totals_by_currency_original);
  });

  it('has exactly the four expected groups', async () => {
    const { totals_by_currency_original } = await getSummary();
    expect(Object.keys(totals_by_currency_original).sort()).toEqual([
      'payable:invoice:EUR',
      'receivable:credit_note:EUR',
      'receivable:invoice:EUR',
      'receivable:invoice:USD',
    ]);
  });

  it('every invoice is booked in EUR, whatever its original currency', async () => {
    const invoices = await getInvoices();
    expect(invoices.every((i) => i.booked.gross.currency === 'EUR')).toBe(true);
    expect(invoices.filter((i) => i.original.gross.currency === 'USD').length).toBe(55);
  });
});
