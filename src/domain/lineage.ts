// F7 lineage: the path from a figure back to its source, as data the lineage panel renders.
// total → breakdown → records → postings → source (file, row, load) → versions → decided by.
import { sumCents, toCents } from '../data/money';
import type { BankTransaction, DecidedBy, Invoice, LoadKind, LoadStatus, MatchKind } from '../data/types';
import { currentVersion, postingRole, type Books, type CentsAmount, type PostingRole } from './books';
import { findWhileChecking, type Finding } from './findings';

// ---- what a lineage panel opens on --------------------------------------------------------------

/** The figures on the books a lineage can open: the three open totals and the two sides of the balance. */
export const LINEAGE_TOTAL_IDS = ['openReceivables', 'openCreditNotes', 'openPayables', 'balanceDebits', 'balanceCredits'] as const;
export type LineageTotalId = (typeof LINEAGE_TOTAL_IDS)[number];

/**
 * What a lineage panel opens on, the same for every screen and for the guide: one record (an invoice,
 * a bank transaction, an account, a finding the checks made) or one of the totals on the books.
 */
export type LineageTarget = { kind: 'invoice' | 'transaction' | 'account' | 'finding'; id: string } | { kind: 'total'; id: LineageTotalId };

export const totalTarget = (id: LineageTotalId): LineageTarget => ({ kind: 'total', id });

// ---- an invoice ---------------------------------------------------------------------------------

export interface LineagePosting {
  account: string;
  /** The account's name from the chart; null if the chart doesn't have the account. */
  accountName: string | null;
  accountType: string | null;
  role: PostingRole;
  debit: CentsAmount;
  credit: CentsAmount;
}

export interface LineageSource {
  file: string;
  row: number;
  load: string;
  /** From summary.loads; null when the load isn't listed there. */
  loadKind: LoadKind | null;
  loadStatus: LoadStatus | null;
  loadFinishedAt: string | null;
}

export interface LineageVersion {
  load: string;
  file: string;
  row: number;
  statusInExport: 'open' | 'corrected';
  gross: CentsAmount;
  /** The version the booked record came from (same load and row as the source). */
  isCurrent: boolean;
}

export interface LineageDecidedBy {
  by: DecidedBy;
  account: string;
  confidence: number;
  needsReview: boolean;
  /** Only when a rule decided: the rule, in the engine's words. */
  rule: string | null;
  /** Only when the model decided: the text the model saw. */
  modelInput: string | null;
}

export interface InvoiceLineage {
  invoiceId: string;
  partnerId: string;
  postings: LineagePosting[];
  source: LineageSource;
  /** Every version the exports contained, in row order as the data gives it (not time order). */
  versions: LineageVersion[];
  decidedBy: LineageDecidedBy;
  /** Open decisions about this invoice. */
  decisionIds: string[];
  /** Bank transactions matched to this invoice. */
  transactionIds: string[];
}

export function invoiceLineage(books: Books, invoiceId: string): InvoiceLineage | undefined {
  const invoice = books.invoiceById.get(invoiceId);
  if (!invoice) return undefined;
  const load = books.summary.loads.find((l) => l.id === invoice.source.load);
  const current = currentVersion(invoice);
  const { classification } = invoice;

  return {
    invoiceId: invoice.id,
    partnerId: invoice.partner_id,
    postings: invoice.postings.map((p) => {
      const account = books.accountById.get(p.account);
      return {
        account: p.account,
        accountName: account?.name ?? null,
        accountType: account?.type ?? null,
        role: postingRole(invoice, p),
        debit: { cents: toCents(p.debit), currency: invoice.booked.gross.currency },
        credit: { cents: toCents(p.credit), currency: invoice.booked.gross.currency },
      };
    }),
    source: {
      ...invoice.source,
      loadKind: load?.kind ?? null,
      loadStatus: load?.status ?? null,
      loadFinishedAt: load?.finished_at ?? null,
    },
    versions: invoice.history.map((h) => ({
      load: h.load,
      file: h.file,
      row: h.row,
      statusInExport: h.status_in_export,
      gross: { cents: toCents(h.gross_in_export.amount), currency: h.gross_in_export.currency },
      isCurrent: h === current,
    })),
    decidedBy: {
      by: classification.decided_by,
      account: classification.account,
      confidence: classification.confidence,
      needsReview: classification.needs_review === true,
      rule: classification.rule ?? null,
      modelInput: classification.model_input ?? null,
    },
    decisionIds: [...invoice.decision_ids],
    transactionIds: books.bankTransactions.filter((t) => t.match?.invoices.includes(invoice.id)).map((t) => t.id),
  };
}

