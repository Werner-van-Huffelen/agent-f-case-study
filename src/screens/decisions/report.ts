// What the tax advisor's hand-over report works out from the groups and the answers: what was left open at
// sign-off, which decisions change VAT (read from each decision's effect, never from ids) and how the rest
// is spread over the categories. Pure, no text: the screen asks, this answers.
import type { LineageTarget } from '../../app/Navigation';
import { sumCents, toCents } from '../../data/money';
import { decisionEffect, linkedInvoices, partnerOf, referencedTransactions, vatImpact } from '../../domain';
import type { Books, CentsAmount, DecisionGroup, VatImpact } from '../../domain';
import { selectionTarget } from '../books/shared/selection';
import { riskNoteKey, riskOf } from './focus';
import type { Risk } from './focus';
import { decidedClusters, progressOf } from './model';
import type { Decided } from './model';

/** A group with questions still open at sign-off. */
export interface OpenRow {
  group: DecisionGroup;
  /** How many of its questions are open. */
  open: number;
  /** The money at risk of those questions, or why there is none. */
  risk: Risk;
  /** Where the amount opens its lineage, when it has one record or partner behind it. */
  target?: LineageTarget;
}

/** The result of a decision in accounting terms, as a string key and its values. */
export interface VatResult {
  key: string;
  params: Record<string, string | number>;
}

/** One answer, or one answer given to several questions at once, that changes VAT. */
export interface VatRow {
  /** Stable for the same data. */
  key: string;
  group: DecisionGroup;
  ids: string[];
  by: string;
  at: string;
  impact: VatImpact;
  result: VatResult;
  /** The money affected, when the data has it. */
  amount: CentsAmount | null;
  /** Why there is no amount (a string key), when there is none. */
  noteKey: string;
  /** True while a tax question that touches the same invoices is still open. */
  provisional: boolean;
}

export interface CategoryCount {
  /** The tier the decisions come from. */
  tier: string;
  count: number;
}

export interface Report {
  /** Every question of every group. */
  total: number;
  /** How many of them were decided. */
  decided: number;
  open: OpenRow[];
  /** How many questions are open. */
  openCount: number;
  vat: VatRow[];
  /** How many decisions change VAT. */
  vatCount: number;
  /** The decisions that don't change VAT, per category, in the order of the groups. */
  other: CategoryCount[];
  otherCount: number;
}

/** Where the money at risk of a group opens: the partner's invoices, or the one record behind a single question. */
export function riskTarget(books: Books, group: DecisionGroup, openIds: string[]): LineageTarget | undefined {
  const partnerId = group.params.partnerId;
  if (typeof partnerId === 'string') return selectionTarget('invoices', { partnerIds: [partnerId] });
  if (openIds.length !== 1) return undefined;
  const decision = books.decisionById.get(openIds[0]);
  if (!decision) return undefined;
  const invoice = linkedInvoices(books, decision)[0];
  if (invoice) return { kind: 'invoice', id: invoice.id };
  const transaction = referencedTransactions(books, decision)[0];
  return transaction ? { kind: 'transaction', id: transaction.id } : undefined;
}

/** The VAT rate in percent that most of a partner's invoices charge, or null when none charges VAT. */
export function vatRateOfPartner(books: Books, partnerId: string | undefined): number | null {
  const counts = new Map<number, number>();
  for (const invoice of books.invoicesByPartner.get(partnerId ?? '') ?? []) {
    if (invoice.original.vat_rate_percent > 0 && toCents(invoice.original.vat.amount) !== 0) counts.set(invoice.original.vat_rate_percent, (counts.get(invoice.original.vat_rate_percent) ?? 0) + 1);
  }
  let best: number | null = null;
  for (const [rate, count] of counts) if (best === null || count > counts.get(best)! || (count === counts.get(best) && rate > best)) best = rate;
  return best;
}

