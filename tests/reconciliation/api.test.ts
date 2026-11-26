import { describe, expect, it } from 'vitest';
import { getAccounts, getBankTransactions, getDecisions, getInvoice, getInvoices, getPartners, getSummary } from '../../src/data/api';

describe('the api hands out copies', () => {
  it('mutating a returned array does not change the next call', async () => {
    const first = await getInvoices();
    const length = first.length;
    const id = first[0].id;
    first.pop();
    first.reverse();
    expect((await getInvoices()).length).toBe(length);
    expect((await getInvoices())[0].id).toBe(id);
  });

  it('mutating a returned object does not change the next call', async () => {
    const [first] = await getInvoices();
    const gross = first.booked.gross.amount;
    const account = first.postings[0].account;
    first.booked.gross.amount = '1.00';
    first.postings[0].account = 'changed';
    first.postings.length = 0;
    const again = (await getInvoices())[0];
    expect(again.booked.gross.amount).toBe(gross);
    expect(again.postings[0].account).toBe(account);
    const single = await getInvoice(first.id);
    expect(single?.booked.gross.amount).toBe(gross);
    single!.booked.gross.amount = '2.00';
    expect((await getInvoice(first.id))?.booked.gross.amount).toBe(gross);
  });

  it('the same holds for the summary and the other endpoints', async () => {
    const summary = await getSummary();
    const receivables = summary.open_items_eur_only.receivables;
    summary.open_items_eur_only.receivables = '0.00';
    expect((await getSummary()).open_items_eur_only.receivables).toBe(receivables);
    for (const get of [getBankTransactions, getDecisions, getPartners, getAccounts]) {
      const list = await get();
      const length = list.length;
      list.length = 0;
      expect((await get()).length).toBe(length);
    }
  });
});
