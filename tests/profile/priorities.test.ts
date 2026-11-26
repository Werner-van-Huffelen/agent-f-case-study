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

  it("Nordlicht's first group is still the zero-rated VAT-id group", async () => {
    const groups = groupDecisions(await books(), resolvePriorityRules(loadProfile('nordlicht')));
    expect(groups[0].tier).toBe('tax');
    expect(groups[0].taxRisk).toBe('zeroRatedNoVatId');
    expect(groups[0].decisionType).toBe('malformed_vat_id');
  });

  it('a second profile changes the order: payments before bookings', async () => {
    const real = await books();
    const nordlicht = groupDecisions(real, resolvePriorityRules(loadProfile('nordlicht')));
    const saas = groupDecisions(real, resolvePriorityRules(loadProfile('example-saas')));
    expect(order(saas)).not.toEqual(order(nordlicht));
    const tiers = (groups: { tier: string }[]) => [...new Set(groups.map((g) => g.tier))];
    expect(tiers(nordlicht).indexOf('bookings')).toBeLessThan(tiers(nordlicht).indexOf('payments'));
    expect(tiers(saas).indexOf('payments')).toBeLessThan(tiers(saas).indexOf('bookings'));
    // Same groups either way: only the order differs.
    expect([...order(saas)].sort()).toEqual([...order(nordlicht)].sort());
  });
});
