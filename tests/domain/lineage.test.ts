import { describe, expect, it } from 'vitest';
import { fromCents, sumCents, toCents } from '../../src/data/money';
import {
  accountLineage,
  balanceLineage,
  findingLineage,
  invoiceLineage,
  openCreditNotesLineage,
  openPayablesLineage,
  openReceivablesLineage,
  transactionLineage,
} from '../../src/domain/lineage';
import { findWhileChecking } from '../../src/domain/findings';
import { books, booksWith } from './fixtures';

describe('lineage of the open receivables total', () => {
  it('the invoices behind it add up to the figure the summary reports, and to the open amounts in the invoices themselves', async () => {
    const b = await books();
    const lineage = openReceivablesLineage(b);
    // the reported figure comes from the summary, the lines from the invoices: two sources
    const reported = toCents(b.summary.open_items_eur_only.receivables);
    expect(reported).toBe(toCents('5216558.36'));
    expect(lineage.total).toEqual({ cents: reported, currency: 'EUR' });
    expect(lineage.matchesReported).toBe(true);
    const lines = lineage.byPartner.flatMap((p) => p.invoices);
    expect(sumCents(lines.map((l) => l.open.cents))).toBe(reported);
    // every line is an open receivable invoice in the base currency, and no open one is missing
    const expected = b.invoices.filter(
      (i) => i.direction === 'receivable' && i.type === 'invoice' && i.payment.open.currency === 'EUR' && toCents(i.payment.open.amount) > 0,
    );
    expect(lines.map((l) => l.id).sort()).toEqual(expected.map((i) => i.id).sort());
    for (const partner of lineage.byPartner) {
      expect(partner.invoices.every((i) => i.open.cents > 0 && i.partnerId === partner.partnerId)).toBe(true);
    }
    // largest partner first
    const subtotals = lineage.byPartner.map((p) => p.subtotal.cents);
    expect([...subtotals].sort((x, y) => y - x)).toEqual(subtotals);
  });

  it('says so when the lines no longer add up to the reported figure', async () => {
    const b = await booksWith((data) => {
      data.summary.open_items_eur_only.receivables = '5216558.35';
    });
    const lineage = openReceivablesLineage(b);
    expect(lineage.matchesReported).toBe(false);
    expect(lineage.reported.cents).toBe(toCents('5216558.35'));
    expect(lineage.total.cents).toBe(toCents('5216558.36'));
  });

  it('shows the open credit notes it leaves out separately, and the net position', async () => {
    const lineage = openReceivablesLineage(await books());
    expect(lineage.creditNotesLeftOut.items.length).toBe(40);
    expect(fromCents(lineage.creditNotesLeftOut.total.cents)).toBe('560940.33');
    expect(sumCents(lineage.creditNotesLeftOut.items.map((i) => i.open.cents))).toBe(
      lineage.creditNotesLeftOut.total.cents,
    );
    expect(fromCents(lineage.netPosition.cents)).toBe('4655618.03');
    const invoiceIds = new Set(lineage.byPartner.flatMap((p) => p.invoices.map((i) => i.id)));
    expect(lineage.creditNotesLeftOut.items.some((i) => invoiceIds.has(i.id))).toBe(false);
  });

  it('shows invoices in other currencies as left out too, per currency', async () => {
    const lineage = openReceivablesLineage(await books());
    expect(lineage.otherCurrenciesLeftOut.map((c) => c.currency)).toEqual(['USD']);
    expect(lineage.otherCurrenciesLeftOut[0].count).toBe(18);
    expect(lineage.otherCurrenciesLeftOut[0].creditNotes.count).toBe(0);
  });

  it('shows open credit notes in another currency in that currency\'s bucket, apart from the invoices', async () => {
    const b = await booksWith((data) => {
      const [first, second] = data.invoices.filter((i) => i.direction === 'receivable' && i.type === 'credit_note' && toCents(i.payment.open.amount) > 0);
      first.payment.open.currency = 'USD';
      second.payment.open.currency = 'GBP';
    });
    const real = await books();
    const lineage = openReceivablesLineage(b);
    expect(lineage.otherCurrenciesLeftOut.map((c) => c.currency)).toEqual(['GBP', 'USD']);
    const usd = lineage.otherCurrenciesLeftOut.find((c) => c.currency === 'USD')!;
    expect(usd.count).toBe(18);
    expect(usd.creditNotes.count).toBe(1);
    expect(usd.creditNotes.total.currency).toBe('USD');
    const gbp = lineage.otherCurrenciesLeftOut.find((c) => c.currency === 'GBP')!;
    expect(gbp.count).toBe(0);
    expect(gbp.creditNotes.count).toBe(1);
    // the credit notes left the base-currency list
    expect(lineage.creditNotesLeftOut.items.length).toBe(38);
    expect(openReceivablesLineage(real).creditNotesLeftOut.items.length).toBe(40);
  });
});

