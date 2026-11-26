import { describe, expect, it } from 'vitest';
import { DEFAULT_PRIORITY_RULES } from '../../src/domain/priority';
import { scoreQuestions } from '../../src/domain/grouping';
import { resolvePriorityRules } from '../../src/profile/priorities';
import { validateProfile } from '../../src/profile';
import { books } from '../domain/fixtures';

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

describe('the urgency settings of a profile', () => {
  const urgencyProblems = (urgency: unknown) =>
    validateProfile({ priorities: { urgency } } as unknown).filter((problem) => problem.includes('priorities.urgency'));

  it('a profile with no urgency section gets the defaults', () => {
    expect(resolvePriorityRules({ priorities: {} }).urgency).toEqual(DEFAULT_PRIORITY_RULES.urgency);
  });

  it('is merged per key: one consequence, one effort estimate, one weight, one threshold', () => {
    const { urgency } = resolvePriorityRules({
      priorities: {
        urgency: {
          consequence: { roundingDifference: 8 },
          effortMinutes: { missing_country: 10 },
          maxPoints: { moneyAtRisk: 20 },
          labels: { doNow: 70 },
        },
      },
    });
    const d = DEFAULT_PRIORITY_RULES.urgency;
    expect(urgency.consequence).toEqual({ ...d.consequence, roundingDifference: 8 });
    expect(urgency.effortMinutes).toEqual({ ...d.effortMinutes, missing_country: 10 });
    expect(urgency.maxPoints).toEqual({ ...d.maxPoints, moneyAtRisk: 20 });
    expect(urgency.labels).toEqual({ doNow: 70, next: 35 });
    expect(urgency.moneyFullAt).toBe(d.moneyFullAt);
    expect(urgency.masterDataTypes).toEqual(d.masterDataTypes);
  });

  it('a list replaces the default list, and single numbers replace the default number', () => {
    const { urgency } = resolvePriorityRules({ priorities: { urgency: { masterDataTypes: ['missing_country'], moneyFullAt: 50000 } } });
    expect(urgency.masterDataTypes).toEqual(['missing_country']);
    expect(urgency.moneyFullAt).toBe(50000);
  });

  it('never changes the defaults, and returns a copy', () => {
    const before = JSON.stringify(DEFAULT_PRIORITY_RULES);
    const { urgency } = resolvePriorityRules({ priorities: { urgency: { consequence: { x: 1 } } } });
    urgency.consequence.mutated = 1;
    urgency.masterDataTypes.push('mutated');
    expect(JSON.stringify(DEFAULT_PRIORITY_RULES)).toBe(before);
  });

  it('a profile weight changes the scores of the questions', async () => {
    const real = await books();
    const base = scoreQuestions(real, resolvePriorityRules({ priorities: {} }));
    const lower = scoreQuestions(real, resolvePriorityRules({ priorities: { urgency: { consequence: { roundingDifference: 0 } } } }));
    const rounding = base.find((q) => q.kind === 'roundingDifference')!.decisionId;
    expect(lower.find((q) => q.decisionId === rounding)!.score).toBeLessThan(base.find((q) => q.decisionId === rounding)!.score);
  });

  it('valid settings pass', () => {
    expect(urgencyProblems({})).toEqual([]);
    expect(urgencyProblems({ consequence: { overpayment: 30 }, maxPoints: { moneyAtRisk: 25 }, labels: { doNow: 55, next: 30 }, effortMinutes: { overpayment: 2 } })).toEqual([]);
    expect(urgencyProblems(undefined)).toEqual([]);
  });

  it('rejects what the domain cannot use, with the setting named', () => {
    expect(urgencyProblems('lots').join()).toContain('must be an object');
    expect(urgencyProblems({ colour: 1 }).join()).toContain('priorities.urgency.colour is not a known setting');
    expect(urgencyProblems({ consequence: { overpayment: -1 } }).join()).toContain('priorities.urgency.consequence.overpayment');
    expect(urgencyProblems({ consequence: { overpayment: 'high' } }).join()).toContain('priorities.urgency.consequence.overpayment');
    expect(urgencyProblems({ maxPoints: { speed: 5 } }).join()).toContain('priorities.urgency.maxPoints.speed');
    expect(urgencyProblems({ moneyFullAt: 0 }).join()).toContain('priorities.urgency.moneyFullAt');
    expect(urgencyProblems({ effortCapMinutes: 'five' }).join()).toContain('priorities.urgency.effortCapMinutes');
    expect(urgencyProblems({ effortMinutes: { missing_country: -3 } }).join()).toContain('priorities.urgency.effortMinutes.missing_country');
    expect(urgencyProblems({ masterDataTypes: [1] }).join()).toContain('priorities.urgency.masterDataTypes');
  });

  it('rejects rules that do not fit together once merged with the defaults', () => {
    expect(urgencyProblems({ labels: { doNow: 30 } }).join()).toContain('can\'t be above');
    expect(urgencyProblems({ maxPoints: { moneyAtRisk: 60 } }).join()).toContain('add up to 130');
    expect(urgencyProblems({ maxPoints: { consequence: 30 } }).join()).toContain('priorities.urgency.consequence.zeroRatedNoVatId');
  });
});