// ---- the open receivables total ------------------------------------------------------------------

export interface OpenItemLine {
  id: string;
  partnerId: string;
  open: CentsAmount;
}

export interface PartnerBreakdown {
  partnerId: string;
  invoices: OpenItemLine[];
  subtotal: CentsAmount;
}

export interface OpenReceivablesLineage {
  /** The open receivable invoices in the base currency: the sum of `byPartner`. */
  total: CentsAmount;
  /** The figure the summary reports, and whether `total` equals it. */
  reported: CentsAmount;
  matchesReported: boolean;
  /** Largest partner first; within a partner, largest invoice first. */
  byPartner: PartnerBreakdown[];
  /** Open credit notes, which the total leaves out. Shown separately so the sum stays visible. */
  creditNotesLeftOut: { items: OpenItemLine[]; total: CentsAmount };
  /** The total less the open credit notes. */
  netPosition: CentsAmount;
  /**
   * Open items in other currencies, which a base-currency total can't include, per currency. `count`
   * and `total` are the open invoices; the open credit notes are kept apart in `creditNotes`, so the
   * two never add up into one figure.
   */
  otherCurrenciesLeftOut: {
    currency: string;
    count: number;
    total: CentsAmount;
    creditNotes: { count: number; total: CentsAmount };
  }[];
}

export function openReceivablesLineage(books: Books): OpenReceivablesLineage {
  const base = books.baseCurrency;
  const isOpen = (i: Invoice) => toCents(i.payment.open.amount) > 0;
  const receivable = books.invoices.filter((i) => i.direction === 'receivable' && isOpen(i));
  const inBase = receivable.filter((i) => i.payment.open.currency === base);
  const line = (i: Invoice): OpenItemLine => ({
    id: i.id,
    partnerId: i.partner_id,
    open: { cents: toCents(i.payment.open.amount), currency: i.payment.open.currency },
  });
  const byLargest = (a: OpenItemLine, b: OpenItemLine) => b.open.cents - a.open.cents || (a.id < b.id ? -1 : 1);

  const perPartner = new Map<string, OpenItemLine[]>();
  for (const i of inBase.filter((i) => i.type === 'invoice')) {
    perPartner.set(i.partner_id, [...(perPartner.get(i.partner_id) ?? []), line(i)]);
  }
  const byPartner = [...perPartner.entries()]
    .map(([partnerId, lines]) => ({
      partnerId,
      invoices: lines.sort(byLargest),
      subtotal: { cents: sumCents(lines.map((l) => l.open.cents)), currency: base },
    }))
    .sort((a, b) => b.subtotal.cents - a.subtotal.cents || (a.partnerId < b.partnerId ? -1 : 1));

  const total = sumCents(byPartner.map((p) => p.subtotal.cents));
  const creditNotes = inBase.filter((i) => i.type === 'credit_note').map(line).sort(byLargest);
  const creditTotal = sumCents(creditNotes.map((l) => l.open.cents));
  const reported = toCents(books.summary.open_items_eur_only.receivables);

  const other = new Map<string, { invoices: number[]; creditNotes: number[] }>();
  for (const i of receivable.filter((i) => i.payment.open.currency !== base)) {
    const bucket = other.get(i.payment.open.currency) ?? { invoices: [], creditNotes: [] };
    bucket[i.type === 'invoice' ? 'invoices' : 'creditNotes'].push(toCents(i.payment.open.amount));
    other.set(i.payment.open.currency, bucket);
  }

  return {
    total: { cents: total, currency: base },
    reported: { cents: reported, currency: base },
    matchesReported: reported === total,
    byPartner,
    creditNotesLeftOut: { items: creditNotes, total: { cents: creditTotal, currency: base } },
    netPosition: { cents: total - creditTotal, currency: base },
    otherCurrenciesLeftOut: [...other.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, { invoices, creditNotes }]) => ({
        currency,
        count: invoices.length,
        total: { cents: sumCents(invoices), currency },
        creditNotes: { count: creditNotes.length, total: { cents: sumCents(creditNotes), currency } },
      })),
  };
}

