import { describe, expect, it } from 'vitest';
import { fromCents } from '../../src/data/money';
import { groupDecisions, scoreQuestions } from '../../src/domain/grouping';
import { emittedStringKeys } from '../../src/domain/keys';
import { DEFAULT_PRIORITY_RULES, type PriorityRules } from '../../src/domain/priority';
import { standardVatRate } from '../../src/domain/urgency';
import { books, booksWith, STRING_KEY, unknownDecision } from './fixtures';

const rulesWith = (change: (rules: PriorityRules) => void): PriorityRules => {
  const rules = structuredClone(DEFAULT_PRIORITY_RULES);
  change(rules);
  return rules;
};

const byId = <T extends { decisionId: string }>(entries: T[]): Record<string, T> =>
  Object.fromEntries(entries.map((e) => [e.decisionId, e]));

describe('every question gets a score and a label', () => {
  it('168 questions, each with a whole score from 0 to 100 and a label that matches the thresholds', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    expect(scores.length).toBe(168);
    expect(new Set(scores.map((q) => q.decisionId)).size).toBe(168);
    for (const q of scores) {
      expect(Number.isInteger(q.score), q.decisionId).toBe(true);
      expect(q.score, q.decisionId).toBeGreaterThanOrEqual(0);
      expect(q.score, q.decisionId).toBeLessThanOrEqual(100);
      const expected = q.score >= 60 ? 'doNow' : q.score >= 40 ? 'next' : 'canWait';
      expect(q.label, q.decisionId).toBe(expected);
    }
    const counts = { doNow: 0, next: 0, canWait: 0 };
    for (const q of scores) counts[q.label]++;
    expect(counts.doNow + counts.next + counts.canWait).toBe(168);
    // Decision 213: Next starts at 40, so classifications that change nothing owed (35) can wait.
    expect(counts).toEqual({ doNow: 2, next: 51, canWait: 115 });
  });

  it('the score is the rounded sum of the four factors, each within its range', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    for (const q of scores) {
      const { consequence, moneyAtRisk, unblocks, quick } = q.factors;
      expect(consequence).toBeGreaterThanOrEqual(0);
      expect(consequence).toBeLessThanOrEqual(40);
      expect(moneyAtRisk).toBeGreaterThanOrEqual(0);
      expect(moneyAtRisk).toBeLessThanOrEqual(30);
      expect(unblocks).toBeGreaterThanOrEqual(0);
      expect(unblocks).toBeLessThanOrEqual(15);
      expect(quick).toBeGreaterThanOrEqual(0);
      expect(quick).toBeLessThanOrEqual(15);
      expect(q.score, q.decisionId).toBe(Math.round(consequence + moneyAtRisk + unblocks + quick));
    }
  });

  it('consequence points come from the kind of the question', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    expect(scores.D0168.kind).toBe('zeroRatedNoVatId');
    expect(scores.D0168.factors.consequence).toBe(40);
    expect(scores.D0166.factors.consequence).toBe(32); // missing country
    expect(scores.D0167.factors.consequence).toBe(20); // malformed id, VAT charged
    expect(scores.D0165.factors.consequence).toBe(12); // possible duplicate partner
    const kinds = new Map(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES).map((q) => [q.kind, q.factors.consequence]));
    expect(kinds.get('overpayment')).toBe(28);
    expect(kinds.get('unmatchedReceipt')).toBe(28);
    expect(kinds.get('unexplainedRefund')).toBe(28);
    expect(kinds.get('uncertainClassification')).toBe(20);
    expect(kinds.get('roundingDifference')).toBe(4);
  });

  it('a type the rules do not list gets the generic consequence', async () => {
    const b = await booksWith((data) => data.decisions.push(unknownDecision('DX001', 'future_question')));
    const q = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES)).DX001;
    expect(q.kind).toBe('generic');
    expect(q.factors.consequence).toBe(20);
    expect(q.moneyAtRisk).toBeNull();
    expect(q.tier).toBe('other');
  });
});

