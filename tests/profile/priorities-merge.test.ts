import { describe, expect, it } from 'vitest';
import { DEFAULT_PRIORITY_RULES } from '../../src/domain/priority';
import { resolvePriorityRules } from '../../src/profile/priorities';
import { validateProfile } from '../../src/profile';

describe('priority rules merge per key', () => {
  it('a profile that adjusts one decision type keeps the defaults for the others', () => {
    const one = Object.keys(DEFAULT_PRIORITY_RULES.decisionTypes)[0];
    const rules = resolvePriorityRules({
      priorities: { decisionTypes: { [one]: { ...DEFAULT_PRIORITY_RULES.decisionTypes[one], batchable: false } } },
    });
    expect(Object.keys(rules.decisionTypes).sort()).toEqual(Object.keys(DEFAULT_PRIORITY_RULES.decisionTypes).sort());
    expect(rules.decisionTypes[one].batchable).toBe(false);
  });

  it('a profile that adds a tax-risk type keeps the default tax risks', () => {
    const rules = resolvePriorityRules({ priorities: { taxRiskBasis: { some_new_type: 'malformedVatId' } } });
    expect(rules.taxRiskBasis).toMatchObject({ ...DEFAULT_PRIORITY_RULES.taxRiskBasis, some_new_type: 'malformedVatId' });
  });

  it('the defaults are never changed by a profile', () => {
    const before = JSON.stringify(DEFAULT_PRIORITY_RULES);
    resolvePriorityRules({ priorities: { taxRiskBasis: { x: 'missingCountry' } } });
    expect(JSON.stringify(DEFAULT_PRIORITY_RULES)).toBe(before);
  });

  it('an unknown tax-risk basis is rejected by validation', () => {
    const result = validateProfile({ priorities: { taxRiskBasis: { missing_country: 'nonsense' } } } as unknown);
    const message = JSON.stringify(result);
    expect(message).toContain('taxRiskBasis.missing_country');
  });
});
