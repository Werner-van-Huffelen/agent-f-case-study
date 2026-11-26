import { describe, expect, it } from 'vitest';
import { toCents } from '../../src/data/money';
import { decisionEffect, type OptionEffect, type TotalChange } from '../../src/domain/effect';
import { books, booksWith, STRING_KEY, unknownDecision } from './fixtures';

const total = (effect: OptionEffect, key: TotalChange['key'], account?: string) =>
  effect.totals.find((t) => t.key === key && (account === undefined || t.account === account));

const delta = (change: TotalChange | undefined) => (change ? change.after.cents - change.before.cents : undefined);

describe('effect of an option before confirming', () => {
  it('classification: moves the net amount from the current expense account to the chosen one', async () => {
    const b = await books();
    const effect = decisionEffect(b, 'D0002', '6300');
    expect(effect.status).toBe('derived');
    expect(effect.records).toEqual([{ kind: 'invoice', id: 'ER-L00107-01235' }]);
    expect(delta(total(effect, 'accountBalance', '6825'))).toBe(-toCents('13257.94'));
    expect(delta(total(effect, 'accountBalance', '6300'))).toBe(toCents('13257.94'));
    expect(total(effect, 'accountBalance', '6825')!.before.cents).toBe(b.accountBalances.get('6825'));
    expect(effect.unknownKeys).toEqual([]);
  });

  it('classification: choosing the account it is already booked to changes nothing', async () => {
    const effect = decisionEffect(await books(), 'D0002', '6825');
    expect(effect.status).toBe('derived');
    expect(effect.noChange).toBe(true);
    expect(effect.totals).toEqual([]);
  });

  it('rounding: keeping net + VAT changes nothing; the export gross moves the control account by the difference', async () => {
    const b = await books();
    expect(decisionEffect(b, 'D0098', 'use_net_plus_vat').noChange).toBe(true);

    const receivable = decisionEffect(b, 'D0098', 'use_export_gross');
    expect(receivable.status).toBe('partial');
    expect(delta(total(receivable, 'accountBalance', '1200'))).toBe(1);
    expect(delta(total(receivable, 'openReceivables'))).toBe(1);
    expect(receivable.unknownKeys).toEqual(['effect.unknown.roundingAccount']);

    const payable = decisionEffect(b, 'D0001', 'use_export_gross');
    expect(delta(total(payable, 'accountBalance', '3300'))).toBe(-1);
    // already paid in full at the export gross: nothing more becomes open
    expect(delta(total(payable, 'openPayables'))).toBe(0);
  });

  it('rounding on an invoice in another currency: the base-currency effect is not derivable', async () => {
    const effect = decisionEffect(await books(), 'D0109', 'use_export_gross');
    expect(effect.status).toBe('notDerivable');
    expect(effect.unknownKeys).toContain('effect.unknown.baseCurrencyAmount');
    expect(effect.amount).toEqual({ cents: 1, currency: 'USD' });
  });

  it('overpayment: keeping it as credit changes nothing; booking it as income has no account in the data', async () => {
    const b = await books();
    expect(decisionEffect(b, 'D0118', 'keep_as_credit').noChange).toBe(true);
    const writeOff = decisionEffect(b, 'D0118', 'write_off');
    expect(writeOff.status).toBe('partial');
    expect(writeOff.amount).toEqual({ cents: 1000, currency: 'EUR' });
    expect(writeOff.unknownKeys).toContain('effect.unknown.incomeAccount');
    const refund = decisionEffect(b, 'D0118', 'refund');
    expect(refund.amount).toEqual({ cents: 1000, currency: 'EUR' });
    expect(refund.unknownKeys).toContain('effect.unknown.bankPostings');
  });

  it('unmatched receipt: assigning needs a chosen invoice; with one, its open amount goes down', async () => {
    const b = await books();
    expect(decisionEffect(b, 'D0115', 'assign_invoice').status).toBe('needsChoice');
    const effect = decisionEffect(b, 'D0115', 'assign_invoice', { recordId: 'RE-2026-00491' });
    expect(effect.status).toBe('derived');
    expect(delta(total(effect, 'openReceivables'))).toBe(-toCents('650.46'));
    expect(effect.records).toEqual([
      { kind: 'transaction', id: 'TX001332' },
      { kind: 'invoice', id: 'RE-2026-00491' },
    ]);
    expect(decisionEffect(b, 'D0115', 'leave_open').noChange).toBe(true);
    expect(decisionEffect(b, 'D0115', 'new_customer').unknownKeys).toContain('effect.unknown.liabilityAccount');
  });

  it('unexplained refund: picking a credit note lowers the open credit notes; booking it elsewhere names its account', async () => {
    const b = await books();
    const pick = decisionEffect(b, 'D0114', 'pick_credit_note', { recordId: 'RE-2026-01651' });
    expect(pick.status).toBe('derived');
    expect(delta(total(pick, 'openCreditNotes'))).toBe(-toCents('388.84'));
    const other = decisionEffect(b, 'D0114', 'book_other');
    expect(other.status).toBe('partial');
    expect(delta(total(other, 'accountBalance', '6300'))).toBe(toCents('388.84'));
    expect(other.unknownKeys).toContain('effect.unknown.bankPostings');
  });

  it('partner questions: the domestic country keeps the VAT, anything else is not derivable', async () => {
    const b = await books();
    const domestic = decisionEffect(b, 'D0166', 'DE');
    expect(domestic.status).toBe('derived');
    expect(domestic.noChange).toBe(true);
    expect(domestic.records.some((r) => r.kind === 'partner' && r.id === 'K00018')).toBe(true);
    expect(decisionEffect(b, 'D0166', 'other').status).toBe('notDerivable');
    expect(decisionEffect(b, 'D0167', 'enter').status).toBe('notDerivable');
    expect(decisionEffect(b, 'D0167', 'ask_customer').noChange).toBe(true);
    expect(decisionEffect(b, 'D0165', 'merge').totals).toEqual([]);
  });

  it('an unknown decision type or option is reported as not derivable, never guessed', async () => {
    const b = await booksWith((data) => data.decisions.push(unknownDecision('DX001', 'future_question')));
    expect(decisionEffect(b, 'DX001', 'yes').status).toBe('notDerivable');
    expect(decisionEffect(b, 'D0002', 'no-such-option').status).toBe('notDerivable');
    expect(() => decisionEffect(b, 'D9999', 'yes')).toThrow();
  });

  it('every option of every decision has an effect, with string keys only', async () => {
    const b = await books();
    for (const decision of b.decisions) {
      for (const option of decision.options) {
        const effect = decisionEffect(b, decision.id, option.id);
        expect(effect.summaryKey, `${decision.id}/${option.id}`).toMatch(STRING_KEY);
        effect.unknownKeys.forEach((key) => expect(key).toMatch(STRING_KEY));
        for (const t of effect.totals) expect(t.before.currency).toBe(t.after.currency);
      }
    }
  });
});
