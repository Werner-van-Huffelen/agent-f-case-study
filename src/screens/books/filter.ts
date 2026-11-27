import { toCents } from '../../data/money';
import type { Invoice } from '../../data/types';
import { createFilterStore, inDates, inIds, inRange } from './shared/store';
import type { RangeFilter } from './shared/store';
import { kindOf, matchesStatus } from './model';
import type { InvoiceKind, InvoiceStatusFilter } from './model';

/**
 * Everything the Invoices screen can be filtered by, as one object. The screen's controls and chips
 * write it, and so can anything else (a link, the sentence parser of the chat overlay) through `invoiceFilter`.
 * Amounts are integer cents of the booked gross, dates are ISO days of the invoice date.
 */
export interface InvoiceFilter extends RangeFilter {
  kind?: InvoiceKind;
  status?: InvoiceStatusFilter;
  /** Several partners at once; empty or missing means any. */
  partnerIds?: string[];
  /** Matches the invoice number or the partner's name. */
  text?: string;
}

/** Where the screen starts: the sales invoices that still have something open, the figure the home shows. */
export const INITIAL_INVOICE_FILTER: InvoiceFilter = { kind: 'sales', status: 'open' };

export const invoiceFilter = createFilterStore<InvoiceFilter>(INITIAL_INVOICE_FILTER);

/** A filter with only the kind and status the controls show, for "clear filters". */
export const clearedInvoiceFilter = (filter: InvoiceFilter): InvoiceFilter => ({ kind: filter.kind ?? 'sales', status: 'all' });

export const hasInvoiceFilters = (filter: InvoiceFilter): boolean =>
  (filter.status ?? 'all') !== 'all' ||
  (filter.text ?? '').trim() !== '' ||
  (filter.partnerIds?.length ?? 0) > 0 ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined;

/** The invoices a filter lets through. Without a kind, every kind. */
export function applyInvoiceFilter(invoices: Invoice[], filter: InvoiceFilter): Invoice[] {
  const query = (filter.text ?? '').trim().toLowerCase();
  const status = filter.status ?? 'all';
  return invoices.filter(
    (invoice) =>
      (filter.kind === undefined || kindOf(invoice) === filter.kind) &&
      matchesStatus(invoice, status) &&
      inIds(invoice.partner_id, filter.partnerIds) &&
      inDates(invoice.date, filter.dateFrom, filter.dateTo) &&
      inRange(Math.abs(toCents(invoice.booked.gross.amount)), filter.amountMin, filter.amountMax) &&
      (query === '' || invoice.id.toLowerCase().includes(query) || invoice.partner_name.toLowerCase().includes(query)),
  );
}

/** Whether the footer total is the home's figure for this kind, so it can open that figure's lineage. */
export const isWholeTotal = (filter: InvoiceFilter): boolean =>
  filter.kind !== undefined &&
  (filter.text ?? '').trim() === '' &&
  (filter.status === undefined || filter.status === 'all' || filter.status === 'open') &&
  (filter.partnerIds?.length ?? 0) === 0 &&
  filter.amountMin === undefined &&
  filter.amountMax === undefined &&
  filter.dateFrom === undefined &&
  filter.dateTo === undefined;