describe('money at risk', () => {
  it('zero-rated without a valid VAT id: the VAT due on the zero-rated invoices, not the volume of the partner', async () => {
    const b = await books();
    const q = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES)).D0168;
    // Net of K00059's zero-rated invoices after its credit note (EUR 81,660.65) at the 19 % found in the books.
    expect(standardVatRate(b, 'K00059')).toBe(19);
    expect(q.moneyAtRisk).toEqual({ cents: 1551552, currency: 'EUR' });
    const [group] = groupDecisions(b, DEFAULT_PRIORITY_RULES);
    expect(q.moneyAtRisk!.cents).toBeLessThan(group.moneyAtStake.cents!);
  });

  it('the standard rate comes from the data: a made-up rate in the books is used, 19 is not hard-coded', async () => {
    const b = await booksWith((data) => {
      for (const invoice of data.invoices) {
        if (invoice.original.vat_rate_percent === 19) invoice.original.vat_rate_percent = 20;
      }
    });
    expect(standardVatRate(b, 'K00059')).toBe(20);
    const q = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES)).D0168;
    expect(q.moneyAtRisk!.cents).toBe(1633213); // 8,166,065 cents at 20 %
  });

  it('with no VAT-charged invoice anywhere there is no rate: no money, with a reason', async () => {
    const b = await booksWith((data) => {
      for (const invoice of data.invoices) {
        invoice.original.vat_rate_percent = 0;
        invoice.original.vat.amount = '0.00';
      }
    });
    expect(standardVatRate(b, 'K00059')).toBeNull();
    const q = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES)).D0168;
    expect(q.moneyAtRisk).toBeNull();
    expect(q.moneyReasonKey).toBe('urgency.moneyAtRisk.none.noVatRate');
    expect(q.factors.moneyAtRisk).toBe(0);
  });

  it('missing country: the VAT booked on the partner\'s invoices', async () => {
    const q = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES)).D0166;
    expect(q.moneyAtRisk).toEqual({ cents: 2437298, currency: 'EUR' });
  });

  it('malformed id on a partner that is charged VAT, and a possible duplicate: no money, with a reason', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    expect(scores.D0167.moneyAtRisk).toBeNull();
    expect(scores.D0167.moneyReasonKey).toBe('urgency.moneyAtRisk.none.vatCharged');
    expect(scores.D0167.factors.moneyAtRisk).toBe(0);
    expect(scores.D0165.moneyAtRisk).toBeNull();
    expect(scores.D0165.moneyReasonKey).toBe('urgency.moneyAtRisk.none.masterDataOnly');
  });

  it('classification: only its effect on what is owed (VAT); payments: the transaction; rounding: cents', async () => {
    const b = await books();
    const scores = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES));
    // Moving an invoice between expense accounts with the same VAT treatment changes nothing that is owed.
    const classifications = b.decisions.filter((d) => d.type === 'uncertain_classification');
    for (const d of classifications) {
      expect(scores[d.id].moneyAtRisk, d.id).toBeNull();
      expect(scores[d.id].moneyReasonKey, d.id).toBe('urgency.moneyAtRisk.none.owedUnchanged');
    }
    // When the VAT treatment differs, the invoice's VAT is at risk.
    const first = classifications[0];
    const changed = await booksWith((data) => {
      data.invoices.find((i) => i.id === first.references[0].invoice)!.original.vat_rate_percent = 7;
    });
    const invoice = changed.invoiceById.get(first.references[0].invoice!)!;
    const rescored = byId(scoreQuestions(changed, DEFAULT_PRIORITY_RULES));
    expect(fromCents(rescored[first.id].moneyAtRisk!.cents)).toBe(invoice.booked.vat.amount.replace('-', ''));
    const receipt = b.decisions.find((d) => d.type === 'unmatched_receipt')!;
    const transaction = b.transactionById.get(receipt.references[0].transaction!)!;
    expect(fromCents(scores[receipt.id].moneyAtRisk!.cents)).toBe(transaction.amount.amount.replace('-', ''));
    const rounding = scoreQuestions(b, DEFAULT_PRIORITY_RULES).filter((q) => q.kind === 'roundingDifference');
    expect(rounding.every((q) => q.moneyAtRisk === null || q.moneyAtRisk.cents < 100)).toBe(true);
  });

  it('amounts in another currency earn no points and say why; currencies are never mixed', async () => {
    const b = await books();
    const scores = scoreQuestions(b, DEFAULT_PRIORITY_RULES);
    expect(scores.every((q) => q.moneyAtRisk === null || q.moneyAtRisk.currency === b.baseCurrency)).toBe(true);
    const foreign = scores.filter((q) => q.moneyAtRisk === null && q.moneyReasonKey === 'urgency.moneyAtRisk.none.onlyOtherCurrencies');
    expect(foreign.length).toBeGreaterThan(0); // the USD overpayments and the USD rounding difference
    for (const q of foreign) expect(q.factors.moneyAtRisk, q.decisionId).toBe(0);
    for (const q of scores) {
      expect(q.moneyReasonKey === null, q.decisionId).toBe(q.moneyAtRisk !== null);
      if (q.moneyReasonKey !== null) expect(q.moneyReasonKey).toMatch(STRING_KEY);
    }
  });

  it('points follow a log scale: 30 x log10(1 + euros) / log10(1 + 100000), capped', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    for (const q of scores) {
      if (q.moneyAtRisk === null) continue;
      const euros = q.moneyAtRisk.cents / 100;
      const expected = 30 * Math.min(1, Math.log10(1 + euros) / Math.log10(1 + 100000));
      expect(q.factors.moneyAtRisk, q.decisionId).toBeCloseTo(expected, 9);
    }
    // at EUR 100,000 and beyond, all 30 points and no more
    const b = await booksWith((data) => {
      const decision = data.decisions.find((d) => d.type === 'unmatched_receipt')!;
      data.bankTransactions.find((t) => t.id === decision.references[0].transaction)!.amount.amount = '250000.00';
    });
    const decision = b.decisions.find((d) => d.type === 'unmatched_receipt')!;
    expect(byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES))[decision.id].factors.moneyAtRisk).toBe(30);
  });

  it('money stays in integer cents: no float drift', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    for (const q of scores) {
      if (q.moneyAtRisk !== null) expect(Number.isSafeInteger(q.moneyAtRisk.cents), q.decisionId).toBe(true);
    }
    // 0.1 + 0.2 style amounts: a made-up invoice with awkward cents adds up exactly.
    const b = await booksWith((data) => {
      const decision = data.decisions.find((d) => d.type === 'unmatched_receipt')!;
      data.bankTransactions.find((t) => t.id === decision.references[0].transaction)!.amount.amount = '0.30';
    });
    const decision = b.decisions.find((d) => d.type === 'unmatched_receipt')!;
    expect(byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES))[decision.id].moneyAtRisk!.cents).toBe(30);
  });
});

