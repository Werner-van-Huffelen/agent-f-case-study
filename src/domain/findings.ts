// F5 found while checking: things the engine didn't ask, detected by our own checks on the data.
// No ids are hard-coded; each check reads the records and reports what it finds. No text: every
// finding carries string keys, params, the ids involved and the amounts.
import { sumCents, toCents } from '../data/money';
import type { Invoice } from '../data/types';
import { linkedInvoices, openItemsOf, unique, type Books } from './books';

export type FindingKind =
  | 'silentOverpayment'
  | 'bankTransactionAfterLoad'
  | 'currencyMislabelled'
  | 'openCreditNotesLeftOut';

export const FINDING_KINDS: readonly FindingKind[] = [
  'silentOverpayment',
  'bankTransactionAfterLoad',
  'currencyMislabelled',
  'openCreditNotesLeftOut',
];

/** Every key a finding amount can have. */
export const FINDING_AMOUNT_KEYS = [
  'finding.amount.overpaid',
  'finding.amount.transactions',
  'finding.amount.asLabelled',
  'finding.amount.reported',
  'finding.amount.openInvoices',
  'finding.amount.creditNotesLeftOut',
  'finding.amount.netPosition',
] as const;

export interface FindingAmount {
  /** String key naming the amount, one of `FINDING_AMOUNT_KEYS`, e.g. `finding.amount.overpaid`. */
  key: string;
  cents: number;
  currency: string;
}

export interface Finding {
  /** Stable id, `finding:<kind>`. */
  id: string;
  kind: FindingKind;
  /** `finding.<kind>.title` */
  titleKey: string;
  /** `finding.<kind>.why` */
  whyKey: string;
  params: Record<string, string | number>;
  /** How many items the finding is about. */
  count: number;
  /** The records the finding is about (invoices or bank transactions). */
  recordIds: string[];
  /** The engine's decisions the finding is about, if any. */
  decisionIds: string[];
  /** Records connected to the finding, e.g. the invoices a late transaction marks as paid. */
  relatedIds: string[];
  amounts: FindingAmount[];
}

/** Runs every check and returns the findings that fired, in a fixed order. */
export function findWhileChecking(books: Books): Finding[] {
  return [
    silentOverpayments(books),
    bankTransactionsAfterLoad(books),
    currencyMislabelled(books),
    openCreditNotesLeftOut(books),
  ].filter((f): f is Finding => f !== undefined);
}

function finding(kind: FindingKind, fields: Omit<Finding, 'id' | 'kind' | 'titleKey' | 'whyKey'>): Finding {
  return { id: `finding:${kind}`, kind, titleKey: `finding.${kind}.title`, whyKey: `finding.${kind}.why`, ...fields };
}

/** Sums amounts per currency into finding amounts, base currency first. */
function amountsByCurrency(key: string, amounts: { cents: number; currency: string }[], base: string): FindingAmount[] {
  const byCurrency = new Map<string, number[]>();
  for (const a of amounts) byCurrency.set(a.currency, [...(byCurrency.get(a.currency) ?? []), a.cents]);
  return [...byCurrency.entries()]
    .sort(([a], [b]) => (a === base ? -1 : b === base ? 1 : a.localeCompare(b)))
    .map(([currency, values]) => ({ key, cents: sumCents(values), currency }));
}

// ---- overpaid invoices with no overpayment question ---------------------------------------------

/**
 * Invoices the payment state calls overpaid that no overpayment decision is about. When every one of
 * them was corrected downward after an earlier version was paid in full, the cause is given as
 * `correctedDownAfterPayment`.
 */
export function silentOverpayments(books: Books): Finding | undefined {
  const asked = new Set(
    books.decisions
      .filter((d) => d.type === 'overpayment')
      .flatMap((d) => linkedInvoices(books, d).map((i) => i.id)),
  );
  const silent = books.invoices.filter((i) => i.payment.status === 'overpaid' && !asked.has(i.id));
  if (silent.length === 0) return undefined;

  const excess = silent.map((i) => ({
    cents: toCents(i.payment.paid.amount) - Math.abs(toCents(i.original.gross.amount)),
    currency: i.payment.paid.currency,
  }));
  const allCorrectedDown = silent.every(correctedDownAfterPayment);
  return finding('silentOverpayment', {
    params: { count: silent.length, cause: allCorrectedDown ? 'correctedDownAfterPayment' : 'unknown' },
    count: silent.length,
    recordIds: silent.map((i) => i.id),
    decisionIds: [],
    relatedIds: [],
    amounts: amountsByCurrency('finding.amount.overpaid', excess, books.baseCurrency),
  });
}

