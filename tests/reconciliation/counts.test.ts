import { describe, expect, it } from 'vitest';
import { getAccounts, getBankTransactions, getDecisions, getInvoice, getInvoices, getPartners, getSummary } from '../../src/data/api';

describe('record counts', () => {
  it('has 1,770 invoices, 161 partners, 1,362 bank transactions, 25 accounts and 168 decisions', async () => {
    expect((await getInvoices()).length).toBe(1770);
    expect((await getPartners()).length).toBe(161);
    expect((await getBankTransactions()).length).toBe(1362);
    expect((await getAccounts()).length).toBe(25);
    expect((await getDecisions()).length).toBe(168);
  });

  it('agrees with the counts in summary.json', async () => {
    const { counts } = await getSummary();
    expect(counts.invoices_loaded).toBe((await getInvoices()).length);
    expect(counts.partners_loaded).toBe((await getPartners()).length);
    expect(counts.bank_transactions_loaded).toBe((await getBankTransactions()).length);
    expect(counts.open_decisions).toBe((await getDecisions()).length);
  });

  it('has decisions per type matching summary.counts.open_decisions_by_type', async () => {
    const { counts } = await getSummary();
    const actual: Record<string, number> = {};
    for (const decision of await getDecisions()) actual[decision.type] = (actual[decision.type] ?? 0) + 1;
    expect(actual).toEqual(counts.open_decisions_by_type);
  });

  it('has only open decisions, each with a unique id', async () => {
    const decisions = await getDecisions();
    expect(decisions.every((d) => d.status === 'open')).toBe(true);
    expect(new Set(decisions.map((d) => d.id)).size).toBe(decisions.length);
  });

  it('has unique ids for invoices, partners and bank transactions', async () => {
    const invoices = await getInvoices();
    const partners = await getPartners();
    const transactions = await getBankTransactions();
    expect(new Set(invoices.map((i) => i.id)).size).toBe(invoices.length);
    expect(new Set(partners.map((p) => p.id)).size).toBe(partners.length);
    expect(new Set(transactions.map((t) => t.id)).size).toBe(transactions.length);
  });
});

describe('getInvoice', () => {
  it('returns the invoice with that id, or undefined when there is none', async () => {
    const [first] = await getInvoices();
    expect((await getInvoice(first.id))?.id).toBe(first.id);
    expect(await getInvoice('RE-DOES-NOT-EXIST')).toBeUndefined();
  });
});

describe('references between resources', () => {
  it('every invoice points at a partner that exists', async () => {
    const partnerIds = new Set((await getPartners()).map((p) => p.id));
    const dangling = (await getInvoices()).filter((i) => !partnerIds.has(i.partner_id));
    expect(dangling.length).toBe(0);
  });

  it('every invoice references decisions that exist', async () => {
    const decisionIds = new Set((await getDecisions()).map((d) => d.id));
    const dangling = (await getInvoices()).flatMap((i) => i.decision_ids).filter((id) => !decisionIds.has(id));
    expect(dangling.length).toBe(0);
  });

  it('every decision reference to an invoice points at an invoice that exists', async () => {
    const invoiceIds = new Set((await getInvoices()).map((i) => i.id));
    const dangling = (await getDecisions())
      .flatMap((d) => d.references)
      .filter((r) => r.invoice !== undefined && !invoiceIds.has(r.invoice));
    expect(dangling.length).toBe(0);
  });

  it('every posting account exists in the chart of accounts', async () => {
    const accountIds = new Set((await getAccounts()).map((a) => a.account));
    const unknown = (await getInvoices()).flatMap((i) => i.postings).filter((p) => !accountIds.has(p.account));
    expect(unknown.length).toBe(0);
  });
});