describe('dependencies are a hard rule', () => {
  it('finds the questions on the records of a partner with an open master-data question', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    const blocked = (id: string) => scores[id].blocks;
    expect(blocked('D0166')).toEqual(['D0109', 'D0123']); // missing country on K00018
    expect(scores.D0109.blockedBy).toEqual(['D0166']);
    expect(scores.D0123.blockedBy).toEqual(['D0166']);
    expect(blocked('D0165').length).toBe(2); // possible duplicate K00004 / K00161
    expect(blocked('D0167')).toEqual([]);
    expect(blocked('D0168')).toEqual([]);
    const all = Object.values(scores);
    expect(all.filter((q) => q.blockedBy.length > 0).length).toBe(4);
    // Master-data questions never wait for each other.
    expect(all.filter((q) => q.kind !== 'roundingDifference' && q.blocks.length > 0).every((q) => q.blockedBy.length === 0)).toBe(true);
    // blocks and blockedBy agree
    for (const q of all) for (const id of q.blocks) expect(scores[id].blockedBy).toContain(q.decisionId);
  });

  it('unblocks: 15 x min(1, n / 10)', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    expect(scores.D0166.factors.unblocks).toBeCloseTo(3, 9);
    expect(scores.D0168.factors.unblocks).toBe(0);
    expect(scores.D0109.factors.unblocks).toBe(0);
  });

  it('a blocked question never sorts above a question it waits on: real data', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    const position = new Map(scores.map((q, index) => [q.decisionId, index]));
    expect(scores.some((q) => q.blockedBy.length > 0)).toBe(true);
    for (const q of scores) {
      for (const id of q.blockedBy) expect(position.get(id)!, `${id} before ${q.decisionId}`).toBeLessThan(position.get(q.decisionId)!);
    }
    // the same holds for the groups
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const groupOf = new Map(groups.flatMap((g) => g.decisionIds.map((id) => [id, g.rank] as const)));
    for (const q of scores) {
      for (const id of q.blockedBy) expect(groupOf.get(id)!).toBeLessThanOrEqual(groupOf.get(q.decisionId)!);
    }
  });

  it('a blocker with a low score is raised above its dependents; its score does not change', async () => {
    // A made-up question about the partner of the biggest classification question, with no consequence at all.
    const base = await books();
    const top = byId(scoreQuestions(base, DEFAULT_PRIORITY_RULES));
    const classification = base.decisions.find((d) => d.type === 'uncertain_classification')!;
    const partner = base.invoiceById.get(classification.references[0].invoice!)!.partner_id;
    const b = await booksWith((data) => {
      const template = data.decisions.find((d) => d.type === 'missing_country')!;
      data.decisions.push({ ...structuredClone(template), id: 'DX900', references: [{ partner }] });
    });
    const rules = rulesWith((r) => {
      r.urgency.consequence.missingCountry = 0;
      r.urgency.effortMinutes.missing_country = 5;
      r.urgency.maxPoints.moneyAtRisk = 0;
      r.urgency.maxPoints.unblocks = 0;
      r.decisionTypes.missing_country.tier = 'safe'; // the last tier: far below the questions it blocks
    });
    const scores = scoreQuestions(b, rules);
    const entry = byId(scores).DX900;
    expect(entry.blocks.length).toBeGreaterThan(0);
    expect(entry.score).toBeLessThan(35); // its own score is low
    const blockedScores = entry.blocks.map((id) => byId(scores)[id].score);
    expect(Math.max(...blockedScores)).toBeGreaterThan(entry.score);
    const position = new Map(scores.map((q, index) => [q.decisionId, index]));
    for (const id of entry.blocks) expect(position.get('DX900')!).toBeLessThan(position.get(id)!);
    expect(byId(scores)[classification.id].blockedBy).toContain('DX900');
    const groups = groupDecisions(b, rules);
    const blockerGroup = groups.find((g) => g.decisionIds.includes('DX900'))!;
    const dependentGroup = groups.find((g) => g.decisionIds.includes(classification.id))!;
    expect(blockerGroup.tier).toBe('safe'); // it keeps its tier ...
    expect(blockerGroup.rank).toBeLessThan(dependentGroup.rank); // ... but moves up in the order
    expect(blockerGroup.topScore).toBe(entry.score); // and keeps its score
    expect(top[classification.id].blockedBy).toEqual([]);
    // every other pair holds too
    for (const q of scores) for (const id of q.blockedBy) expect(position.get(id)!).toBeLessThan(position.get(q.decisionId)!);
  });

  it('which types are master data is in the rules', async () => {
    const rules = rulesWith((r) => {
      r.urgency.masterDataTypes = [];
    });
    const scores = scoreQuestions(await books(), rules);
    expect(scores.every((q) => q.blocks.length === 0 && q.blockedBy.length === 0)).toBe(true);
  });
});

