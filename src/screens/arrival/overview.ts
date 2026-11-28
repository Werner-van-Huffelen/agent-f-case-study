import type { Books, DecisionGroup, UrgencyLabel } from '../../domain';
import { toCents } from '../../data/money';

/** Everything the import overview shows, counted from the books; nothing is typed into the code. */
export interface ImportFigures {
  salesInvoices: number;
  creditNotes: number;
  supplierInvoices: number;
  customers: number;
  suppliers: number;
  bankTransactions: number;
  bankMatched: number;
  accounts: number;
  rowsRead: number;
  duplicatesRemoved: number;
  invoicesCorrected: number;
  rowsRejected: number;
  /** A load stopped and a later one retried it. */
  failedLoads: number;
  /** An invoice a later export corrected, so its lineage can show the change. */
  correctedInvoiceId: string | null;
}

export function importFigures(books: Books): ImportFigures {
  const { summary, invoices, partners, accounts } = books;
  const receivable = invoices.filter((i) => i.direction === 'receivable');
  return {
    salesInvoices: receivable.filter((i) => i.type === 'invoice').length,
    creditNotes: invoices.filter((i) => i.type === 'credit_note').length,
    supplierInvoices: invoices.filter((i) => i.direction === 'payable' && i.type === 'invoice').length,
    customers: partners.filter((p) => p.type === 'customer').length,
    suppliers: partners.filter((p) => p.type === 'supplier').length,
    bankTransactions: summary.counts.bank_transactions_loaded,
    bankMatched: summary.counts.bank_transactions_matched,
    accounts: accounts.length,
    rowsRead: summary.counts.invoice_rows_read,
    duplicatesRemoved: summary.counts.duplicate_rows_removed,
    invoicesCorrected: summary.counts.invoices_corrected_in_later_export,
    rowsRejected: summary.counts.rows_rejected,
    failedLoads: summary.loads.filter((l) => l.status === 'failed').length,
    correctedInvoiceId: invoices.find((i) => i.flags.includes('corrected_in_later_export'))?.id ?? null,
  };
}

/** Questions per urgency label, from the groups' scored questions; with `decided`, only the ones still open. */
export function urgencyCounts(groups: DecisionGroup[], decided: Record<string, unknown> = {}): Record<UrgencyLabel, number> {
  const counts: Record<UrgencyLabel, number> = { doNow: 0, next: 0, canWait: 0 };
  for (const group of groups) for (const question of group.questions) if (!(question.decisionId in decided)) counts[question.label] += 1;
  return counts;
}

/** A detail the engine reports on a kind of record, e.g. invoices booked at the previous day's FX rate. */
export interface RecordDetail {
  /** Ends the string key `arrival.records.detail.<key>`. */
  key: 'fx' | 'grossDiffers' | 'matched' | 'unmatched' | 'missingCountry' | 'malformedVat' | 'retried';
  count: number;
}

/** One kind of record that came over, with what happened to it on the way and what is still open. */
export interface RecordRow {
  key: 'salesInvoices' | 'creditNotes' | 'supplierInvoices' | 'customers' | 'suppliers' | 'bank' | 'accounts';
  count: number;
  /** `null` where the engine reports no duplicates for this kind (it reports the invoice export's as one total). */
  duplicates: number | null;
  /** `null` where nothing of this kind can be corrected by a later export. */
  corrected: number | null;
  /** Records of this kind with at least one open question. */
  withQuestions: number;
  details: RecordDetail[];
}

/** The invoice export as a whole: the engine counts rows read, duplicates and rejects over all three kinds. */
export interface InvoiceExport {
  rowsRead: number;
  duplicates: number;
  rejected: number;
  /** Older versions of an invoice that a later export replaced. */
  replacedVersions: number;
}

const nonZero = (details: RecordDetail[]) => details.filter((d) => d.count > 0);

