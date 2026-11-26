// Priority rules: how the engine's questions become ordered groups. The order is data, not code:
// `groupDecisions(books, rules)` takes these rules as a parameter, and a customer profile can pass its
// own object of the same shape (`PriorityRules`). The rules are plain JSON: no functions, no classes.
//
// How the rules are applied, in order:
// 1. Each decision goes to a tier and a group according to `decisionTypes[type]`. A type the rules
//    don't list goes to `unknownTypeTier`, one generic group per type. The string keys of a group are
//    built from its kind, never from its tier (`group.<kind>.title`), so moving a type to another
//    tier needs no new copy.
// 2. Groups are ordered by the position of their tier in `tiers`. A tier missing from `tiers` sorts
//    after all listed tiers.
// 3. Within a tier, groups are ordered by the sort keys in `sortWithinTier[tier]`, or `defaultSort`
//    when the tier has none. Keys are applied in turn; the group id breaks any tie that remains, so
//    the order is always the same for the same data.
//
// Sort keys:
// - `taxRisk`: by the group's kind of tax risk (which types have one: `taxRiskBasis`), in the order of
//   `taxRiskOrder`. Groups without a tax risk, or with a kind the list doesn't name, come after.
// - `moneyAtStake`: largest money at stake first (in the base currency; amounts in other currencies
//   don't count towards it). Groups with no money at stake come last.
// - `count`: most decisions first.
//
// Never sort on the engine's `amount_affected`: it is null for the questions with the most risk.

/** A tier of consequence. The default rules use these; a profile may name its own. */
export type TierId = string;

/** How the decisions of one type are split into groups. */
export type GroupBy =
  /** one group per partner the decision is about */
  | 'partner'
  /** one group per description of the invoice the decision is about */
  | 'description'
  /** one group for every decision of the type */
  | 'type';

/**
 * How the money at stake of a decision is computed from its linked records (never from
 * `amount_affected`):
 * - `bookedNet`: the booked net amount of the referenced invoices (what a classification moves);
 * - `exportGrossDifference`: the difference between the gross in the export and the gross as booked;
 * - `transactionExcess`: what a referenced transaction paid beyond the gross of the invoices it matches;
 * - `transactionAmount`: the size of the referenced transactions;
 * - `partnerInvoiceVolume`: the booked gross of all invoices of the partner the decision is about;
 * - `linkedRecords`: the booked gross of referenced invoices plus the size of referenced transactions;
 * - `none`: the decision moves no money (master data); money at stake is null with a reason.
 */
export type MoneyAtStakeMeasure =
  | 'bookedNet'
  | 'exportGrossDifference'
  | 'transactionExcess'
  | 'transactionAmount'
  | 'partnerInvoiceVolume'
  | 'linkedRecords'
  | 'none';

/**
 * Kinds of tax risk, derived per group from the partner's data:
 * - `zeroRatedNoVatId`: a malformed VAT id on a partner that receives zero-rated supplies;
 * - `missingCountry`: a partner with no country;
 * - `malformedVatIdDomestic`: a malformed VAT id on a partner that is charged VAT;
 * - `malformedVatIdOther`: a malformed VAT id on a partner with no invoices to tell which.
 */
export type TaxRiskKind = 'zeroRatedNoVatId' | 'missingCountry' | 'malformedVatIdDomestic' | 'malformedVatIdOther';

export type SortKey = 'taxRisk' | 'moneyAtStake' | 'count';

/**
 * How a decision type counts as a tax risk (see `PriorityRules.taxRiskBasis`):
 * - `missingCountry`: the partner has no country; the kind is always `missingCountry`;
 * - `malformedVatId`: the partner's VAT id is malformed; the kind comes from the partner's invoices
 *   (`zeroRatedNoVatId`, `malformedVatIdDomestic` or `malformedVatIdOther`).
 */
export type TaxRiskBasis = 'missingCountry' | 'malformedVatId';

export interface DecisionTypeRule {
  tier: TierId;
  groupBy: GroupBy;
  moneyAtStake: MoneyAtStakeMeasure;
  /** Whether one answer may be applied to all decisions of a group of this type (batch). */
  batchable: boolean;
}

export interface PriorityRules {
  /** Tiers in order of consequence, most consequential first. */
  tiers: TierId[];
  /** Per decision type (the engine's `type`): its tier, how it groups, how its money is measured. */
  decisionTypes: Record<string, DecisionTypeRule>;
  /** Where decision types the rules don't list go, one generic group per type. */
  unknownTypeTier: TierId;
  /** Kinds of tax risk, most serious first. */
  taxRiskOrder: TaxRiskKind[];
  /**
   * Which decision types are tax risks, and on what basis. A type not listed has no tax risk. When a
   * group holds decisions with different kinds, it takes the most serious one by `taxRiskOrder`.
   */
  taxRiskBasis?: Record<string, TaxRiskBasis>;
  /** Sort keys per tier. Tiers not listed use `defaultSort`. */
  sortWithinTier: Record<TierId, SortKey[]>;
  defaultSort: SortKey[];
}

/** Werner's rules (brief A3, 26 Nov 2026). */
export const DEFAULT_PRIORITY_RULES: PriorityRules = {
  tiers: ['tax', 'bookings', 'payments', 'other', 'housekeeping', 'safe'],
  decisionTypes: {
    malformed_vat_id: { tier: 'tax', groupBy: 'partner', moneyAtStake: 'partnerInvoiceVolume', batchable: false },
    missing_country: { tier: 'tax', groupBy: 'partner', moneyAtStake: 'partnerInvoiceVolume', batchable: false },
    uncertain_classification: { tier: 'bookings', groupBy: 'description', moneyAtStake: 'bookedNet', batchable: true },
    overpayment: { tier: 'payments', groupBy: 'type', moneyAtStake: 'transactionExcess', batchable: true },
    unmatched_receipt: { tier: 'payments', groupBy: 'type', moneyAtStake: 'transactionAmount', batchable: false },
    unexplained_refund: { tier: 'payments', groupBy: 'type', moneyAtStake: 'transactionAmount', batchable: false },
    possible_duplicate_partner: { tier: 'housekeeping', groupBy: 'type', moneyAtStake: 'none', batchable: false },
    rounding_difference: { tier: 'safe', groupBy: 'type', moneyAtStake: 'exportGrossDifference', batchable: true },
  },
  unknownTypeTier: 'other',
  taxRiskOrder: ['zeroRatedNoVatId', 'missingCountry', 'malformedVatIdDomestic', 'malformedVatIdOther'],
  taxRiskBasis: { missing_country: 'missingCountry', malformed_vat_id: 'malformedVatId' },
  sortWithinTier: {
    tax: ['taxRisk', 'moneyAtStake'],
  },
  defaultSort: ['moneyAtStake'],
};
