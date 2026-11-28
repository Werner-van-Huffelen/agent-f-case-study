import { describe, expect, it } from 'vitest';
import { fromCents } from '../../src/data/money';
import { groupDecisions } from '../../src/domain/grouping';
import { DEFAULT_PRIORITY_RULES, type PriorityRules } from '../../src/domain/priority';
import { addMissingCountry, books, booksWith, madeUpPartner, STRING_KEY, unknownDecision } from './fixtures';

const rulesWith = (change: (rules: PriorityRules) => void): PriorityRules => {
  const rules = structuredClone(DEFAULT_PRIORITY_RULES);
  change(rules);
  return rules;
};

describe('grouping: 168 questions become 11 groups', () => {
  it('makes exactly 11 groups that hold every decision once', async () => {
    const b = await books();
    const groups = groupDecisions(b, DEFAULT_PRIORITY_RULES);
    expect(groups.length).toBe(11);
    const ids = groups.flatMap((g) => g.decisionIds);
    expect(ids.length).toBe(168);
    expect(new Set(ids).size).toBe(168);
    expect(groups.every((g) => g.count === g.decisionIds.length)).toBe(true);
  });

  it('has the counts per decision type from the rules table', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const byType = (type: string) => groups.filter((g) => g.decisionType === type);
    expect(byType('malformed_vat_id').map((g) => g.count)).toEqual([1, 1]);
    expect(byType('missing_country').map((g) => g.count)).toEqual([1]);
    expect(byType('uncertain_classification').length).toBe(3);
    expect(byType('uncertain_classification').reduce((n, g) => n + g.count, 0)).toBe(89);
    expect(byType('overpayment').map((g) => g.count)).toEqual([18]);
    expect(byType('unmatched_receipt').map((g) => g.count)).toEqual([25]);
    expect(byType('unexplained_refund').map((g) => g.count)).toEqual([8]);
    expect(byType('possible_duplicate_partner').map((g) => g.count)).toEqual([1]);
    expect(byType('rounding_difference').map((g) => g.count)).toEqual([24]);
  });

  it('one malformed-VAT-id group per partner', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES).filter(
      (g) => g.decisionType === 'malformed_vat_id',
    );
    expect(groups.map((g) => g.params.partnerId).sort()).toEqual(['K00043', 'K00059']);
  });

  it('one missing-country group per partner, each naming its partner', async () => {
    const b = await booksWith((data) => {
      addMissingCountry(data, 'KX001', 'DX001');
      addMissingCountry(data, 'KX002', 'DX002');
    });
    const groups = groupDecisions(b, DEFAULT_PRIORITY_RULES).filter((g) => g.decisionType === 'missing_country');
    expect(groups.map((g) => g.params.partnerId).sort()).toEqual(['K00018', 'KX001', 'KX002']);
    expect(groups.every((g) => g.count === 1 && g.taxRisk === 'missingCountry')).toBe(true);
    expect(groupDecisions(b, DEFAULT_PRIORITY_RULES).length).toBe(13);
  });

  it('a group of all decisions of a type names no partner, rather than only the first one', async () => {
    const b = await booksWith((data) => addMissingCountry(data, 'KX001', 'DX001'));
    const rules = rulesWith((r) => {
      r.decisionTypes.missing_country.groupBy = 'type';
    });
    const [group] = groupDecisions(b, rules).filter((g) => g.decisionType === 'missing_country');
    expect(group.count).toBe(2);
    expect(group.params.partnerId).toBeUndefined();
    expect(group.taxRisk).toBe('missingCountry');
  });

  it('one classification group per invoice description: 37, 27 and 25 questions', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES).filter(
      (g) => g.decisionType === 'uncertain_classification',
    );
    expect(groups.map((g) => g.count).sort((a, b) => b - a)).toEqual([37, 27, 25]);
    expect(new Set(groups.map((g) => g.params.description)).size).toBe(3);
  });
});

