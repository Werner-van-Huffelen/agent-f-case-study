// F4 grouping and order: the engine's open questions become groups by root cause, ordered by
// consequence according to the priority rules (see priority.ts). No text here: every group carries
// string keys and params; the copy lives in the customer profile.
import { sumCents } from '../data/money';
import type { Decision } from '../data/types';
import { isZeroRated, partnerOf, referencedInvoices, type Books, type CentsAmount } from './books';
import { measureDecision, type RecordAmounts } from './measure';
import type { DecisionTypeRule, MoneyAtStakeMeasure, PriorityRules, SortKey, TaxRiskKind, TierId } from './priority';
import { URGENCY_LABELS, raiseBlockers, scoreGroups, type QuestionUrgency, type UrgencyLabel } from './urgency';

/**
 * Money at stake for a group, computed from its linked records. `cents` is in the base currency;
 * amounts in other currencies are kept apart in `otherCurrencies` and don't count towards it.
 * When there is no base-currency amount, `cents` and `currency` are null and `reason` is a string key.
 */
export type MoneyAtStake =
  | { cents: number; currency: string; otherCurrencies: CentsAmount[]; reason: null }
  | { cents: null; currency: null; otherCurrencies: CentsAmount[]; reason: string };

export type GroupParams = Record<string, string | number>;

export interface DecisionGroup {
  /** Stable for the same data, e.g. `malformed_vat_id:partner:K00059`. */
  id: string;
  /** 1-based position in the ordered list. */
  rank: number;
  tier: TierId;
  /** The engine's decision type all decisions in the group share. */
  decisionType: string;
  /** The root cause, used in the string keys: a tax risk kind, the camel-cased type, or `generic`. */
  kind: string;
  /** Kind of tax risk, for tax questions; null otherwise. */
  taxRisk: TaxRiskKind | null;
  decisionIds: string[];
  count: number;
  moneyAtStake: MoneyAtStake;
  /** The engine's suggestion when every decision in the group has the same one; otherwise null. */
  suggestedOption: string | null;
  /** Whether one answer can be applied to all decisions of the group at once. */
  canApplyToAll: boolean;
  /** `group.<kind>.title`: built from the kind, not the tier, so a type can move tier without new copy. */
  titleKey: string;
  /** `group.<kind>.why`: why the group is where it is. */
  whyKey: string;
  /** Values for the copy: always `count` and `decisionType`; `partnerId`, `description` where they apply. */
  params: GroupParams;
  /** The label of the group's most urgent question. */
  label: UrgencyLabel;
  /** The highest score among the group's questions. */
  topScore: number;
  /** The group's questions with their scores, most urgent first. */
  questions: QuestionUrgency[];
}

/** A group before its questions are scored. */
type UnscoredGroup = Omit<DecisionGroup, 'label' | 'topScore' | 'questions'>;

interface Draft {
  id: string;
  tier: TierId;
  rule: DecisionTypeRule | undefined;
  decisionType: string;
  params: GroupParams;
  decisions: Decision[];
}

/**
 * Groups and orders the open decisions according to the rules: by tier, then by the highest urgency
 * score in the group. A group that holds a question others wait for moves up to just before the first
 * group with a question waiting for it, so the order never puts a question above what it waits for.
 */
export function groupDecisions(books: Books, rules: PriorityRules): DecisionGroup[] {
  return arrange(books, rules).groups;
}

/**
 * Every open question with its urgency score, label, factors and reasons, in the order the screen
 * shows them: group by group, most urgent question first in each group. One entry per decision.
 */
export function scoreQuestions(books: Books, rules: PriorityRules): QuestionUrgency[] {
  return arrange(books, rules).groups.flatMap((group) => group.questions);
}