describe('quick to check', () => {
  it('batches are quick and their effort is divided by the group size', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    const rounding = scores.filter((q) => q.kind === 'roundingDifference');
    expect(rounding.length).toBe(24);
    expect(rounding.every((q) => q.quick)).toBe(true);
    expect(rounding[0].factors.quick).toBeCloseTo(15 * (1 - 0.25 / 24 / 5), 9);
    const overpayments = scores.filter((q) => q.kind === 'overpayment');
    expect(overpayments.every((q) => q.quick)).toBe(true);
    expect(overpayments[0].factors.quick).toBeCloseTo(15 * (1 - 1 / 18 / 5), 9);
  });

  it('a question on its own is not quick; points follow its effort', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    expect(scores.D0166.quick).toBe(false);
    expect(scores.D0166.factors.quick).toBeCloseTo(15 * (1 - 3 / 5), 9);
    expect(scores.D0168.factors.quick).toBe(0); // 5 minutes: no points
    expect(scores.D0165.factors.quick).toBeCloseTo(15 * (1 - 1 / 5), 9);
  });

  it('effort above the cap earns nothing, never less than nothing', async () => {
    const rules = rulesWith((r) => {
      r.urgency.effortMinutes.missing_country = 60;
    });
    expect(byId(scoreQuestions(await books(), rules)).D0166.factors.quick).toBe(0);
  });
});