describe('lineage of an invoice', () => {
  it('has its postings with account names and roles, balanced', async () => {
    const b = await books();
    // an invoice with VAT: receivable, revenue and VAT postings
    const lineage = invoiceLineage(b, 'RE-2026-00297')!;
    expect(lineage.postings.map((p) => p.account)).toEqual(['1200', '4400', '3806']);
    expect(lineage.postings.every((p) => typeof p.accountName === 'string' && p.accountName.length > 0)).toBe(true);
    expect(sumCents(lineage.postings.map((p) => p.debit.cents))).toBe(sumCents(lineage.postings.map((p) => p.credit.cents)));
    expect(lineage.postings.map((p) => p.role).sort()).toEqual(['control', 'net', 'vat']);
  });

  it('has its source: file, row and the load with its status', async () => {
    const lineage = invoiceLineage(await books(), 'RE-2026-00194')!;
    expect(lineage.source.load).toBe('load-02');
    expect(lineage.source.row).toBe(17);
    expect(lineage.source.loadKind).toBe('delta_export');
    expect(lineage.source.loadStatus).toBe('succeeded');
  });

  it('keeps versions in row order and marks the current one by its source, not by position', async () => {
    const b = await books();
    // corrected first, open later in the same file: the current version is the first row
    const lineage = invoiceLineage(b, 'RE-2026-00154')!;
    expect(lineage.versions.map((v) => v.row)).toEqual(b.invoiceById.get('RE-2026-00154')!.history.map((h) => h.row));
    expect(lineage.versions.map((v) => v.statusInExport)).toEqual(['corrected', 'open']);
    expect(lineage.versions.map((v) => v.isCurrent)).toEqual([true, false]);
    // across two loads the order is kept as the data gives it
    const across = invoiceLineage(b, 'RE-2026-00194')!;
    expect(across.versions.map((v) => [v.load, v.row])).toEqual([['load-01', 1107], ['load-02', 17]]);
    expect(across.versions.map((v) => v.isCurrent)).toEqual([false, true]);
  });

  it('says who decided it, how, and with what confidence', async () => {
    const b = await books();
    const byModel = b.invoices.find((i) => i.classification.decided_by === 'model')!;
    const lineage = invoiceLineage(b, byModel.id)!;
    expect(lineage.decidedBy.by).toBe('model');
    expect(lineage.decidedBy.confidence).toBe(byModel.classification.confidence);
    expect(lineage.decidedBy.modelInput).toBe(byModel.classification.model_input);
    expect(lineage.decidedBy.account).toBe(byModel.classification.account);
  });

  it('returns undefined for an invoice that does not exist', async () => {
    expect(invoiceLineage(await books(), 'RE-DOES-NOT-EXIST')).toBeUndefined();
  });
});

