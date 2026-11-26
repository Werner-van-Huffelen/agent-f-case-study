// F7 lineage: the path from a figure back to its source, as data the lineage panel renders.
// total → breakdown → records → postings → source (file, row, load) → versions → decided by.
import { sumCents, toCents } from '../data/money';
import type { DecidedBy, Invoice, LoadKind, LoadStatus } from '../data/types';
import { currentVersion, postingRole, type Books, type CentsAmount, type PostingRole } from './books';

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
