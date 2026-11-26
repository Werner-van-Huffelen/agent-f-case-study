import { beforeAll, describe, expect, it } from 'vitest';
import { decisionEffect, groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import type { DecisionRecord } from '../../../src/app/state';
import { combineEffects, decidedClusters, nextOpenGroup, progressOf, sectionOf, suggestionSpread, titleParams, waitingOn } from '../../../src/screens/decisions/model';
import { loadBooksOnce } from '../../app/helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});

const answer = (ids: string[], option = 'x', by = 'finance_lead', at = '2026-11-26T10:00:00.000Z'): Record<string, DecisionRecord> =>
  Object.fromEntries(ids.map((id) => [id, { option, by, at }]));

describe('the groups the screen works from', () => {
  it('are the 11 groups of the 168 questions, VAT first', () => {
    expect(groups).toHaveLength(11);
    expect(groups.reduce((sum, g) => sum + g.count, 0)).toBe(168);
    expect(groups[0].tier).toBe('tax');
  });
});

describe('progressOf and sectionOf', () => {
  it('put a group with nothing answered under Up next or Coming up by its label, and an answered one under Done', () => {
    const doNow = groups.find((g) => g.label === 'doNow')!;
    const canWait = groups.find((g) => g.label === 'canWait')!;
    expect(sectionOf(doNow, {})).toBe('next');
    expect(sectionOf(canWait, {})).toBe('later');
    expect(sectionOf(doNow, answer(doNow.decisionIds))).toBe('done');
  });

  it('count a partly answered group as open', () => {
    const group = groups.find((g) => g.count > 1)!;
    const some = answer([group.decisionIds[0]]);
    expect(progressOf(group, some)).toEqual({ open: group.decisionIds.slice(1), decided: [group.decisionIds[0]] });
    expect(sectionOf(group, some)).not.toBe('done');
  });
});

describe('nextOpenGroup', () => {
  it('is the next group in the order that still has open questions, wrapping round, and nothing when all are answered', () => {
    expect(nextOpenGroup(groups, {}, groups[0].id)?.id).toBe(groups[1].id);
    expect(nextOpenGroup(groups, answer(groups[1].decisionIds), groups[0].id)?.id).toBe(groups[2].id);
    const allButFirst = answer(groups.slice(1).flatMap((g) => g.decisionIds));
    expect(nextOpenGroup(groups, allButFirst, groups[3].id)?.id).toBe(groups[0].id);
    expect(nextOpenGroup(groups, allButFirst, groups[0].id)).toBeUndefined();
    expect(nextOpenGroup(groups, answer(groups.flatMap((g) => g.decisionIds)))).toBeUndefined();
  });
});

describe('suggestionSpread', () => {
  it('counts how often each account was suggested across a classification group', () => {
    const group = groups.find((g) => g.kind === 'uncertainClassification')!;
    const spread = suggestionSpread(books, group.decisionIds);
    expect(spread.reduce((sum, s) => sum + s.count, 0)).toBe(group.count);
    expect(spread.length).toBeGreaterThan(1);
    for (const { option, count } of spread) {
      expect(group.decisionIds.filter((id) => books.decisionById.get(id)!.suggested_option === option)).toHaveLength(count);
    }
    expect(spread.map((s) => s.count)).toEqual([...spread.map((s) => s.count)].sort((a, b) => b - a));
  });
});

describe('combineEffects', () => {
  it('adds up what each question moves, per account, from the same starting balance', () => {
    const group = groups.find((g) => g.kind === 'uncertainClassification')!;
    const option = books.decisionById.get(group.decisionIds[0])!.options.find((o) => o.id !== books.invoiceById.get(books.decisionById.get(group.decisionIds[0])!.references[0].invoice!)!.classification.account)!.id;
    const effects = group.decisionIds.map((id) => decisionEffect(books, id, option));
    const combined = combineEffects(effects);
    const target = combined.totals.find((t) => t.account === option)!;
    const delta = effects.flatMap((e) => e.totals).filter((t) => t.account === option).reduce((sum, t) => sum + (t.after.cents - t.before.cents), 0);
    expect(target.before.cents).toBe(books.accountBalances.get(option));
    expect(target.after.cents - target.before.cents).toBe(delta);
    expect(combined.count).toBe(group.count);
  });

  it('is partial as soon as one question is, keeps every reason it cannot be derived once, and no change only when none changes', () => {
    const rounding = groups.find((g) => g.kind === 'roundingDifference')!;
    const combined = combineEffects(rounding.decisionIds.map((id) => decisionEffect(books, id, 'use_export_gross')));
    expect(combined.status).toBe('partial');
    expect(combined.unknownKeys).toContain('effect.unknown.roundingAccount');
    expect(new Set(combined.unknownKeys).size).toBe(combined.unknownKeys.length);
    expect(combineEffects(rounding.decisionIds.map((id) => decisionEffect(books, id, 'use_net_plus_vat')))).toMatchObject({ status: 'derived', noChange: true, totals: [] });
  });
});

describe('decidedClusters', () => {
  it('gather the answered questions of a group by option, role and time', () => {
    const group = groups.find((g) => g.count >= 4)!;
    const [a, b, c, d] = group.decisionIds;
    const decisions = { ...answer([a, b], 'one'), ...answer([c], 'two', 'finance_lead', '2026-11-26T11:00:00.000Z'), ...answer([d], 'one', 'tax_advisor') };
    const clusters = decidedClusters(group, decisions);
    expect(clusters.map((cl) => [cl.option, cl.ids.length])).toEqual([['one', 2], ['two', 1], ['one', 1]]);
    expect(clusters[0].by).toBe('finance_lead');
    expect(clusters[0].at).toBe('2026-11-26T10:00:00.000Z');
  });
});

describe('waitingOn', () => {
  it('names the groups whose open questions a group waits for, and stops once they are answered', () => {
    const waiting = groups.filter((g) => g.questions.some((q) => q.blockedBy.length > 0));
    expect(waiting.length).toBeGreaterThan(0);
    for (const group of waiting) {
      const blockers = waitingOn(groups, group, {});
      expect(blockers.length).toBeGreaterThan(0);
      expect(blockers.every((b) => b.id !== group.id && b.rank < group.rank)).toBe(true); // a question never sorts above what it waits for
      expect(waitingOn(groups, group, answer(blockers.flatMap((b) => b.decisionIds)))).toEqual([]);
    }
    expect(waitingOn(groups, groups[0], {})).toEqual([]);
  });
});

describe('titleParams', () => {
  it('adds the partner\'s name to the group\'s own params, and nothing for a group that is about no partner', () => {
    const group = groups.find((g) => g.params.partnerId !== undefined)!;
    expect(titleParams(books, group)).toMatchObject({ partner: books.partnerById.get(String(group.params.partnerId))!.name, count: group.count });
    const none = groups.find((g) => g.params.partnerId === undefined)!;
    expect(titleParams(books, none).partner).toBeUndefined();
  });
});
