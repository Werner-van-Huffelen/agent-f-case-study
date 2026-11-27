// F4 urgency: every open question gets a score from 0 to 100 and a label (Do now, Next, Can wait),
// and the reasons that matter most. The model is Werner's (decision log #65); every number in it is in
// `PriorityRules.urgency` (priority.ts), so a customer profile can change it.
//
//   score = consequence + money at risk + unblocks others + quick to check   (40 + 30 + 15 + 15)
//
// - consequence: points per kind of question (the kind of its group, see grouping.ts);
// - money at risk: in cents of the base currency, on a log scale; for a zero-rated sale without a
//   valid VAT id it is the VAT that would be due, not the size of the partner's business;
// - unblocks others: how many other open questions wait for this one;
// - quick to check: minutes of effort per question, shared out when the group is answered at once.
//
// Dependencies are a hard rule: a question about a partner's master data blocks every other open
// question that is about that partner or one of its invoices or transactions. Master-data questions
// never block each other. A blocked question never sorts above its blockers, whatever the scores
// (`raiseBlockers`): the blocker's place in the order moves up, its score does not change.
//
// No text here: reasons are string keys with params; the copy lives in the customer profile.
import { fromCents, sumCents, toCents } from '../data/money';
import type { Decision } from '../data/types';
import {
  isZeroRated,
  linkedInvoices,
  partnerOf,
  referencedPartners,
  unique,
  referencedInvoices,
  type Books,
  type CentsAmount,
} from './books';
import { measureDecision } from './measure';
import { sameVatTreatment } from './effect';
import type { PriorityRules, TierId } from './priority';

export type UrgencyLabel = 'doNow' | 'next' | 'canWait';
export const URGENCY_LABELS: readonly UrgencyLabel[] = ['doNow', 'next', 'canWait'];

export type UrgencyParams = Record<string, string | number>;

/** One reason, as a string key with the values for its copy. `amount` is a decimal string, never a float. */
export interface UrgencyReason {
  key: string;
  params: UrgencyParams;
}

/** Points per factor before rounding; fractions are fine here, the score is rounded once. */
export interface UrgencyFactors {
  consequence: number;
  moneyAtRisk: number;
  unblocks: number;
  quick: number;
}

export interface QuestionUrgency {
  decisionId: string;
  groupId: string;
  tier: TierId;
  /** The kind of the question's group (`zeroRatedNoVatId`, `overpayment`, ...). */
  kind: string;
  /** Whole points, 0 to 100 with the default weights. */
  score: number;
  label: UrgencyLabel;
  /** The group can be answered once for all and has more than one question. */
  quick: boolean;
  factors: UrgencyFactors;
  /** In base-currency cents; null when there is none, and then `moneyReasonKey` says why. */
  moneyAtRisk: CentsAmount | null;
  moneyReasonKey: string | null;
  /** Ids of the questions this one waits for. It never sorts above them. */
  blockedBy: string[];
  /** Ids of the other questions waiting for this one. */
  blocks: string[];
  /** At most two, most important first: what it waits on, then the biggest contributors to the score. */
  reasons: UrgencyReason[];
}

/** What scoring needs to know about a group. `DecisionGroup` has all of it. */
export interface ScorableGroup {
  id: string;
  tier: TierId;
  kind: string;
  decisionType: string;
  decisionIds: string[];
  count: number;
  canApplyToAll: boolean;
}

// ---- scoring ------------------------------------------------------------------------------------

