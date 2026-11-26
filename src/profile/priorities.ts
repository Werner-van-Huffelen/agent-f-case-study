import { DEFAULT_PRIORITY_RULES } from '../domain/priority';
import type { GroupBy, MoneyAtStakeMeasure, PriorityRules, SortKey, TaxRiskBasis, TaxRiskKind } from '../domain/priority';
import type { Profile } from './types';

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

/**
 * The rules the domain groups by: the profile's `priorities` laid over the defaults. Returns a copy.
 * Lists (tiers, taxRiskOrder, defaultSort) replace the default. Settings keyed by decision type or tier
 * (decisionTypes, sortWithinTier, taxRiskBasis) are merged per key, so a profile that adjusts one
 * decision type keeps the defaults for all the others.
 */
export function resolvePriorityRules(profile: Pick<Profile, 'priorities'>): PriorityRules {
  const p = (profile.priorities ?? {}) as Partial<PriorityRules>;
  const d = DEFAULT_PRIORITY_RULES;
  const merged: PriorityRules = {
    ...d,
    ...p,
    decisionTypes: { ...d.decisionTypes, ...(p.decisionTypes ?? {}) },
    sortWithinTier: { ...d.sortWithinTier, ...(p.sortWithinTier ?? {}) } as PriorityRules['sortWithinTier'],
    taxRiskBasis: { ...(d.taxRiskBasis ?? {}), ...(p.taxRiskBasis ?? {}) },
  };
  return structuredClone(merged);
}