function arrange(books: Books, rules: PriorityRules): { groups: DecisionGroup[] } {
  const unscored = buildGroups(books, rules);
  const scores = scoreGroups(books, rules, unscored);
  const scored: DecisionGroup[] = unscored.map((group) => {
    const questions = group.decisionIds.map((id) => scores.get(id)!).sort((a, b) => b.score - a.score || compareIds(a.decisionId, b.decisionId));
    const within = questions.flatMap((q) => q.blockedBy.map((blocker): [string, string] => [blocker, q.decisionId]));
    const ordered = raiseBlockers(questions, (q) => q.decisionId, within);
    const top = questions[0];
    return { ...group, label: top.label, topScore: top.score, questions: ordered };
  });

  const groupOf = new Map(scored.flatMap((g) => g.decisionIds.map((id) => [id, g.id] as const)));
  const across = scored.flatMap((g) =>
    g.questions.flatMap((q) =>
      q.blockedBy.flatMap((blocker): [string, string][] => {
        const first = groupOf.get(blocker);
        return first === undefined || first === g.id ? [] : [[first, g.id]];
      }),
    ),
  );
  const ordered = raiseBlockers(sortGroups(scored, rules), (g) => g.id, across);
  return { groups: ordered.map((group, index) => ({ ...group, rank: index + 1 })) };
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function buildGroups(books: Books, rules: PriorityRules): UnscoredGroup[] {
  const drafts = new Map<string, Draft>();
  for (const decision of books.decisions) {
    const rule = rules.decisionTypes[decision.type];
    const { key, params } = groupKey(books, decision, rule);
    const id = key === null ? decision.type : `${decision.type}:${key}`;
    const draft = drafts.get(id) ?? {
      id,
      tier: rule?.tier ?? rules.unknownTypeTier,
      rule,
      decisionType: decision.type,
      params: { decisionType: decision.type, ...params },
      decisions: [],
    };
    draft.decisions.push(decision);
    drafts.set(id, draft);
  }

  return [...drafts.values()].map((draft) => toGroup(books, draft, rules));
}

// ---- grouping -----------------------------------------------------------------------------------

function groupKey(
  books: Books,
  decision: Decision,
  rule: DecisionTypeRule | undefined,
): { key: string | null; params: GroupParams } {
  switch (rule?.groupBy) {
    case 'partner': {
      const partnerId = partnerOf(books, decision);
      return partnerId === undefined
        ? { key: 'partner:none', params: {} }
        : { key: `partner:${partnerId}`, params: { partnerId } };
    }
    case 'description': {
      const description = referencedInvoices(books, decision)[0]?.description;
      return description === undefined
        ? { key: 'description:none', params: {} }
        : { key: `description:${description}`, params: { description } };
    }
    default:
      // One group for every decision of the type: it is about no single partner, so it names none.
      return { key: null, params: {} };
  }
}

function toGroup(books: Books, draft: Draft, rules: PriorityRules): UnscoredGroup {
  const { decisions, rule } = draft;
  const taxRisk = rule ? taxRiskOf(books, draft, rules) : null;
  const kind = rule === undefined ? 'generic' : (taxRisk ?? camel(draft.decisionType));
  const suggestions = new Set(decisions.map((d) => d.suggested_option));
  const [onlySuggestion] = suggestions;
  const optionSets = new Set(decisions.map((d) => d.options.map((o) => o.id).join('\u0000')));
  // Groups are keyed by description, which may hold any text; the id uses the first decision instead.
  const id = rule?.groupBy === 'description' ? `${draft.decisionType}:description:${decisions[0].id}` : draft.id;

  return {
    id,
    rank: 0,
    tier: draft.tier,
    decisionType: draft.decisionType,
    kind,
    taxRisk,
    decisionIds: decisions.map((d) => d.id),
    count: decisions.length,
    moneyAtStake: moneyAtStake(books, decisions, rule?.moneyAtStake ?? 'linkedRecords'),
    suggestedOption: suggestions.size === 1 && onlySuggestion !== undefined ? onlySuggestion : null,
    canApplyToAll: rule?.batchable === true && decisions.length > 1 && optionSets.size === 1,
    titleKey: `group.${kind}.title`,
    whyKey: `group.${kind}.why`,
    params: { ...draft.params, count: decisions.length },
  };
}

/**
 * The kind of tax risk of a group: which types have one comes from the rules (`taxRiskBasis`), the
 * kind from the data of the partners the group is about. A group of several partners takes the most
 * serious kind by `taxRiskOrder`.
 */
function taxRiskOf(books: Books, draft: Draft, rules: PriorityRules): TaxRiskKind | null {
  const basis = rules.taxRiskBasis?.[draft.decisionType];
  if (basis === undefined) return null;
  if (basis === 'missingCountry') return 'missingCountry';
  const kinds = draft.decisions.map((decision) => vatIdRiskOf(books, partnerOf(books, decision)));
  const seriousness = (kind: TaxRiskKind) => {
    const index = rules.taxRiskOrder.indexOf(kind);
    return index === -1 ? rules.taxRiskOrder.length : index;
  };
  return kinds.reduce((worst, kind) => (seriousness(kind) < seriousness(worst) ? kind : worst));
}

/** A malformed VAT id: how serious it is depends on what was invoiced to the partner. */
function vatIdRiskOf(books: Books, partnerId: string | undefined): TaxRiskKind {
  const invoices = partnerId === undefined ? [] : (books.invoicesByPartner.get(partnerId) ?? []);
  const receivables = invoices.filter((i) => i.direction === 'receivable');
  if (receivables.some(isZeroRated)) return 'zeroRatedNoVatId';
  if (invoices.some((i) => !isZeroRated(i))) return 'malformedVatIdDomestic';
  return 'malformedVatIdOther';
}

function camel(type: string): string {
  return type.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

// ---- string keys --------------------------------------------------------------------------------

/** Every reason a group can have for having no money at stake. */
export const MONEY_REASON_KEYS = [
  'moneyAtStake.none.masterDataOnly',
  'moneyAtStake.none.onlyOtherCurrencies',
  'moneyAtStake.none.noLinkedRecords',
] as const;
type MoneyReasonKey = (typeof MONEY_REASON_KEYS)[number];

const TAX_RISK_KINDS: readonly TaxRiskKind[] = [
  'zeroRatedNoVatId',
  'missingCountry',
  'malformedVatIdDomestic',
  'malformedVatIdOther',
];

/**
 * Every title and why key `groupDecisions` can emit for these rules: one pair per kind. The kinds are
 * the tax risks, the camel-cased types without a tax risk, and `generic` for types the rules don't list.
 */
export function groupStringKeys(rules: PriorityRules): string[] {
  const kinds = new Set<string>(['generic', ...TAX_RISK_KINDS]);
  for (const type of Object.keys(rules.decisionTypes)) {
    if (rules.taxRiskBasis?.[type] === undefined) kinds.add(camel(type));
  }
  return [...kinds].flatMap((kind) => [`group.${kind}.title`, `group.${kind}.why`]);
}

// ---- money at stake -----------------------------------------------------------------------------

function moneyAtStake(books: Books, decisions: Decision[], measure: MoneyAtStakeMeasure): MoneyAtStake {
  if (measure === 'none') {
    return { cents: null, currency: null, otherCurrencies: [], reason: 'moneyAtStake.none.masterDataOnly' satisfies MoneyReasonKey };
  }
  const records: RecordAmounts = new Map();
  for (const decision of decisions) {
    for (const [key, amount] of measureDecision(books, decision, measure)) records.set(key, amount);
  }

  const byCurrency = new Map<string, number[]>();
  for (const { cents, currency } of records.values()) {
    byCurrency.set(currency, [...(byCurrency.get(currency) ?? []), cents]);
  }
  const otherCurrencies = [...byCurrency.entries()]
    .filter(([currency]) => currency !== books.baseCurrency)
    .map(([currency, values]) => ({ cents: sumCents(values), currency }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
  const base = byCurrency.get(books.baseCurrency);

  if (base === undefined) {
    const reason: MoneyReasonKey = otherCurrencies.length
      ? 'moneyAtStake.none.onlyOtherCurrencies'
      : 'moneyAtStake.none.noLinkedRecords';
    return { cents: null, currency: null, otherCurrencies, reason };
  }
  return { cents: sumCents(base), currency: books.baseCurrency, otherCurrencies, reason: null };
}

// ---- order --------------------------------------------------------------------------------------

function sortGroups(groups: DecisionGroup[], rules: PriorityRules): DecisionGroup[] {
  const tierIndex = (tier: TierId) => {
    const index = rules.tiers.indexOf(tier);
    return index === -1 ? rules.tiers.length : index;
  };
  const riskIndex = (risk: TaxRiskKind | null) => {
    const index = risk === null ? -1 : rules.taxRiskOrder.indexOf(risk);
    return index === -1 ? rules.taxRiskOrder.length : index;
  };
  const compareBy = (key: SortKey, a: DecisionGroup, b: DecisionGroup): number => {
    switch (key) {
      case 'taxRisk':
        return riskIndex(a.taxRisk) - riskIndex(b.taxRisk);
      case 'count':
        return b.count - a.count;
      case 'moneyAtStake': {
        const x = a.moneyAtStake.cents;
        const y = b.moneyAtStake.cents;
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
        return y - x;
      }
    }
  };

  // The label comes first (decision 222): Do now, then Next, then Can wait, so the review never shows a Can wait
  // card before a Next one. Within a label the tiers keep their order (tax first), then the score.
  const labelIndex = (label: UrgencyLabel) => URGENCY_LABELS.indexOf(label);
  return [...groups].sort((a, b) => {
    const byLabel = labelIndex(a.label) - labelIndex(b.label);
    if (byLabel !== 0) return byLabel;
    const byTier = tierIndex(a.tier) - tierIndex(b.tier);
    if (byTier !== 0) return byTier;
    if (a.topScore !== b.topScore) return b.topScore - a.topScore;
    for (const key of rules.sortWithinTier[a.tier] ?? rules.defaultSort) {
      const result = compareBy(key, a, b);
      if (result !== 0) return result;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