describe('lineage of an account balance', () => {
  it('the postings behind it add up to the balance', async () => {
    const b = await books();
    const lineage = accountLineage(b, '1200')!;
    expect(lineage.postings.length).toBeGreaterThan(0);
    expect(lineage.balance.cents).toBe(b.accountBalances.get('1200'));
    expect(sumCents(lineage.postings.map((p) => p.debit.cents))).toBe(lineage.debits.cents);
    expect(sumCents(lineage.postings.map((p) => p.credit.cents))).toBe(lineage.credits.cents);
    expect(lineage.balance.currency).toBe('EUR');
  });

  it('all account balances together come to zero (the books balance)', async () => {
    const b = await books();
    const balances = b.accounts.map((a) => accountLineage(b, a.account)!.balance.cents);
    expect(sumCents(balances)).toBe(0);
  });

  it('an account with no postings has an empty, zero lineage; an unknown account gives undefined', async () => {
    const b = await books();
    const unused = b.accounts.find((a) => !b.invoices.some((i) => i.postings.some((p) => p.account === a.account)))!;
    expect(accountLineage(b, unused.account)!.postings).toEqual([]);
    expect(accountLineage(b, unused.account)!.balance.cents).toBe(0);
    expect(accountLineage(b, '0000-not-an-account')).toBeUndefined();
  });
});

describe('lineage of the open credit notes and the open payables', () => {
  it('the credit notes behind the figure add up to the open credit notes of the books', async () => {
    const b = await books();
    const lineage = openCreditNotesLineage(b);
    const lines = lineage.byPartner.flatMap((p) => p.invoices);
    expect(lineage.total.cents).toBe(b.openItems.creditNotes);
    expect(sumCents(lines.map((l) => l.open.cents))).toBe(lineage.total.cents);
    const expected = b.invoices.filter((i) => i.direction === 'receivable' && i.type === 'credit_note' && i.payment.open.currency === 'EUR' && toCents(i.payment.open.amount) > 0);
    expect(lines.map((l) => l.id).sort()).toEqual(expected.map((i) => i.id).sort());
    expect(lineage.reported).toBeNull();
    expect(lineage.matchesReported).toBeNull();
  });

  it('the supplier invoices behind the payables add up to the reported figure, and say so when they stop doing that', async () => {
    const b = await books();
    const lineage = openPayablesLineage(b);
    expect(lineage.total).toEqual({ cents: toCents(b.summary.open_items_eur_only.payables), currency: 'EUR' });
    expect(lineage.matchesReported).toBe(true);
    expect(lineage.total.cents).toBe(b.openItems.payables);
    expect(lineage.byPartner.flatMap((p) => p.invoices).every((l) => b.invoiceById.get(l.id)!.direction === 'payable')).toBe(true);

    const off = await booksWith((data) => {
      data.summary.open_items_eur_only.payables = '1.00';
    });
    expect(openPayablesLineage(off).matchesReported).toBe(false);
  });

  it('keeps open items in another currency out of the base-currency total', async () => {
    const b = await booksWith((data) => {
      const invoice = data.invoices.find((i) => i.direction === 'payable' && toCents(i.payment.open.amount) > 0)!;
      invoice.payment.open.currency = 'USD';
    });
    const lineage = openPayablesLineage(b);
    expect(lineage.otherCurrenciesLeftOut).toHaveLength(1);
    expect(lineage.otherCurrenciesLeftOut[0]).toMatchObject({ currency: 'USD', count: 1 });
    expect(lineage.total.cents).toBe(b.openItems.payables);
  });
});