describe('labels, reasons and the rules are data', () => {
  it('changing a weight changes the scores; changing a threshold changes the labels', async () => {
    const b = await books();
    const before = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES));
    const lessMoney = byId(scoreQuestions(b, rulesWith((r) => { r.urgency.maxPoints.moneyAtRisk = 10; })));
    const receiptId = b.decisions.find((d) => d.type === 'unmatched_receipt')!.id;
    expect(lessMoney[receiptId].score).toBeLessThan(before[receiptId].score);
    expect(lessMoney[receiptId].factors.moneyAtRisk).toBeCloseTo(before[receiptId].factors.moneyAtRisk / 3, 9);
    const heavier = byId(scoreQuestions(b, rulesWith((r) => { r.urgency.consequence.roundingDifference = 20; })));
    const roundingId = b.decisions.find((d) => d.type === 'rounding_difference')!.id;
    expect(heavier[roundingId].score).toBeGreaterThan(before[roundingId].score);
    const strict = byId(scoreQuestions(b, rulesWith((r) => { r.urgency.labels = { doNow: 101, next: 101 }; })));
    expect(Object.values(strict).every((q) => q.label === 'canWait')).toBe(true);
    expect(Object.values(before).some((q) => q.label !== 'canWait')).toBe(true);
  });

  it('each question carries at most two reasons: string keys with params', async () => {
    const scores = scoreQuestions(await books(), DEFAULT_PRIORITY_RULES);
    const emitted = new Set(emittedStringKeys());
    for (const q of scores) {
      expect(q.reasons.length, q.decisionId).toBeGreaterThanOrEqual(1);
      expect(q.reasons.length, q.decisionId).toBeLessThanOrEqual(2);
      for (const reason of q.reasons) {
        expect(reason.key).toMatch(STRING_KEY);
        expect(reason.key.startsWith('urgency.reason.')).toBe(true);
        expect(emitted.has(reason.key), reason.key).toBe(true);
        for (const value of Object.values(reason.params)) expect(['string', 'number']).toContain(typeof value);
      }
      expect(emitted.has(`urgency.label.${q.label}`)).toBe(true);
    }
  });

  it('the first reasons say what matters: VAT for the zero-rated question, what it waits on for a blocked one', async () => {
    const scores = byId(scoreQuestions(await books(), DEFAULT_PRIORITY_RULES));
    expect(scores.D0168.reasons.map((r) => r.key)).toContain('urgency.reason.vatReturn');
    const money = scores.D0168.reasons.find((r) => r.key === 'urgency.reason.moneyAtRisk')!;
    expect(money.params).toEqual({ amount: '15515.52', currency: 'EUR' });
    expect(scores.D0123.reasons[0]).toEqual({ key: 'urgency.reason.waitingOn', params: { ids: 'D0166' } });
    expect(scores.D0166.reasons.map((r) => r.key)).toEqual(['urgency.reason.vatCountry', 'urgency.reason.moneyAtRisk']);
    // when unblocking others weighs more, it shows
    const rules = rulesWith((r) => {
      r.urgency.unblocksFullAt = 1;
      r.urgency.maxPoints = { consequence: 10, moneyAtRisk: 10, unblocks: 70, quick: 10 };
      r.urgency.consequence = { generic: 10, missingCountry: 10 };
    });
    const unblocks = byId(scoreQuestions(await books(), rules)).D0166.reasons.find((r) => r.key === 'urgency.reason.unblocks');
    expect(unblocks?.params).toEqual({ count: 2 });
  });

  it('a profile can swap the effort estimates', async () => {
    const rules = rulesWith((r) => {
      r.urgency.effortMinutes.missing_country = 1;
    });
    expect(byId(scoreQuestions(await books(), rules)).D0166.factors.quick).toBeCloseTo(12, 9);
  });

  it('the urgency rules are plain data', () => {
    expect(JSON.parse(JSON.stringify(DEFAULT_PRIORITY_RULES.urgency))).toEqual(DEFAULT_PRIORITY_RULES.urgency);
    const { maxPoints } = DEFAULT_PRIORITY_RULES.urgency;
    expect(maxPoints.consequence + maxPoints.moneyAtRisk + maxPoints.unblocks + maxPoints.quick).toBe(100);
  });
});