// ---- an account balance -------------------------------------------------------------------------

export interface AccountPostingLine {
  invoiceId: string;
  debit: CentsAmount;
  credit: CentsAmount;
}

export interface AccountLineage {
  account: string;
  name: string;
  type: string;
  postings: AccountPostingLine[];
  debits: CentsAmount;
  credits: CentsAmount;
  /** Debits minus credits. */
  balance: CentsAmount;
}

/** The postings behind an account balance. Undefined for an account the chart doesn't have. */
export function accountLineage(books: Books, accountId: string): AccountLineage | undefined {
  const account = books.accountById.get(accountId);
  if (!account) return undefined;
  const currency = books.baseCurrency;
  const postings = books.invoices.flatMap((i) =>
    i.postings
      .filter((p) => p.account === accountId)
      .map((p) => ({
        invoiceId: i.id,
        debit: { cents: toCents(p.debit), currency },
        credit: { cents: toCents(p.credit), currency },
      })),
  );
  const debits = sumCents(postings.map((p) => p.debit.cents));
  const credits = sumCents(postings.map((p) => p.credit.cents));
  return {
    account: account.account,
    name: account.name,
    type: account.type,
    postings,
    debits: { cents: debits, currency },
    credits: { cents: credits, currency },
    balance: { cents: debits - credits, currency },
  };
}

// ---- the open credit notes and the open payables --------------------------------------------------

export interface OpenItemsLineage {
  /** The open items in the base currency: the sum of `byPartner`. */
  total: CentsAmount;
  /** The figure the summary reports, and whether `total` equals it. Null when the summary doesn't report this figure. */
  reported: CentsAmount | null;
  matchesReported: boolean | null;
  /** Largest partner first; within a partner, largest item first. */
  byPartner: PartnerBreakdown[];
  /** Open items in other currencies, which a base-currency total can't include. */
  otherCurrenciesLeftOut: { currency: string; count: number; total: CentsAmount }[];
}

