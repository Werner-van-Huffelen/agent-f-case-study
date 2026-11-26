import { DEFAULT_PRIORITY_RULES } from '../domain/priority';
import type { GroupBy, MoneyAtStakeMeasure, PriorityRules, SortKey, TaxRiskBasis, TaxRiskKind, UrgencyRules } from '../domain/priority';

// The names the domain understands. Typed against the domain's unions, so a name added or removed
// there fails to compile here until this list follows.
const all = <T extends string>(names: Record<T, true>): readonly T[] => Object.keys(names) as T[];
export const SORT_KEYS = all<SortKey>({ taxRisk: true, moneyAtStake: true, count: true });
export const TAX_RISK_KINDS = all<TaxRiskKind>({
  zeroRatedNoVatId: true,
  missingCountry: true,
  malformedVatIdDomestic: true,
  malformedVatIdOther: true,
});
export const GROUP_BYS = all<GroupBy>({ partner: true, description: true, type: true });
export const MONEY_MEASURES = all<MoneyAtStakeMeasure>({
  bookedNet: true,
  exportGrossDifference: true,
  transactionExcess: true,
  transactionAmount: true,
  partnerInvoiceVolume: true,
  linkedRecords: true,
  none: true,
});

export const TAX_RISK_BASES = all<TaxRiskBasis>({ missingCountry: true, malformedVatId: true });

/** The settings of the urgency score a profile may give, and the points each factor has. */
export const URGENCY_SETTINGS = all<keyof UrgencyRules>({
  consequence: true,
  maxPoints: true,
  moneyFullAt: true,
  unblocksFullAt: true,
  effortMinutes: true,
  defaultEffortMinutes: true,
  effortCapMinutes: true,
  labels: true,
  masterDataTypes: true,
});
export const URGENCY_FACTORS = all<keyof UrgencyRules['maxPoints']>({ consequence: true, moneyAtRisk: true, unblocks: true, quick: true });
export const URGENCY_LABEL_SETTINGS = all<keyof UrgencyRules['labels']>({ doNow: true, next: true });

/** What a profile's `priorities` may hold: any part of the rules, and any part of the `urgency` section. */
export type PrioritiesInput = Omit<Partial<PriorityRules>, 'urgency'> & {
  urgency?: Partial<{ [K in keyof UrgencyRules]: UrgencyRules[K] extends unknown[] ? UrgencyRules[K] : Partial<UrgencyRules[K]> }>;
};

/**
 * The rules the domain groups by: the profile's `priorities` laid over the defaults. Returns a copy.
 * Lists (tiers, taxRiskOrder, defaultSort) replace the default. Settings keyed by decision type or tier
 * (decisionTypes, sortWithinTier, taxRiskBasis) are merged per key, so a profile that adjusts one
 * decision type keeps the defaults for all the others. The same goes inside `urgency`: a profile that
 * gives one effort estimate or one consequence keeps the other defaults; `masterDataTypes` is a list
 * and replaces the default.
 */
export function resolvePriorityRules(profile: { priorities: PrioritiesInput }): PriorityRules {
  const p = (profile.priorities ?? {}) as PrioritiesInput;
  const d = DEFAULT_PRIORITY_RULES;
  const u = (p.urgency ?? {}) as Partial<UrgencyRules>;
  const merged: PriorityRules = {
    ...d,
    ...p,
    urgency: {
      ...d.urgency,
      ...u,
      consequence: { ...d.urgency.consequence, ...(u.consequence ?? {}) },
      maxPoints: { ...d.urgency.maxPoints, ...(u.maxPoints ?? {}) },
      effortMinutes: { ...d.urgency.effortMinutes, ...(u.effortMinutes ?? {}) },
      labels: { ...d.urgency.labels, ...(u.labels ?? {}) },
    },
    decisionTypes: { ...d.decisionTypes, ...(p.decisionTypes ?? {}) },
    sortWithinTier: { ...d.sortWithinTier, ...(p.sortWithinTier ?? {}) } as PriorityRules['sortWithinTier'],
    taxRiskBasis: { ...(d.taxRiskBasis ?? {}), ...(p.taxRiskBasis ?? {}) },
  };
  return structuredClone(merged);
}