function resultOf(books: Books, group: DecisionGroup, id: string, option: string, value: string | undefined, summaryKey: string): VatResult {
  const decision = books.decisionById.get(id);
  switch (summaryKey) {
    case 'effect.missingCountry.domestic': {
      const rate = decision ? vatRateOfPartner(books, partnerOf(books, decision)) : null;
      return rate === null ? { key: 'record.vat.result.domesticNoRate', params: { country: option } } : { key: 'record.vat.result.domestic', params: { country: option, rate } };
    }
    case 'effect.missingCountry.other':
      return { key: 'record.vat.result.country', params: { country: value ?? option } };
    case 'effect.malformedVatId.enter':
      return value ? { key: 'record.vat.result.vatId', params: { vatId: value } } : { key: 'record.vat.result.vatIdNoValue', params: {} };
    default:
      return group.decisionType === 'uncertain_classification' ? { key: 'record.vat.result.account', params: { account: option } } : { key: 'record.vat.result.other', params: {} };
  }
}

export function buildReport(books: Books, groups: DecisionGroup[], decisions: Decided, taxInvoiceIds: ReadonlySet<string>): Report {
  const open: OpenRow[] = [];
  const vat: VatRow[] = [];
  const other = new Map<string, number>();
  let total = 0;
  let decided = 0;
  let openCount = 0;
  let vatCount = 0;
  let otherCount = 0;

  for (const group of groups) {
    total += group.count;
    const progress = progressOf(group, decisions);
    decided += progress.decided.length;
    if (progress.open.length > 0) {
      openCount += progress.open.length;
      open.push({ group, open: progress.open.length, risk: riskOf(group, decisions), target: riskTarget(books, group, progress.open) });
    }

    // Each answer's effect says whether it changes VAT.
    const effects = new Map(
      progress.decided.filter((id) => books.decisionById.has(id)).map((id) => {
        const record = decisions[id];
        const effect = decisionEffect(books, id, record.option, record.value ? { recordId: record.value } : {});
        return [id, { effect, impact: vatImpact(books, effect) }] as const;
      }),
    );
    const vatIds = progress.decided.filter((id) => effects.get(id)?.impact);
    const others = progress.decided.length - vatIds.length;
    if (others > 0) {
      other.set(group.tier, (other.get(group.tier) ?? 0) + others);
      otherCount += others;
    }
    vatCount += vatIds.length;

    for (const cluster of decidedClusters({ ...group, decisionIds: vatIds }, decisions)) {
      const first = effects.get(cluster.ids[0])!;
      const amounts = cluster.ids.map((id) => group.questions.find((q) => q.decisionId === id)?.moneyAtRisk ?? null);
      const known = amounts.filter((a): a is CentsAmount => a !== null);
      const amount = known.length > 0 && known.every((a) => a.currency === known[0].currency) ? { cents: sumCents(known.map((a) => a.cents)), currency: known[0].currency } : null;
      const provisional = cluster.ids.some((id) => {
        const decision = books.decisionById.get(id);
        if (!decision) return false;
        const partnerId = partnerOf(books, decision);
        const invoices = [...linkedInvoices(books, decision), ...(partnerId === undefined ? [] : (books.invoicesByPartner.get(partnerId) ?? []))];
        return invoices.some((invoice) => taxInvoiceIds.has(invoice.id));
      });
      vat.push({
        key: `${group.id}:${cluster.ids[0]}`,
        group,
        ids: cluster.ids,
        by: cluster.by,
        at: cluster.at,
        impact: first.impact!,
        result: resultOf(books, group, cluster.ids[0], cluster.option, cluster.value, first.effect.summaryKey),
        amount: amount !== null && amount.cents > 0 ? amount : null,
        noteKey: riskNoteKey(group.questions.find((q) => q.decisionId === cluster.ids[0])?.moneyReasonKey ?? null),
        provisional,
      });
    }
  }
  return { total, decided, open, openCount, vat, vatCount, other: [...other].map(([tier, count]) => ({ tier, count })), otherCount };
}