function openItemsLineage(books: Books, pick: (i: Invoice) => boolean, reportedFigure: string | null): OpenItemsLineage {
  const base = books.baseCurrency;
  const open = books.invoices.filter((i) => pick(i) && toCents(i.payment.open.amount) > 0);
  const line = (i: Invoice): OpenItemLine => ({
    id: i.id,
    partnerId: i.partner_id,
    open: { cents: toCents(i.payment.open.amount), currency: i.payment.open.currency },
  });
  const byLargest = (a: OpenItemLine, b: OpenItemLine) => b.open.cents - a.open.cents || (a.id < b.id ? -1 : 1);

  const perPartner = new Map<string, OpenItemLine[]>();
  for (const i of open.filter((i) => i.payment.open.currency === base)) {
    perPartner.set(i.partner_id, [...(perPartner.get(i.partner_id) ?? []), line(i)]);
  }
  const byPartner = [...perPartner.entries()]
    .map(([partnerId, lines]) => ({
      partnerId,
      invoices: lines.sort(byLargest),
      subtotal: { cents: sumCents(lines.map((l) => l.open.cents)), currency: base },
    }))
    .sort((a, b) => b.subtotal.cents - a.subtotal.cents || (a.partnerId < b.partnerId ? -1 : 1));
  const total = sumCents(byPartner.map((p) => p.subtotal.cents));

  const other = new Map<string, number[]>();
  for (const i of open.filter((i) => i.payment.open.currency !== base)) {
    other.set(i.payment.open.currency, [...(other.get(i.payment.open.currency) ?? []), toCents(i.payment.open.amount)]);
  }
  const reported = reportedFigure === null ? null : toCents(reportedFigure);
  return {
    total: { cents: total, currency: base },
    reported: reported === null ? null : { cents: reported, currency: base },
    matchesReported: reported === null ? null : reported === total,
    byPartner,
    otherCurrenciesLeftOut: [...other.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, values]) => ({ currency, count: values.length, total: { cents: sumCents(values), currency } })),
  };
}

/** The open credit notes you owe back to customers (the summary doesn't report this figure). */
export function openCreditNotesLineage(books: Books): OpenItemsLineage {
  return openItemsLineage(books, (i) => i.direction === 'receivable' && i.type === 'credit_note', null);
}

/** The open supplier invoices, as the summary reports them. */
export function openPayablesLineage(books: Books): OpenItemsLineage {
  return openItemsLineage(books, (i) => i.direction === 'payable', books.summary.open_items_eur_only.payables);
}

// ---- the books balance ----------------------------------------------------------------------------

export interface BalanceAccountLine {
  account: string;
  /** From the chart; null if the chart doesn't have the account. */
  name: string | null;
  type: string | null;
  postings: number;
  debits: CentsAmount;
  credits: CentsAmount;
}

export interface BalanceLineage {
  debits: CentsAmount;
  credits: CentsAmount;
  /** Debits less credits: zero when the books balance. */
  difference: CentsAmount;
  balanced: boolean;
  /** The two sides the summary reports, and whether the postings add up to them. */
  reportedDebits: CentsAmount;
  reportedCredits: CentsAmount;
  matchesReported: boolean;
  postingCount: number;
  /** Every account with postings, by account number. */
  accounts: BalanceAccountLine[];
}

/** Both sides of the books, added up from the postings, by account. */
export function balanceLineage(books: Books): BalanceLineage {
  const currency = books.baseCurrency;
  const perAccount = new Map<string, { debits: number[]; credits: number[] }>();
  for (const invoice of books.invoices) {
    for (const p of invoice.postings) {
      const sides = perAccount.get(p.account) ?? { debits: [], credits: [] };
      sides.debits.push(toCents(p.debit));
      sides.credits.push(toCents(p.credit));
      perAccount.set(p.account, sides);
    }
  }
  const accounts = [...perAccount.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([account, sides]) => {
      const known = books.accountById.get(account);
      return {
        account,
        name: known?.name ?? null,
        type: known?.type ?? null,
        postings: sides.debits.length,
        debits: { cents: sumCents(sides.debits), currency },
        credits: { cents: sumCents(sides.credits), currency },
      };
    });
  const debits = sumCents(accounts.map((a) => a.debits.cents));
  const credits = sumCents(accounts.map((a) => a.credits.cents));
  const reportedDebits = toCents(books.summary.balance_check.debits_eur);
  const reportedCredits = toCents(books.summary.balance_check.credits_eur);
  return {
    debits: { cents: debits, currency },
    credits: { cents: credits, currency },
    difference: { cents: debits - credits, currency },
    balanced: debits === credits,
    reportedDebits: { cents: reportedDebits, currency },
    reportedCredits: { cents: reportedCredits, currency },
    matchesReported: debits === reportedDebits && credits === reportedCredits,
    postingCount: accounts.reduce((sum, a) => sum + a.postings, 0),
    accounts,
  };
}