describe('lineage of the books balance', () => {
  it('adds both sides up from the postings, by account, to the balance check of the summary', async () => {
    const b = await books();
    const lineage = balanceLineage(b);
    expect(lineage.debits.cents).toBe(toCents(b.summary.balance_check.debits_eur));
    expect(lineage.credits.cents).toBe(toCents(b.summary.balance_check.credits_eur));
    expect(lineage.balanced).toBe(true);
    expect(lineage.matchesReported).toBe(true);
    expect(sumCents(lineage.accounts.map((a) => a.debits.cents))).toBe(lineage.debits.cents);
    expect(sumCents(lineage.accounts.map((a) => a.credits.cents))).toBe(lineage.credits.cents);
    // each account agrees with the account lineage, and with the balance the books keep
    for (const a of lineage.accounts) {
      expect(a.debits.cents - a.credits.cents).toBe(b.accountBalances.get(a.account));
    }
    expect(lineage.accounts.map((a) => a.account)).toEqual([...lineage.accounts.map((a) => a.account)].sort());
    expect(lineage.postingCount).toBe(b.invoices.reduce((n, i) => n + i.postings.length, 0));
  });

  it('shows the difference when a posting is changed, and that it no longer matches the reported figures', async () => {
    const b = await booksWith((data) => {
      const posting = data.invoices[0].postings.find((p) => toCents(p.debit) > 0)!;
      posting.debit = fromCents(toCents(posting.debit) + 100);
    });
    const lineage = balanceLineage(b);
    expect(lineage.balanced).toBe(false);
    expect(lineage.difference.cents).toBe(100);
    expect(lineage.matchesReported).toBe(false);
  });

  it('keeps an account the chart does not have, without a name', async () => {
    const b = await booksWith((data) => {
      data.invoices[0].postings[0].account = '99999';
    });
    expect(balanceLineage(b).accounts.find((a) => a.account === '99999')).toMatchObject({ name: null, type: null });
  });
});

describe('lineage of a bank transaction', () => {
  it('has the match, the statement row and the load', async () => {
    const b = await books();
    const tx = b.bankTransactions.find((t) => t.match && t.match.invoices.length > 0 && t.match.kind === 'full')!;
    const lineage = transactionLineage(b, tx.id)!;
    expect(lineage.amount).toEqual({ cents: toCents(tx.amount.amount), currency: tx.amount.currency });
    expect(lineage.source).toMatchObject({ file: tx.source.file, id: tx.source.id, load: tx.source.load });
    expect(lineage.source.loadKind).toBe('bank_statement');
    expect(lineage.match?.invoices.map((i) => i.id)).toEqual(tx.match!.invoices);
    for (const line of lineage.match!.invoices) expect(line.gross).toEqual({ cents: toCents(b.invoiceById.get(line.id)!.booked.gross.amount), currency: 'EUR' });
  });

  it('says there is no match for a transaction the engine could not match, and names the account of a bank fee', async () => {
    const b = await books();
    const unmatched = b.bankTransactions.find((t) => t.match === null)!;
    expect(transactionLineage(b, unmatched.id)!.match).toBeNull();
    const fee = b.bankTransactions.find((t) => t.match?.kind === 'bank_fee')!;
    const match = transactionLineage(b, fee.id)!.match!;
    expect(match.invoices).toEqual([]);
    expect(match.account).toBe(fee.match!.account);
    expect(match.accountName).toBe(b.accountById.get(fee.match!.account!)?.name ?? null);
  });

  it('has nothing for a transaction that is not in the books', async () => {
    expect(transactionLineage(await books(), 'NO-SUCH')).toBeUndefined();
  });
});

describe('lineage of a finding', () => {
  it('has the records the finding names, with their amounts, for every finding the checks make', async () => {
    const b = await books();
    const findings = findWhileChecking(b);
    expect(findings.length).toBeGreaterThan(0);
    for (const finding of findings) {
      const lineage = findingLineage(b, finding.id)!;
      expect(lineage.finding.id).toBe(finding.id);
      expect(lineage.records.map((r) => r.id)).toEqual(finding.recordIds.filter((id) => b.invoiceById.has(id) || b.transactionById.has(id)));
      expect(lineage.records.length + lineage.missing).toBe(finding.recordIds.length);
      for (const record of lineage.records) expect(record.kind).toBe(b.invoiceById.has(record.id) ? 'invoice' : 'transaction');
    }
  });

  it('has nothing for a finding that is not made', async () => {
    expect(findingLineage(await books(), 'finding:nothing')).toBeUndefined();
  });
});