/** Scores every question of the given groups. Order is not decided here (see grouping.ts). */
export function scoreGroups(books: Books, rules: PriorityRules, groups: ScorableGroup[]): Map<string, QuestionUrgency> {
  const u = rules.urgency;
  const blocks = findBlocks(books, rules);
  const blockedBy = new Map<string, string[]>();
  for (const [blocker, blocked] of blocks) {
    for (const id of blocked) blockedBy.set(id, [...(blockedBy.get(id) ?? []), blocker]);
  }

  const out = new Map<string, QuestionUrgency>();
  for (const group of groups) {
    for (const decisionId of group.decisionIds) {
      const decision = books.decisionById.get(decisionId);
      if (!decision) continue;
      const { money, reasonKey } = moneyAtRiskOf(books, decision, group.kind, rules);
      const blocked = (blockedBy.get(decisionId) ?? []).sort(compareIds);
      const blocking = blocks.get(decisionId) ?? [];
      const quick = group.canApplyToAll && group.count > 1;
      const effort = (u.effortMinutes[decision.type] ?? u.defaultEffortMinutes) / (group.canApplyToAll ? group.count : 1);

      const factors: UrgencyFactors = {
        consequence: clamp(u.consequence[group.kind] ?? u.consequence.generic ?? 0, u.maxPoints.consequence),
        moneyAtRisk: money === null ? 0 : moneyPoints(money.cents, rules),
        unblocks: u.unblocksFullAt > 0 ? u.maxPoints.unblocks * Math.min(1, blocking.length / u.unblocksFullAt) : 0,
        quick: u.effortCapMinutes > 0 ? u.maxPoints.quick * (1 - Math.min(effort, u.effortCapMinutes) / u.effortCapMinutes) : 0,
      };
      const score = Math.round(factors.consequence + factors.moneyAtRisk + factors.unblocks + factors.quick); // check-allow: rounds points, not money
      out.set(decisionId, {
        decisionId,
        groupId: group.id,
        tier: group.tier,
        kind: group.kind,
        score,
        label: labelOf(score, rules),
        quick,
        factors,
        moneyAtRisk: money,
        moneyReasonKey: reasonKey,
        blockedBy: blocked,
        blocks: blocking,
        reasons: reasonsOf(group, factors, money, blocked, blocking.length, quick),
      });
    }
  }
  return out;
}

export function labelOf(score: number, rules: PriorityRules): UrgencyLabel {
  if (score >= rules.urgency.labels.doNow) return 'doNow';
  return score >= rules.urgency.labels.next ? 'next' : 'canWait';
}

function clamp(points: number, max: number): number {
  return Math.max(0, Math.min(points, max));
}