describe('groups carry the scores', () => {
  it('each group has its questions by score, its top score and the label of its most urgent question', async () => {
    const b = await books();
    const groups = groupDecisions(b, DEFAULT_PRIORITY_RULES);
    const scores = byId(scoreQuestions(b, DEFAULT_PRIORITY_RULES));
    for (const g of groups) {
      expect(g.questions.map((q) => q.decisionId).sort()).toEqual([...g.decisionIds].sort());
      expect(g.topScore).toBe(Math.max(...g.questions.map((q) => q.score)));
      expect(g.label).toBe(g.questions[0].label);
      expect(g.questions[0].score).toBe(g.topScore);
      for (const q of g.questions) expect(q).toEqual(scores[q.decisionId]);
      const sorted = g.questions.map((q) => q.score);
      expect(sorted).toEqual([...sorted].sort((a, b2) => b2 - a));
    }
  });

  it('within a tier, groups come by top score, unless a group holds a blocker', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const blockers = new Set(groups.filter((g) => g.questions.some((q) => q.blocks.length > 0)).map((g) => g.id));
    for (const tier of new Set(groups.map((g) => g.tier))) {
      const scores = groups.filter((g) => g.tier === tier && !blockers.has(g.id)).map((g) => g.topScore);
      expect(scores, tier).toEqual([...scores].sort((a, b) => b - a));
    }
  });

  it('the first group is a tax group; payments come before bookings; the default tier order says so', async () => {
    expect(DEFAULT_PRIORITY_RULES.tiers).toEqual(['tax', 'payments', 'bookings', 'other', 'housekeeping', 'safe']);
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    expect(groups[0].tier).toBe('tax');
    expect(groups[0].decisionIds).toEqual(['D0166']);
    const firstOf = (tier: string) => groups.findIndex((g) => g.tier === tier);
    const lastOf = (tier: string) => groups.map((g) => g.tier).lastIndexOf(tier);
    expect(lastOf('payments')).toBeLessThan(firstOf('bookings'));
  });

  it('groups of questions answered once for all carry the quick flag on every question', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    for (const g of groups) expect(g.questions.every((q) => q.quick === (g.canApplyToAll && g.count > 1))).toBe(true);
  });
});
