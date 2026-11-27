import { toCents, sumCents } from '../../data/money';
import type { Invoice } from '../../data/types';
import { openItemsKey } from '../../domain';
import type { LineageTotalId, OpenItems } from '../../domain';

/** The three kinds of invoice, as tabs. */
export type InvoiceKind = 'sales' | 'credit' | 'supplier';
export const INVOICE_KINDS: readonly InvoiceKind[] = ['sales', 'credit', 'supplier'];

/** `open` has an amount left, `noPayment` is the engine's "overdue" in our words, `paid` has nothing left. */
export type InvoiceStatusFilter = 'all' | 'open' | 'noPayment' | 'paid';
export const INVOICE_STATUS_FILTERS: readonly InvoiceStatusFilter[] = ['all', 'open', 'noPayment', 'paid'];

/** What one row says about its payment. The engine's `overdue` is never shown: no payment found is not the same. */
export type InvoiceStatus = 'paid' | 'overpaid' | 'partly' | 'open' | 'noPayment';

export const kindOf = (invoice: Invoice): InvoiceKind => (invoice.direction === 'payable' ? 'supplier' : invoice.type === 'credit_note' ? 'credit' : 'sales');

export function statusOf(invoice: Invoice): InvoiceStatus {
  switch (invoice.payment.status) {
    case 'paid':
      return 'paid';
    case 'overpaid':
      return 'overpaid';
    case 'partially_paid':
      return 'partly';
    case 'overdue':
      return 'noPayment';
    default:
      return 'open';
  }
}

export const openCents = (invoice: Invoice): number => toCents(invoice.payment.open.amount);

export function matchesStatus(invoice: Invoice, filter: InvoiceStatusFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'open':
      return openCents(invoice) > 0;
    case 'noPayment':
      return statusOf(invoice) === 'noPayment';
    case 'paid':
      return openCents(invoice) === 0;
  }
}

/** Newest first; the number breaks a tie, so the order never changes between renders. */
export function sortInvoices(invoices: Invoice[]): Invoice[] {
  return [...invoices].sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? 1 : -1));
}

export interface InvoiceTotals {
  count: number;
  /** What is still open, in the base currency only, as the summary reports it. */
  open: number;
  /** Rows whose open amount is in another currency and so is not in `open`. */
  otherCurrency: number;
}

export function totalsOf(invoices: Invoice[], baseCurrency: string): InvoiceTotals {
  const base = invoices.filter((invoice) => invoice.payment.open.currency === baseCurrency);
  return { count: invoices.length, open: sumCents(base.map(openCents)), otherCurrency: invoices.length - base.length };
}

/** The open total of the books that a kind of invoice adds up to, which its footer total opens. */
export const TOTAL_OF_KIND: Record<InvoiceKind, LineageTotalId> = { sales: 'openReceivables', credit: 'openCreditNotes', supplier: 'openPayables' };
export const OPEN_ITEMS_OF_KIND: Record<InvoiceKind, keyof OpenItems> = { sales: 'receivables', credit: 'creditNotes', supplier: 'payables' };


export { openItemsKey };
