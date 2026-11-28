import { describe, expect, it } from 'vitest';
import { groupDecisions } from '../../src/domain/grouping';
import { DEFAULT_PRIORITY_RULES } from '../../src/domain/priority';
import { listProfileIds, loadProfile, resolvePriorityRules } from '../../src/profile';
import template from '../../customers/_template/profile.json';
import { books } from '../domain/fixtures';

const order = (groups: { tier: string; kind: string; decisionType: string }[]) =>
  groups.map((g) => `${g.tier}/${g.decisionType}/${g.kind}`);

describe('priorities in profiles are the domain rules', () => {
  it('a profile with no priorities gets exactly the default rules', () => {
    expect(resolvePriorityRules({ priorities: {} })).toEqual(DEFAULT_PRIORITY_RULES);
    expect(resolvePriorityRules(template as never)).toEqual(DEFAULT_PRIORITY_RULES);
    expect(resolvePriorityRules(loadProfile('nordlicht'))).toEqual(DEFAULT_PRIORITY_RULES);
  });

  it('what a profile gives replaces the default of the same name, the rest stays', () => {
    const rules = resolvePriorityRules({ priorities: { defaultSort: ['count'] } });
    expect(rules.defaultSort).toEqual(['count']);
    expect(rules.tiers).toEqual(DEFAULT_PRIORITY_RULES.tiers);
    expect(rules.decisionTypes).toEqual(DEFAULT_PRIORITY_RULES.decisionTypes);
  });

  it('does not let a profile change the shared defaults', () => {
    const rules = resolvePriorityRules({ priorities: {} });
    rules.tiers.push('mutated');
    expect(DEFAULT_PRIORITY_RULES.tiers).not.toContain('mutated');
  });

  it('every real profile resolves to rules the domain can use', async () => {
    const real = await books();
    for (const id of listProfileIds()) {
      const groups = groupDecisions(real, resolvePriorityRules(loadProfile(id)));
      expect(groups.length, id).toBeGreaterThan(0);
    }
  });

  it("Nordlicht's first group is still a tax group, and both VAT questions with money at stake are Do now", async () => {
    const groups = groupDecisions(await books(), resolvePriorityRules(loadProfile('nordlicht')));
    expect(groups[0].tier).toBe('tax');
    expect(groups.slice(0, 2).map((g) => g.label)).toEqual(['doNow', 'doNow']);
    expect(groups.find((g) => g.taxRisk === 'zeroRatedNoVatId')?.rank).toBeLessThanOrEqual(2);
  });

  it('a profile changes the order: a tier order of its own, and weights that move a group', async () => {
    const real = await books();
    const defaults = groupDecisions(real, resolvePriorityRules({ priorities: {} }));
    const tiers = (groups: { tier: string }[]) => [...new Set(groups.map((g) => g.tier))];
    // payments now come before bookings by default (the customer document promises it) ...
    expect(tiers(defaults).indexOf('payments')).toBeLessThan(tiers(defaults).indexOf('bookings'));
    // ... and a profile can order the tiers its own way; within a label (decision 222), so safe-to-accept
    // questions move ahead of the other Can wait ones
    const safeFirst = resolvePriorityRules({ priorities: { tiers: ['safe', 'tax', 'payments', 'bookings', 'other', 'housekeeping'] } });
    const changed = groupDecisions(real, safeFirst);
    expect(order(changed)).not.toEqual(order(defaults));
    expect(changed.findIndex((g) => g.tier === 'safe')).toBeLessThan(changed.findIndex((g) => g.tier === 'bookings'));
    // Same groups either way: only the order differs.
    expect([...order(changed)].sort()).toEqual([...order(defaults)].sort());
    // a profile that weighs the VAT at stake more puts the zero-rated question first
    const vatFirst = groupDecisions(
      real,
      resolvePriorityRules({ priorities: { urgency: { consequence: { missingCountry: 10 } } } }),
    );
    expect(vatFirst[0].taxRisk).toBe('zeroRatedNoVatId');
  });
});