describe('order: by consequence, never by amount_affected', () => {
  it('labels run Do now, Next, Can wait; within a label the tiers keep their order; a blocker moves up (decision 222)', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    expect(groups.map((g) => g.label)).toEqual(['doNow', 'doNow', 'next', 'next', 'canWait', 'next', 'canWait', 'canWait', 'canWait', 'canWait', 'canWait']);
    // The possible-duplicate-partner question (housekeeping, Can wait) blocks an overpayment, so its group
    // moves up to just before the overpayments group: the dependency is a hard rule (urgency.ts).
    expect(groups.map((g) => g.tier)).toEqual([
      'tax', 'tax',
      'payments', 'payments',
      'housekeeping',
      'payments',
      'tax',
      'bookings', 'bookings', 'bookings',
      'safe',
    ]);
    const blockerGroup = groups.find((g) => g.decisionType === 'possible_duplicate_partner')!;
    const overpayments = groups.find((g) => g.decisionType === 'overpayment')!;
    expect(blockerGroup.rank).toBe(overpayments.rank - 1);
    const withoutBlockers = groups.filter((g) => g !== blockerGroup);
    expect(withoutBlockers.map((g) => g.label)).toEqual(['doNow', 'doNow', 'next', 'next', 'next', 'canWait', 'canWait', 'canWait', 'canWait', 'canWait']);
    expect(groups.map((g) => g.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('the first group is a tax group, and it has no amount_affected at all: ordering on it would put it last', async () => {
    const b = await books();
    const [first, second] = groupDecisions(b, DEFAULT_PRIORITY_RULES);
    expect(first.tier).toBe('tax');
    expect(first.decisionIds.every((id) => b.decisionById.get(id)?.amount_affected === null)).toBe(true);
    // The two questions with the most at stake are both Do now; missing country scores 67, zero-rated 65.
    expect([first.taxRisk, second.taxRisk]).toEqual(['missingCountry', 'zeroRatedNoVatId']);
    expect([first.topScore, second.topScore]).toEqual([67, 65]);
    expect(second.decisionIds).toEqual(['D0168']);
    expect(second.params.partnerId).toBe('K00059');
    expect(second.titleKey).toBe('group.zeroRatedNoVatId.title');
  });

  it('within Tax: by top score, so missing country, then zero-rated without VAT id, then malformed VAT id on a domestic partner', async () => {
    const tax = groupDecisions(await books(), DEFAULT_PRIORITY_RULES).filter((g) => g.tier === 'tax');
    expect(tax.map((g) => g.taxRisk)).toEqual(['missingCountry', 'zeroRatedNoVatId', 'malformedVatIdDomestic']);
    expect(tax.map((g) => g.decisionIds)).toEqual([['D0166'], ['D0168'], ['D0167']]);
  });

  it('within Bookings and Payments: highest score first, then largest money at stake, computed from the linked records', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const bookings = groups.filter((g) => g.tier === 'bookings');
    // highest score first; on a tie, the money at stake decides
    for (let i = 1; i < bookings.length; i++) {
      const [prev, cur] = [bookings[i - 1], bookings[i]];
      expect(prev.topScore >= cur.topScore).toBe(true);
      if (prev.topScore === cur.topScore) expect((prev.moneyAtStake.cents ?? 0) >= (cur.moneyAtStake.cents ?? 0)).toBe(true);
    }
    expect(bookings).toHaveLength(3);
    const payments = groups.filter((g) => g.tier === 'payments');
    expect(payments.map((g) => g.decisionType)).toEqual(['unexplained_refund', 'unmatched_receipt', 'overpayment']);
    expect(payments.map((g) => g.topScore)).toEqual([53, 52, 49]);
    expect(payments.map((g) => g.moneyAtStake.cents)).toEqual([238517, 1445720, 16000]);
  });
});

describe('the order is data: the rules are a parameter', () => {
  it('moving a tier changes the order within its label; the questions it waits on still come first', async () => {
    const rules = rulesWith((r) => {
      r.tiers = ['safe', ...r.tiers.filter((t) => t !== 'safe')];
    });
    const groups = groupDecisions(await books(), rules);
    const index = (pick: (g: (typeof groups)[number]) => boolean) => groups.findIndex(pick);
    const rounding = index((g) => g.decisionType === 'rounding_difference');
    // Within Can wait, safe now comes before tax and bookings; Do now and Next still come first (decision 222).
    expect(rounding).toBeLessThan(index((g) => g.tier === 'tax' && g.label === 'canWait'));
    expect(rounding).toBeLessThan(index((g) => g.tier === 'bookings'));
    expect(groups.slice(0, rounding).filter((g) => g.label === 'canWait').map((g) => g.decisionType)).toEqual(['possible_duplicate_partner']);
    // The rounding questions on two partners wait for the partners' master-data questions.
    expect(index((g) => g.decisionType === 'missing_country')).toBeLessThan(rounding);
  });

  // With every weight at zero all scores tie, so the sort keys of the rules decide the order.
  const tied = (r: PriorityRules) => {
    r.urgency.maxPoints = { consequence: 0, moneyAtRisk: 0, unblocks: 0, quick: 0 };
  };

  it('on equal scores, reversing the tax risk order changes the order within Tax', async () => {
    const rules = rulesWith((r) => {
      tied(r);
      r.taxRiskOrder = [...r.taxRiskOrder].reverse();
    });
    const tax = groupDecisions(await books(), rules).filter((g) => g.tier === 'tax');
    expect(tax.map((g) => g.decisionIds[0])).toEqual(['D0167', 'D0166', 'D0168']);
  });

  it('on equal scores, sorting Payments by count instead of money changes the order within Payments', async () => {
    const rules = rulesWith((r) => {
      tied(r);
      r.sortWithinTier.payments = ['count'];
    });
    const payments = groupDecisions(await books(), rules).filter((g) => g.tier === 'payments');
    expect(payments.map((g) => g.count)).toEqual([25, 18, 8]);
  });

  it('moving a decision type to another tier moves its group but not its string keys', async () => {
    const rules = rulesWith((r) => {
      r.decisionTypes.overpayment.tier = 'housekeeping';
      r.decisionTypes.malformed_vat_id.tier = 'safe';
    });
    const groups = groupDecisions(await books(), rules);
    const group = groups.find((g) => g.decisionType === 'overpayment');
    expect(group?.tier).toBe('housekeeping');
    expect(group?.titleKey).toBe('group.overpayment.title');
    expect(group?.whyKey).toBe('group.overpayment.why');
    expect(groups.find((g) => g.decisionIds[0] === 'D0168')?.titleKey).toBe('group.zeroRatedNoVatId.title');
  });

  it('which types are tax risks comes from the rules, not from the type names', async () => {
    const noBasis = rulesWith((r) => {
      delete r.taxRiskBasis!.malformed_vat_id;
    });
    const groups = groupDecisions(await books(), noBasis).filter((g) => g.decisionType === 'malformed_vat_id');
    expect(groups.every((g) => g.taxRisk === null && g.titleKey === 'group.malformedVatId.title')).toBe(true);

    // a made-up type that is about a partner without a country counts as that tax risk
    const b = await booksWith((data) => {
      data.partners.push(madeUpPartner('KX001'));
      data.partners.push(madeUpPartner('KX002'));
      for (const [id, partner] of [['DX001', 'KX001'], ['DX002', 'KX002']]) {
        data.decisions.push({ ...unknownDecision(id, 'partner_without_country'), references: [{ partner }] });
      }
    });
    const rules = rulesWith((r) => {
      r.decisionTypes.partner_without_country = { tier: 'tax', groupBy: 'partner', moneyAtStake: 'none', batchable: false };
      r.taxRiskBasis!.partner_without_country = 'missingCountry';
    });
    const made = groupDecisions(b, rules).filter((g) => g.decisionType === 'partner_without_country');
    expect(made.map((g) => g.params.partnerId).sort()).toEqual(['KX001', 'KX002']);
    expect(made.every((g) => g.taxRisk === 'missingCountry' && g.tier === 'tax')).toBe(true);
    expect(groupDecisions(b, DEFAULT_PRIORITY_RULES).filter((g) => g.decisionType === 'partner_without_country')[0].taxRisk).toBeNull();
  });

  it('the default rules are plain data (survive a JSON round trip unchanged)', () => {
    expect(JSON.parse(JSON.stringify(DEFAULT_PRIORITY_RULES))).toEqual(DEFAULT_PRIORITY_RULES);
  });
});

describe('unknown decision types', () => {
  it('land in a generic group per type, after Bookings and before Housekeeping', async () => {
    const b = await booksWith((data) => {
      data.decisions.push(unknownDecision('DX001', 'future_question'));
      data.decisions.push(unknownDecision('DX002', 'future_question'));
      data.decisions.push(unknownDecision('DX003', 'other_future_question'));
    });
    const groups = groupDecisions(b, DEFAULT_PRIORITY_RULES);
    expect(groups.length).toBe(13);
    const unknown = groups.filter((g) => g.tier === 'other');
    expect(unknown.map((g) => [g.decisionType, g.count]).sort()).toEqual([
      ['future_question', 2],
      ['other_future_question', 1],
    ]);
    expect(unknown.every((g) => g.titleKey === 'group.generic.title')).toBe(true);
    expect(unknown.every((g) => g.params.decisionType === g.decisionType)).toBe(true);
    // the housekeeping group holds a blocker and moves up, so look at the order without it
    const tiers = groups.filter((g) => g.decisionType !== 'possible_duplicate_partner').map((g) => g.tier);
    expect(tiers.lastIndexOf('payments')).toBeLessThan(tiers.indexOf('bookings'));
    expect(tiers.lastIndexOf('bookings')).toBeLessThan(tiers.indexOf('other'));
    expect(tiers.lastIndexOf('other')).toBeLessThan(tiers.indexOf('safe'));
    expect(unknown.every((g) => g.moneyAtStake.cents === null && g.moneyAtStake.reason !== null)).toBe(true);
  });
});

describe('what each group carries', () => {
  it('string keys only, no text: title and why are keys, params are ids, numbers or data values', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    for (const g of groups) {
      expect(g.titleKey, g.id).toMatch(STRING_KEY);
      expect(g.whyKey, g.id).toMatch(STRING_KEY);
      expect(g.titleKey.endsWith('.title')).toBe(true);
      expect(g.whyKey.endsWith('.why')).toBe(true);
      if (g.moneyAtStake.reason !== null) expect(g.moneyAtStake.reason).toMatch(STRING_KEY);
      expect(Object.keys(g).sort()).not.toContain('title');
    }
  });

  it('ids are unique', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
  });

  it('money at stake: in cents and base currency, other currencies kept apart, null with a reason when there is none', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const overpayments = groups.find((g) => g.decisionType === 'overpayment')!;
    expect(overpayments.moneyAtStake.currency).toBe('EUR');
    expect(fromCents(overpayments.moneyAtStake.cents!)).toBe('160.00');
    expect(overpayments.moneyAtStake.otherCurrencies).toEqual([{ cents: 2001, currency: 'USD' }]);

    const rounding = groups.find((g) => g.decisionType === 'rounding_difference')!;
    expect(fromCents(rounding.moneyAtStake.cents!)).toBe('0.23');
    expect(rounding.moneyAtStake.otherCurrencies).toEqual([{ cents: 1, currency: 'USD' }]);

    const duplicate = groups.find((g) => g.decisionType === 'possible_duplicate_partner')!;
    expect(duplicate.moneyAtStake.cents).toBeNull();
    expect(duplicate.moneyAtStake.currency).toBeNull();
    expect(duplicate.moneyAtStake.reason).toBe('moneyAtStake.none.masterDataOnly');

    // what the group has at stake is still the partner's invoice volume; the question's money at risk is the VAT (urgency.ts)
    const zeroRated = groups.find((g) => g.taxRisk === 'zeroRatedNoVatId')!;
    expect(fromCents(zeroRated.moneyAtStake.cents!)).toBe('116086.71');
  });

  it('the suggested option when all decisions share one, otherwise null', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const by = (type: string) => groups.filter((g) => g.decisionType === type);
    expect(by('rounding_difference')[0].suggestedOption).toBe('use_net_plus_vat');
    expect(by('overpayment')[0].suggestedOption).toBe('keep_as_credit');
    expect(by('missing_country')[0].suggestedOption).toBeNull();
    // the engine suggests different accounts within each description
    expect(by('uncertain_classification').map((g) => g.suggestedOption)).toEqual([null, null, null]);
  });

  it('one answer can apply to all: rounding, overpayments and each description; not to per-record choices', async () => {
    const groups = groupDecisions(await books(), DEFAULT_PRIORITY_RULES);
    const batch = Object.fromEntries(groups.map((g) => [g.id, g.canApplyToAll]));
    const of = (type: string) => groups.filter((g) => g.decisionType === type).map((g) => batch[g.id]);
    expect(of('rounding_difference')).toEqual([true]);
    expect(of('overpayment')).toEqual([true]);
    expect(of('uncertain_classification')).toEqual([true, true, true]);
    expect(of('unmatched_receipt')).toEqual([false]);
    expect(of('unexplained_refund')).toEqual([false]);
    expect(of('malformed_vat_id')).toEqual([false, false]);
  });
});