// ---- a bank transaction ---------------------------------------------------------------------------

export interface TransactionInvoiceLine {
  id: string;
  /** Null when the books don't hold the invoice the match names. */
  gross: CentsAmount | null;
  partnerName: string | null;
}

export interface TransactionLineage {
  transactionId: string;
  bookingDate: string;
  valueDate: string;
  /** Negative for money out. */
  amount: CentsAmount;
  counterpartyName: string;
  counterpartyIban: string;
  reference: string;
  /** Null when the engine could not match the transaction. */
  match: {
    kind: MatchKind;
    decidedBy: DecidedBy;
    confidence: number;
    /** Only a bank fee: the account it was booked to, and its name from the chart. */
    account: string | null;
    accountName: string | null;
    invoices: TransactionInvoiceLine[];
  } | null;
  /** The bank statement row: its file, its id in the file and the load that brought it. */
  source: { file: string; id: string; load: string; loadKind: LoadKind | null; loadStatus: LoadStatus | null; loadFinishedAt: string | null };
  decisionIds: string[];
}

export function transactionLineage(books: Books, transactionId: string): TransactionLineage | undefined {
  const t: BankTransaction | undefined = books.transactionById.get(transactionId);
  if (!t) return undefined;
  const load = books.summary.loads.find((l) => l.id === t.source.load);
  return {
    transactionId: t.id,
    bookingDate: t.booking_date,
    valueDate: t.value_date,
    amount: { cents: toCents(t.amount.amount), currency: t.amount.currency },
    counterpartyName: t.counterparty_name,
    counterpartyIban: t.counterparty_iban,
    reference: t.reference,
    match: t.match
      ? {
          kind: t.match.kind,
          decidedBy: t.match.decided_by,
          confidence: t.match.confidence,
          account: t.match.account ?? null,
          accountName: t.match.account ? (books.accountById.get(t.match.account)?.name ?? null) : null,
          invoices: t.match.invoices.map((id) => {
            const invoice = books.invoiceById.get(id);
            return {
              id,
              gross: invoice ? { cents: toCents(invoice.booked.gross.amount), currency: invoice.booked.gross.currency } : null,
              partnerName: invoice ? invoice.partner_name || null : null,
            };
          }),
        }
      : null,
    source: {
      ...t.source,
      loadKind: load?.kind ?? null,
      loadStatus: load?.status ?? null,
      loadFinishedAt: load?.finished_at ?? null,
    },
    decisionIds: [...(t.decision_ids ?? [])],
  };
}

// ---- a finding ------------------------------------------------------------------------------------

export interface FindingRecord {
  kind: 'invoice' | 'transaction';
  id: string;
  /** The invoice's total as the export had it (in its own currency), or the transaction's amount. */
  amount: CentsAmount;
}

export interface FindingLineage {
  finding: Finding;
  /** The records the finding names that the books hold, in the order the finding gives them. */
  records: FindingRecord[];
  /** How many records the finding names that the books don't hold. */
  missing: number;
}

/** The records a finding the checks made is about. Undefined for a finding that isn't (or is no longer) there. */
export function findingLineage(books: Books, findingId: string): FindingLineage | undefined {
  const finding = findWhileChecking(books).find((f) => f.id === findingId);
  if (!finding) return undefined;
  const records: FindingRecord[] = [];
  let missing = 0;
  for (const id of finding.recordIds) {
    const invoice = books.invoiceById.get(id);
    const transaction = books.transactionById.get(id);
    if (invoice) records.push({ kind: 'invoice', id, amount: { cents: toCents(invoice.original.gross.amount), currency: invoice.original.gross.currency } });
    else if (transaction) records.push({ kind: 'transaction', id, amount: { cents: toCents(transaction.amount.amount), currency: transaction.amount.currency } });
    else missing += 1;
  }
  return { finding, records, missing };
}
