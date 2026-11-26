import { describe, expect, it } from 'vitest';
import { decisionEffect } from '../../src/domain/effect';
import { findWhileChecking } from '../../src/domain/findings';
import { groupDecisions, scoreQuestions } from '../../src/domain/grouping';
import { emittedStringKeys } from '../../src/domain/keys';
import { DEFAULT_PRIORITY_RULES } from '../../src/domain/priority';
import { addMissingCountry, books, booksWith, STRING_KEY, unknownDecision } from './fixtures';

describe('the string keys the domain can emit', () => {
  it('is sorted, without duplicates, and every entry is a string key', () => {
    const keys = emittedStringKeys();
    expect([...new Set(keys)].sort()).toEqual(keys);
    for (const key of keys) expect(key).toMatch(STRING_KEY);
  });

  it('covers every key groups, effects and findings emit for the real data', async () => {
    const b = await books();
    const emitted = new Set(emittedStringKeys());
    const seen: string[] = [];
    for (const g of groupDecisions(b, DEFAULT_PRIORITY_RULES)) {
      seen.push(g.titleKey, g.whyKey);
      if (g.moneyAtStake.reason !== null) seen.push(g.moneyAtStake.reason);
    }
    for (const d of b.decisions) {
      for (const o of d.options) {
        // with and without a chosen record, so the settling paths are covered too
        const choices = [{}, ...[...b.invoiceById.keys()].slice(0, 3).map((recordId) => ({ recordId }))];
        for (const choice of choices) {
          const effect = decisionEffect(b, d.id, o.id, choice);
          seen.push(effect.summaryKey, ...effect.unknownKeys);
        }
      }
    }
    for (const f of findWhileChecking(b)) seen.push(f.titleKey, f.whyKey, ...f.amounts.map((a) => a.key));
    expect(seen.length).toBeGreaterThan(100);
    expect(seen.filter((key) => !emitted.has(key))).toEqual([]);
  });

  it('covers every key the urgency score emits: labels, reasons and the reasons for no money at risk', async () => {
    const real = await books();
    const b = await booksWith((data) => {
      data.decisions.push(unknownDecision('DX001', 'future_question'));
      for (const invoice of data.invoices) invoice.original.vat.amount = '0.00'; // no VAT-charged invoice: no rate
    });
    const emitted = new Set(emittedStringKeys());
    const seen = new Set<string>();
    for (const set of [real, b]) {
      for (const q of scoreQuestions(set, DEFAULT_PRIORITY_RULES)) {
        seen.add(`urgency.label.${q.label}`);
        if (q.moneyReasonKey !== null) seen.add(q.moneyReasonKey);
        for (const reason of q.reasons) seen.add(reason.key);
      }
    }
    expect([...seen].filter((key) => !emitted.has(key))).toEqual([]);
    expect(seen.size).toBeGreaterThan(10);
    expect([...emitted].filter((key) => key.startsWith('urgency.')).length).toBeGreaterThanOrEqual(seen.size);
  });

  it('covers the keys of unknown types, other currencies, direction mismatches and a second profile\'s own types', async () => {
    const b = await booksWith((data) => {
      data.decisions.push(unknownDecision('DX001', 'future_question'));
      addMissingCountry(data, 'KX001', 'DX002');
    });
    const emitted = new Set(emittedStringKeys());
    const seen = [
      ...groupDecisions(b, DEFAULT_PRIORITY_RULES).flatMap((g) => [g.titleKey, g.whyKey]),
      decisionEffect(b, 'DX001', 'yes').summaryKey,
      decisionEffect(b, 'D0002', 'no-such-option').summaryKey,
      ...decisionEffect(b, 'D0002', 'no-such-option').unknownKeys,
      ...decisionEffect(b, 'DX001', 'yes').unknownKeys,
      ...decisionEffect(b, 'D0114', 'book_other').unknownKeys,
      ...decisionEffect(b, 'D0109', 'use_export_gross').unknownKeys,
    ];
    expect(seen.filter((key) => !emitted.has(key))).toEqual([]);
  });

  it('does not depend on the tier: moving types between tiers changes no key', () => {
    const moved = structuredClone(DEFAULT_PRIORITY_RULES);
    moved.decisionTypes.overpayment.tier = 'safe';
    moved.decisionTypes.rounding_difference.tier = 'tax';
    expect(emittedStringKeys(moved)).toEqual(emittedStringKeys());
  });

  it('has a pair for a type a profile adds, and none for a type it removes', () => {
    const rules = structuredClone(DEFAULT_PRIORITY_RULES);
    rules.decisionTypes.future_question = { tier: 'other', groupBy: 'type', moneyAtStake: 'none', batchable: false };
    expect(emittedStringKeys(rules)).toContain('group.futureQuestion.title');
    expect(emittedStringKeys()).not.toContain('group.futureQuestion.title');
    delete rules.decisionTypes.overpayment;
    expect(emittedStringKeys(rules)).not.toContain('group.overpayment.title');
  });

  it('no key mixes the old tier segment or the old unknown-option name', () => {
    const keys = emittedStringKeys();
    expect(keys.filter((k) => /^group\.(tax|bookings|payments|other|housekeeping|safe)\./.test(k))).toEqual([]);
    expect(keys).not.toContain('effect.unknownOption');
    expect(keys.filter((k) => k.startsWith('effect.unknown')).every((k) => k.startsWith('effect.unknown.'))).toBe(true);
  });
});