/** An earlier version had a higher gross, and what was paid equals that earlier gross. */
function correctedDownAfterPayment(invoice: Invoice): boolean {
  const gross = toCents(invoice.original.gross.amount);
  const paid = toCents(invoice.payment.paid.amount);
  return invoice.history.some((h) => toCents(h.gross_in_export.amount) > gross && toCents(h.gross_in_export.amount) === paid);
}

// ---- bank transactions dated after their load ----------------------------------------------------

/**
 * Bank transactions whose booking date is later than the day the load that brought them finished:
 * the statement can't have contained them yet.
 */
export function bankTransactionsAfterLoad(books: Books): Finding | undefined {
  const finishedOn = new Map(books.summary.loads.map((l) => [l.id, l.finished_at.slice(0, 10)]));
  const late = books.bankTransactions.filter((t) => {
    const day = finishedOn.get(t.source.load);
    return day !== undefined && t.booking_date > day;
  });
  if (late.length === 0) return undefined;
  const loads = unique(late.map((t) => t.source.load));
  return finding('bankTransactionAfterLoad', {
    params: { count: late.length, loadId: loads.join(',') },
    count: late.length,
    recordIds: late.map((t) => t.id),
    decisionIds: unique(late.flatMap((t) => t.decision_ids ?? [])),
    relatedIds: unique(late.flatMap((t) => t.match?.invoices ?? [])),
    amounts: amountsByCurrency(
      'finding.amount.transactions',
      late.map((t) => ({ cents: toCents(t.amount.amount), currency: t.amount.currency })),
      books.baseCurrency,
    ),
  });
}

// ---- amounts labelled in the base currency on invoices in another currency -------------------------

/**
 * Decisions whose `amount_affected` is labelled in the base currency while the invoices they are about
 * are in another currency: the amount is the other currency's figure under the wrong label.
 */
export function currencyMislabelled(books: Books): Finding | undefined {
  const hits = books.decisions.flatMap((decision) => {
    const label = decision.amount_affected?.currency;
    if (label !== books.baseCurrency) return [];
    const foreign = linkedInvoices(books, decision).filter((i) => i.original.gross.currency !== books.baseCurrency);
    return foreign.length ? [{ decision, foreign }] : [];
  });
  if (hits.length === 0) return undefined;

  const recordCurrencies = unique(hits.flatMap((h) => h.foreign.map((i) => i.original.gross.currency)));
  return finding('currencyMislabelled', {
    params: { count: hits.length, labelledCurrency: books.baseCurrency, recordCurrency: recordCurrencies.join(',') },
    count: hits.length,
    recordIds: unique(hits.flatMap((h) => h.foreign.map((i) => i.id))),
    decisionIds: hits.map((h) => h.decision.id),
    relatedIds: unique(hits.flatMap((h) => h.foreign.map((i) => i.id))),
    amounts: hits.map((h) => ({
      key: 'finding.amount.asLabelled',
      cents: toCents(h.decision.amount_affected!.amount),
      currency: h.decision.amount_affected!.currency,
    })),
  });
}

// ---- open receivables that don't net the open credit notes ---------------------------------------

/**
 * There are open credit notes, and the reported open receivables aren't the open invoices less those
 * credit notes: the figure leaves them out (it equals the open invoices alone) or doesn't follow from
 * the records at all (`params.reported` says which). Doesn't fire when the reported figure already
 * nets them. The net position is always what the records show, never the reported figure less credit
 * notes.
 */
export function openCreditNotesLeftOut(books: Books): Finding | undefined {
  const open = openItemsOf(books.invoices, books.baseCurrency);
  const reported = toCents(books.summary.open_items_eur_only.receivables);
  const netPosition = open.receivables - open.creditNotes;
  if (open.creditNotes === 0 || reported === netPosition) return undefined;

  const creditNotes = books.invoices.filter(
    (i) =>
      i.direction === 'receivable' &&
      i.type === 'credit_note' &&
      i.payment.open.currency === books.baseCurrency &&
      toCents(i.payment.open.amount) > 0,
  );
  const currency = books.baseCurrency;
  return finding('openCreditNotesLeftOut', {
    params: { count: creditNotes.length, reported: reported === open.receivables ? 'openInvoicesOnly' : 'other' },
    count: creditNotes.length,
    recordIds: creditNotes.map((i) => i.id),
    decisionIds: [],
    relatedIds: [],
    amounts: [
      { key: 'finding.amount.reported', cents: reported, currency },
      { key: 'finding.amount.openInvoices', cents: open.receivables, currency },
      { key: 'finding.amount.creditNotesLeftOut', cents: open.creditNotes, currency },
      { key: 'finding.amount.netPosition', cents: netPosition, currency },
    ],
  });
}
