import { describe, expect, it } from 'vitest';
import { fromCents } from '../../src/data/money';
import { findWhileChecking, type Finding } from '../../src/domain/findings';
import { books, booksWith, STRING_KEY } from './fixtures';

const byKind = (findings: Finding[], kind: Finding['kind']) => findings.find((f) => f.kind === kind);

describe('found while checking', () => {
  it('finds four overpaid invoices with no overpayment question, each corrected downward after payment', async () => {
    const finding = byKind(findWhileChecking(await books()), 'silentOverpayment')!;
    expect(finding.count).toBe(4);
    expect(finding.recordIds.sort()).toEqual(['RE-2026-00194', 'RE-2026-00598', 'RE-2026-00798', 'RE-2026-00964']);
    expect(finding.amounts).toEqual([{ key: 'finding.amount.overpaid', cents: 436562, currency: 'EUR' }]);
    expect(finding.params.cause).toBe('correctedDownAfterPayment');
  });

  it('detects them from the data: drop one overpayment question and its invoice joins the finding', async () => {
    const b = await booksWith((data) => {
      const index = data.decisions.findIndex((d) => d.type === 'overpayment');
      const [removed] = data.decisions.splice(index, 1);
      for (const invoice of data.invoices) invoice.decision_ids = invoice.decision_ids.filter((id) => id !== removed.id);
    });
    expect(byKind(findWhileChecking(b), 'silentOverpayment')!.count).toBe(5);
  });

  it('finds 17 bank transactions dated after the load that brought them had finished', async () => {
    const finding = byKind(findWhileChecking(await books()), 'bankTransactionAfterLoad')!;
    expect(finding.count).toBe(17);
    expect(finding.recordIds.length).toBe(17);
    expect(finding.params.loadId).toBe('load-04');
    expect(finding.amounts).toEqual([{ key: 'finding.amount.transactions', cents: 15214208, currency: 'EUR' }]);
    // each marks an invoice as paid
    expect(finding.relatedIds.length).toBe(17);
  });

  it('finds the decisions about other-currency invoices whose amount is labelled in the base currency', async () => {
    const finding = byKind(findWhileChecking(await books()), 'currencyMislabelled')!;
    expect(finding.decisionIds).toEqual(['D0109', 'D0123', 'D0143']);
    expect(finding.count).toBe(3);
    expect(finding.params.labelledCurrency).toBe('EUR');
    expect(finding.params.recordCurrency).toBe('USD');
    expect(finding.relatedIds.sort()).toEqual(['RE-2026-00874', 'RE-2026-01153']);
  });

  it('finds that open receivables leave out the open credit notes: 560,940.33', async () => {
    const finding = byKind(findWhileChecking(await books()), 'openCreditNotesLeftOut')!;
    expect(finding.count).toBe(40);
    const amount = (key: string) => finding.amounts.find((a) => a.key === key);
    expect(fromCents(amount('finding.amount.creditNotesLeftOut')!.cents)).toBe('560940.33');
    expect(fromCents(amount('finding.amount.reported')!.cents)).toBe('5216558.36');
    expect(fromCents(amount('finding.amount.netPosition')!.cents)).toBe('4655618.03');
  });

  it('raises no credit-note finding when the reported figure already nets the credit notes', async () => {
    const b = await booksWith((data) => {
      data.summary.open_items_eur_only.receivables = '4655618.03';
    });
    expect(byKind(findWhileChecking(b), 'openCreditNotesLeftOut')).toBeUndefined();
  });

  it('raises the credit-note finding whenever the reported figure is not the open invoices less the credit notes', async () => {
    // neither the invoices alone nor the net position
    const b = await booksWith((data) => {
      data.summary.open_items_eur_only.receivables = '4000000.00';
    });
    const finding = byKind(findWhileChecking(b), 'openCreditNotesLeftOut')!;
    expect(finding).toBeDefined();
    expect(finding.params.reported).toBe('other');
    const amount = (key: string) => fromCents(finding.amounts.find((a) => a.key === key)!.cents);
    expect(amount('finding.amount.reported')).toBe('4000000.00');
    expect(amount('finding.amount.openInvoices')).toBe('5216558.36');
    // the net position is what the records show, not the reported figure less the credit notes
    expect(amount('finding.amount.netPosition')).toBe('4655618.03');

    const exact = byKind(findWhileChecking(await books()), 'openCreditNotesLeftOut')!;
    expect(exact.params.reported).toBe('openInvoicesOnly');
  });

  it('raises no credit-note finding when there are no open credit notes', async () => {
    const b = await booksWith((data) => {
      for (const i of data.invoices) if (i.type === 'credit_note') i.payment.open.amount = '0.00';
      data.summary.open_items_eur_only.receivables = '1.00';
    });
    expect(byKind(findWhileChecking(b), 'openCreditNotesLeftOut')).toBeUndefined();
  });

  it('every finding uses string keys, ids and amounts only', async () => {
    const findings = findWhileChecking(await books());
    expect(findings.map((f) => f.kind).sort()).toEqual([
      'bankTransactionAfterLoad',
      'currencyMislabelled',
      'openCreditNotesLeftOut',
      'silentOverpayment',
    ]);
    for (const f of findings) {
      expect(f.titleKey).toMatch(STRING_KEY);
      expect(f.whyKey).toMatch(STRING_KEY);
      for (const a of f.amounts) {
        expect(a.key).toMatch(STRING_KEY);
        expect(Number.isInteger(a.cents)).toBe(true);
      }
    }
  });
});
