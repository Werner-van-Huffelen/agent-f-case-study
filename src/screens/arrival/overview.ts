import type { Books, DecisionGroup, UrgencyLabel } from '../../domain';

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

/** Open questions per urgency label, from the groups' scored questions. */
export function urgencyCounts(groups: DecisionGroup[]): Record<UrgencyLabel, number> {
  const counts: Record<UrgencyLabel, number> = { doNow: 0, next: 0, canWait: 0 };
  for (const group of groups) for (const question of group.questions) counts[question.label] += 1;
  return counts;
}
