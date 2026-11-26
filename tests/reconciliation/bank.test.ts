import { describe, expect, it } from 'vitest';
import { getBankTransactions, getDecisions, getInvoices, getSummary } from '../../src/data/api';

describe('bank transactions', () => {
  it('1,329 are matched and 33 are not', async () => {
    const transactions = await getBankTransactions();
    expect(transactions.filter((t) => t.match !== null).length).toBe(1329);
    expect(transactions.filter((t) => t.match === null).length).toBe(33);
    expect((await getSummary()).counts.bank_transactions_matched).toBe(1329);
  });

  it('every unmatched transaction has a decision (unmatched receipt or unexplained refund)', async () => {
    const decisionsById = new Map((await getDecisions()).map((d) => [d.id, d]));
    const unmatched = (await getBankTransactions()).filter((t) => t.match === null);
    for (const transaction of unmatched) {
      const types = (transaction.decision_ids ?? []).map((id) => decisionsById.get(id)?.type);
      expect(types.length, transaction.id).toBeGreaterThan(0);
      expect(types.every((t) => t === 'unmatched_receipt' || t === 'unexplained_refund'), transaction.id).toBe(true);
    }
  });

  it('every matched invoice reference points at an invoice that exists', async () => {
    const invoiceIds = new Set((await getInvoices()).map((i) => i.id));
    const dangling = (await getBankTransactions())
      .flatMap((t) => t.match?.invoices ?? [])
      .filter((id) => !invoiceIds.has(id));
    expect(dangling.length).toBe(0);
  });

  it('every match has a confidence between 0 and 1', async () => {
    const matches = (await getBankTransactions()).flatMap((t) => (t.match ? [t.match] : []));
    expect(matches.every((m) => m.confidence >= 0 && m.confidence <= 1)).toBe(true);
  });

  it('transaction currency agrees with the currency of its amount', async () => {
    const mismatched = (await getBankTransactions()).filter((t) => t.currency !== t.amount.currency);
    expect(mismatched.length).toBe(0);
  });
});