/** Log scale: all points at `moneyFullAt` units of the base currency, none at nothing. */
function moneyPoints(cents: number, rules: PriorityRules): number {
  const { maxPoints, moneyFullAt } = rules.urgency;
  if (cents <= 0 || maxPoints.moneyAtRisk <= 0 || moneyFullAt <= 0) return 0;
  const units = cents / 100; // check-allow: a scale for points, not an amount
  return maxPoints.moneyAtRisk * Math.min(1, Math.log10(1 + units) / Math.log10(1 + moneyFullAt));
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ---- money at risk ------------------------------------------------------------------------------

export const URGENCY_MONEY_REASON_KEYS = [
  'urgency.moneyAtRisk.none.masterDataOnly',
  'urgency.moneyAtRisk.none.vatCharged',
  'urgency.moneyAtRisk.none.noVatRate',
  'urgency.moneyAtRisk.none.onlyOtherCurrencies',
  'urgency.moneyAtRisk.none.noLinkedRecords',
  'urgency.moneyAtRisk.none.owedUnchanged',
] as const;
type MoneyReasonKey = (typeof URGENCY_MONEY_REASON_KEYS)[number];

interface Money {
  money: CentsAmount | null;
  reasonKey: MoneyReasonKey | null;
}

const none = (reasonKey: MoneyReasonKey): Money => ({ money: null, reasonKey });
const some = (books: Books, cents: number): Money => ({ money: { cents, currency: books.baseCurrency }, reasonKey: null });

/**
 * What the question puts at risk, in base-currency cents, by the kind of the question:
 * - zero-rated sale without a valid VAT id: the VAT that would be due on the zero-rated invoices;
 * - missing country: the VAT booked on the partner's invoices;
 * - malformed VAT id where VAT is charged: nothing (the VAT is correctly charged);
 * - anything else: what the rules measure for its type (net of the invoice, the transaction, cents).
 * Amounts in another currency count only when the data has a base-currency amount; never converted.
 */
function moneyAtRiskOf(books: Books, decision: Decision, kind: string, rules: PriorityRules): Money {
  switch (kind) {
    case 'zeroRatedNoVatId':
      return zeroRatedVatDue(books, partnerOf(books, decision));
    case 'missingCountry':
      return partnerVatBooked(books, partnerOf(books, decision));
    case 'malformedVatIdDomestic':
      return none('urgency.moneyAtRisk.none.vatCharged');
    case 'malformedVatIdOther':
      return none('urgency.moneyAtRisk.none.noLinkedRecords');
    case 'uncertainClassification':
      return classificationAtRisk(books, decision);
  }
  const measure = rules.decisionTypes[decision.type]?.moneyAtStake ?? 'linkedRecords';
  if (measure === 'none') return none('urgency.moneyAtRisk.none.masterDataOnly');
  const records = [...measureDecision(books, decision, measure).values()];
  const base = records.filter((r) => r.currency === books.baseCurrency);
  if (base.length === 0) {
    return none(records.length > 0 ? 'urgency.moneyAtRisk.none.onlyOtherCurrencies' : 'urgency.moneyAtRisk.none.noLinkedRecords');
  }
  return some(books, sumCents(base.map((r) => r.cents)));
}

/** Booked net of the partner's zero-rated receivables (credit notes taken off) at the standard rate. */
function zeroRatedVatDue(books: Books, partnerId: string | undefined): Money {
  const zeroRated = (books.invoicesByPartner.get(partnerId ?? '') ?? []).filter(
    (i) => i.direction === 'receivable' && isZeroRated(i) && i.booked.net.currency === books.baseCurrency,
  );
  if (zeroRated.length === 0) return none('urgency.moneyAtRisk.none.noLinkedRecords');
  const rate = standardVatRate(books, partnerId);
  if (rate === null) return none('urgency.moneyAtRisk.none.noVatRate');
  const net = Math.max(0, sumCents(zeroRated.map((i) => toCents(i.booked.net.amount))));
  const basisPoints = toCents(String(rate)); // the rate in hundredths of a percent, exact
  const vat = Number((BigInt(net) * BigInt(basisPoints) + 5000n) / 10000n); // check-allow: BigInt cents converted back, rounded half up
  return some(books, vat);
}

/** The VAT booked on the partner's invoices (credit notes taken off). */
function partnerVatBooked(books: Books, partnerId: string | undefined): Money {
  const invoices = (books.invoicesByPartner.get(partnerId ?? '') ?? []).filter((i) => i.booked.vat.currency === books.baseCurrency);
  if (invoices.length === 0) return none('urgency.moneyAtRisk.none.noLinkedRecords');
  return some(books, Math.max(0, sumCents(invoices.map((i) => toCents(i.booked.vat.amount)))));
}

/**
 * The standard VAT rate in percent, found in the data: the most common rate among the partner's
 * receivables that charge VAT, or, when the partner has none, among all receivables that charge VAT
 * (the higher rate when two are equally common). Null when no receivable charges VAT.
 */
export function standardVatRate(books: Books, partnerId?: string): number | null {
  const charged = (invoices: readonly { direction: string; original: { vat_rate_percent: number; vat: { amount: string } } }[]) =>
    invoices.filter((i) => i.direction === 'receivable' && i.original.vat_rate_percent > 0 && toCents(i.original.vat.amount) !== 0);
  const mostCommon = (invoices: ReturnType<typeof charged>): number | null => {
    const counts = new Map<number, number>();
    for (const i of invoices) counts.set(i.original.vat_rate_percent, (counts.get(i.original.vat_rate_percent) ?? 0) + 1);
    let best: number | null = null;
    for (const [rate, count] of counts) {
      if (best === null || count > counts.get(best)! || (count === counts.get(best) && rate > best)) best = rate;
    }
    return best;
  };
  const own = partnerId === undefined ? null : mostCommon(charged(books.invoicesByPartner.get(partnerId) ?? []));
  return own ?? mostCommon(charged(books.invoices));
}

// ---- dependencies -------------------------------------------------------------------------------

/**
 * Which questions wait for which: a master-data question (by decision type, `masterDataTypes`) blocks
 * every other open question that references one of its partners, or an invoice or a transaction
 * matched to an invoice of one of its partners. Keyed by blocker; blocked ids are sorted.
 */
export function findBlocks(books: Books, rules: PriorityRules): Map<string, string[]> {
  const masterData = new Set(rules.urgency.masterDataTypes);
  const partnersOf = (decision: Decision) =>
    unique([...referencedPartners(books, decision), ...linkedInvoices(books, decision).map((i) => i.partner_id)]);
  const blocks = new Map<string, string[]>();
  for (const blocker of books.decisions.filter((d) => masterData.has(d.type))) {
    const partners = new Set(partnersOf(blocker));
    const blocked = books.decisions
      .filter((d) => !masterData.has(d.type) && partnersOf(d).some((p) => partners.has(p)))
      .map((d) => d.id)
      .sort(compareIds);
    if (blocked.length > 0) blocks.set(blocker.id, blocked);
  }
  return blocks;
}

/**
 * Puts each item that must come first before the items that wait for it, moving only the item that
 * must come first, to just before the earliest of those. `mustPrecede` holds `[first, later]` id
 * pairs. Everything else keeps its place. Gives up after as many passes as there are items, so a
 * cycle (which the rules above can't produce) can't loop forever.
 */
export function raiseBlockers<T>(items: T[], idOf: (item: T) => string, mustPrecede: [string, string][]): T[] {
  const order = [...items];
  for (let pass = 0; pass <= order.length; pass++) {
    let changed = false;
    for (const [first, later] of mustPrecede) {
      const from = order.findIndex((item) => idOf(item) === first);
      const to = order.findIndex((item) => idOf(item) === later);
      if (from === -1 || to === -1 || from < to) continue;
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      changed = true;
    }
    if (!changed) break;
  }
  return order;
}

// ---- reasons ------------------------------------------------------------------------------------

/** The reason for the consequence points of a kind. Kinds the table doesn't know say `other`. */
const CONSEQUENCE_REASON: Record<string, string> = {
  zeroRatedNoVatId: 'urgency.reason.vatReturn',
  missingCountry: 'urgency.reason.vatCountry',
  malformedVatIdDomestic: 'urgency.reason.vatId',
  malformedVatIdOther: 'urgency.reason.vatId',
  overpayment: 'urgency.reason.owed',
  unmatchedReceipt: 'urgency.reason.owed',
  unexplainedRefund: 'urgency.reason.owed',
  uncertainClassification: 'urgency.reason.bookings',
  possibleDuplicatePartner: 'urgency.reason.housekeeping',
  roundingDifference: 'urgency.reason.safe',
};

/** The reason (a string key) for the consequence points of a kind of question. */
export const consequenceReasonKey = (kind: string): string => CONSEQUENCE_REASON[kind] ?? 'urgency.reason.other';

export const URGENCY_REASON_KEYS = [
  ...new Set([
    ...Object.values(CONSEQUENCE_REASON),
    'urgency.reason.other',
    'urgency.reason.moneyAtRisk',
    'urgency.reason.unblocks',
    'urgency.reason.quick',
    'urgency.reason.shortCheck',
    'urgency.reason.waitingOn',
  ]),
];

export const URGENCY_LABEL_KEYS = URGENCY_LABELS.map((label) => `urgency.label.${label}`);

/** Every string key the urgency score can emit. They don't depend on the rules. */
export const URGENCY_KEYS: string[] = [...URGENCY_REASON_KEYS, ...URGENCY_MONEY_REASON_KEYS, ...URGENCY_LABEL_KEYS];

/** A question that waits comes with what it waits on; the rest of the two places go to the biggest contributors. */
function reasonsOf(
  group: ScorableGroup,
  factors: UrgencyFactors,
  money: CentsAmount | null,
  blockedBy: string[],
  blocks: number,
  quick: boolean,
): UrgencyReason[] {
  const contributions: (UrgencyReason & { points: number })[] = [
    { points: factors.consequence, key: CONSEQUENCE_REASON[group.kind] ?? 'urgency.reason.other', params: {} },
    ...(money !== null && money.cents > 0
      ? [{ points: factors.moneyAtRisk, key: 'urgency.reason.moneyAtRisk', params: { amount: fromCents(money.cents), currency: money.currency } }]
      : []),
    { points: factors.unblocks, key: 'urgency.reason.unblocks', params: { count: blocks } },
    quick
      ? { points: factors.quick, key: 'urgency.reason.quick', params: { count: group.count } }
      : { points: factors.quick, key: 'urgency.reason.shortCheck', params: {} },
  ];
  const waiting: UrgencyReason[] = blockedBy.length > 0 ? [{ key: 'urgency.reason.waitingOn', params: { ids: blockedBy.join(', ') } }] : [];
  const ranked = contributions
    .filter((c) => c.points > 0)
    .sort((a, b) => b.points - a.points) // stable: ties keep the order above
    .map(({ key, params }) => ({ key, params }));
  return [...waiting, ...ranked].slice(0, 2);
}

/**
 * Money at risk means: how much of what is owed (to the tax office, customers or suppliers) could change
 * if this answer were wrong. Moving an invoice to another expense account changes none of that unless
 * the accounts carry a different VAT treatment; then the invoice's VAT is at risk.
 */
function classificationAtRisk(books: Books, decision: Decision): Money {
  const invoice = referencedInvoices(books, decision)[0];
  if (!invoice) return none('urgency.moneyAtRisk.none.noLinkedRecords');
  const from = invoice.classification.account;
  const targets = decision.options.map((o) => o.id).filter((id) => books.accountById.has(id) && id !== from);
  if (targets.every((to) => sameVatTreatment(books, from, to))) return none('urgency.moneyAtRisk.none.owedUnchanged');
  if (invoice.booked.vat.currency !== books.baseCurrency) return none('urgency.moneyAtRisk.none.onlyOtherCurrencies');
  return some(books, Math.abs(toCents(invoice.booked.vat.amount)));
}