/** Per kind of record, counted from the books; nothing is typed into the code. */
export function recordRows(books: Books, decided: Record<string, unknown> = {}): { invoiceExport: InvoiceExport; rows: RecordRow[] } {
  // A record counts as "with questions" while one of its questions is still open (decision 157).
  const open = (ids: string[] | undefined) => (ids ?? []).some((id) => !(id in decided));
  const { summary, invoices, partners, accounts, bankTransactions, decisions } = books;
  const invoiceRow = (key: RecordRow['key'], list: typeof invoices): RecordRow => ({
    key,
    count: list.length,
    duplicates: null,
    corrected: list.filter((i) => i.flags.includes('corrected_in_later_export')).length,
    withQuestions: list.filter((i) => open(i.decision_ids)).length,
    details: nonZero([
      { key: 'fx', count: list.filter((i) => i.flags.includes('fx_rate_from_previous_business_day')).length },
      { key: 'grossDiffers', count: list.filter((i) => i.flags.includes('gross_differs_from_net_plus_vat')).length },
    ]),
  });
  // A partner has a question when an open decision points at it.
  const askedPartners = new Set(decisions.filter((d) => !(d.id in decided)).flatMap((d) => d.references.map((r) => r.partner).filter((id): id is string => id !== undefined)));
  const partnerRow = (key: RecordRow['key'], type: 'customer' | 'supplier'): RecordRow => {
    const list = partners.filter((p) => p.type === type);
    return {
      key,
      count: list.length,
      duplicates: list.filter((p) => p.flags.includes('possible_duplicate')).length,
      corrected: null,
      withQuestions: list.filter((p) => askedPartners.has(p.id)).length,
      details: nonZero([
        { key: 'missingCountry', count: list.filter((p) => p.flags.includes('missing_country')).length },
        { key: 'malformedVat', count: list.filter((p) => p.flags.includes('malformed_vat_id')).length },
      ]),
    };
  };
  const matched = summary.counts.bank_transactions_matched;
  const loaded = summary.counts.bank_transactions_loaded;
  const retried = summary.loads.filter((l) => l.kind === 'bank_statement' && l.retry_of !== undefined).length;
  return {
    invoiceExport: {
      rowsRead: summary.counts.invoice_rows_read,
      duplicates: summary.counts.duplicate_rows_removed,
      rejected: summary.counts.rows_rejected,
      replacedVersions: invoices.reduce((n, i) => n + Math.max(0, i.history.length - 1), 0),
    },
    rows: [
      invoiceRow('salesInvoices', invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice')),
      invoiceRow('creditNotes', invoices.filter((i) => i.type === 'credit_note')),
      invoiceRow('supplierInvoices', invoices.filter((i) => i.direction === 'payable' && i.type === 'invoice')),
      partnerRow('customers', 'customer'),
      partnerRow('suppliers', 'supplier'),
      {
        key: 'bank',
        count: loaded,
        duplicates: null,
        corrected: null,
        withQuestions: bankTransactions.filter((b) => open(b.decision_ids)).length,
        details: nonZero([
          { key: 'matched', count: matched },
          { key: 'unmatched', count: loaded - matched },
          { key: 'retried', count: retried },
        ]),
      },
      { key: 'accounts', count: accounts.length, duplicates: null, corrected: null, withQuestions: 0, details: [] },
    ],
  };
}

/** One of the old system's own totals, beside the same total over the invoices that came over (decision 157). */
export interface ExportTotal {
  /** `<direction>:<type>:<currency>`, as in the export. */
  key: string;
  direction: 'receivable' | 'payable';
  type: 'invoice' | 'credit_note';
  currency: string;
  /** What the old system reported, in cents of `currency`. */
  reported: number;
  /** The same total over the invoices loaded into the books, in cents of `currency`. */
  loaded: number;
}

/** The export's totals by kind and currency, each checked against the invoices that arrived. */
export function exportTotals(books: Books): ExportTotal[] {
  const loaded = new Map<string, number>();
  for (const invoice of books.invoices) {
    const key = `${invoice.direction}:${invoice.type}:${invoice.original.gross.currency}`;
    loaded.set(key, (loaded.get(key) ?? 0) + toCents(invoice.original.gross.amount));
  }
  return Object.entries(books.summary.totals_by_currency_original).map(([key, value]) => {
    const [direction, type, currency] = key.split(':') as [ExportTotal['direction'], ExportTotal['type'], string];
    return { key, direction, type, currency, reported: toCents(value), loaded: loaded.get(key) ?? 0 };
  });
}

/** The open credit notes the old system leaves out of its receivables: how many, and how much. */
export function openCreditNotes(books: Books): { count: number; cents: number } {
  const open = books.invoices.filter((i) => i.type === 'credit_note' && toCents(i.payment.open.amount) !== 0);
  return { count: open.length, cents: books.openItems.creditNotes };
}
