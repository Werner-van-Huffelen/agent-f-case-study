// From the parser's typed filter to the typed filter of the screen it belongs on (the Books screens hold
// one each, set from outside through their stores). A part of a sentence the screen has no control for
// is not dropped: it is listed in `skipped`, so the reply can say so.
import type { SelectionTarget } from '../../app/Navigation';
import type { AmountRange, ChipKind, DateRange, InvoiceKind as ViewInvoiceKind, InvoiceStatus, ViewFilter } from '../../domain/views';
import { accountFilter } from '../accounts/filter';
import type { AccountFilter } from '../accounts/filter';
import { bankFilter } from '../bank/filter';
import type { BankFilter } from '../bank/filter';
import { invoiceFilter } from '../books/filter';
import type { InvoiceFilter } from '../books/filter';
import type { InvoiceKind as ScreenInvoiceKind, InvoiceStatusFilter } from '../books/model';
import { selectionTarget } from '../books/shared/selection';
import { INVOICE_KINDS } from '../books/model';
import type { RangeFilter } from '../books/shared/store';
import { customerFilter } from '../customers/filter';
import type { PartnerFilter } from '../customers/filter';
import { supplierFilter } from '../suppliers/filter';
import { vatFilter } from '../vat/filter';
import { safeCents } from './cents';
import type { VatFilter } from '../vat/filter';

/** One figure the screen's footer shows, and the rows behind it. */
export interface ScreenSelection {
  /** The string key of the figure's name, as the screen writes it. */
  labelKey: string;
  target: SelectionTarget;
}

export interface ScreenPlan {
  /** Sets the screen's filter, replacing what it had. Null for a screen with no filter object (the review). */
  apply: (() => void) | null;
  /** The figures under the screen's table, each with its rows: the screen's own count and totals, by its own filter. Empty for the review. */
  selections: ScreenSelection[];
  /** Parts of the sentence the screen has no control for. */
  skipped: ChipKind[];
}

const KINDS: Record<ViewInvoiceKind, ScreenInvoiceKind> = { sales: 'sales', credit_notes: 'credit', supplier: 'supplier' };
const STATUSES: Partial<Record<InvoiceStatus, InvoiceStatusFilter>> = { open: 'open', paid: 'paid', no_payment_found: 'noPayment' };

/** The range the screens share. Amounts are whole cents of the base currency, so "over 100" is at least one cent more. */
function rangeOf(amount: AmountRange | null, dates: DateRange | null, base: string, skipped: ChipKind[]): RangeFilter {
  const range: RangeFilter = {};
  if (amount !== null) {
    if (amount.currency !== null && amount.currency !== base) skipped.push('amount');
    else {
      try {
        if (amount.min !== null) range.amountMin = safeCents(amount.min) + (amount.minInclusive ? 0 : 1);
        if (amount.max !== null) range.amountMax = safeCents(amount.max) - (amount.maxInclusive ? 0 : 1);
      } catch (error) {
        // An amount too large for integer cents is never filtered on; the reply says the sentence wasn't understood.
        if (!(error instanceof RangeError)) throw error;
        delete range.amountMin;
        delete range.amountMax;
        skipped.push('amount');
      }
    }
  }
  if (dates !== null) {
    if (dates.from !== null) range.dateFrom = dates.from;
    if (dates.to !== null) range.dateTo = dates.to;
  }
  return range;
}

const ids = (list: string[]): { partnerIds?: string[] } => (list.length > 0 ? { partnerIds: [...list] } : {});
const text = (value: string | null): { text?: string } => (value === null || value.trim() === '' ? {} : { text: value });

export function planScreen(filter: ViewFilter, base: string): ScreenPlan {
  const skipped: ChipKind[] = [];
  switch (filter.target) {
    case 'invoices': {
      if (filter.kinds.length > 1) skipped.push('kind');
      const only = filter.status.length === 1 ? STATUSES[filter.status[0]] : undefined;
      if (filter.status.length > 1 || (filter.status.length === 1 && only === undefined)) skipped.push('status');
      if (filter.accounts.length > 0) skipped.push('account');
      if (filter.decidedBy.length > 0) skipped.push('decidedBy');
      const next: InvoiceFilter = {
        ...(filter.kinds.length === 1 ? { kind: KINDS[filter.kinds[0]] } : {}),
        status: only ?? 'all',
        ...ids(filter.partnerIds),
        ...rangeOf(filter.amount, filter.dates, base, skipped),
        ...text(filter.text),
      };
      const kinds = next.kind ? [next.kind] : INVOICE_KINDS;
      const labels = { sales: 'books.invoices.total.sales', credit: 'books.invoices.total.credit', supplier: 'books.invoices.total.supplier' } as const;
      return {
        apply: () => invoiceFilter.set(() => next),
        selections: kinds.map((kind) => ({ labelKey: labels[kind], target: selectionTarget('invoices', { ...next, kind }) as SelectionTarget })),
        skipped,
      };
    }
    case 'bank_transactions': {
      const only = filter.status.length === 1 && filter.status[0] !== 'waiting_on_question' ? filter.status[0] : undefined;
      if (filter.status.length > 1 || (filter.status.length === 1 && only === undefined)) skipped.push('status');
      if (filter.decidedBy.length > 0) skipped.push('decidedBy');
      const next: BankFilter = { status: only ?? 'all', ...ids(filter.partnerIds), ...rangeOf(filter.amount, filter.dates, base, skipped), ...text(filter.text) };
      return { apply: () => bankFilter.set(() => next), selections: [{ labelKey: 'books.bank.total', target: selectionTarget('bank', next) as SelectionTarget }], skipped };
    }
    case 'accounts': {
      const next: AccountFilter = { ...(filter.accounts.length > 0 ? { accountIds: [...filter.accounts] } : {}), ...rangeOf(filter.amount, null, base, skipped), ...text(filter.text) };
      return {
        apply: () => accountFilter.set(() => next),
        selections: [
          { labelKey: 'books.accounts.total.debit', target: selectionTarget('accounts', next, 'debit') as SelectionTarget },
          { labelKey: 'books.accounts.total.credit', target: selectionTarget('accounts', next, 'credit') as SelectionTarget },
        ],
        skipped,
      };
    }
    case 'customers':
    case 'suppliers': {
      const next: PartnerFilter = { status: 'all', ...ids(filter.partnerIds), ...text(filter.text) };
      const store = filter.target === 'customers' ? customerFilter : supplierFilter;
      const target = selectionTarget(filter.target, next) as SelectionTarget;
      return { apply: () => store.set(() => next), selections: [{ labelKey: filter.target === 'customers' ? 'books.customers.total' : 'books.suppliers.total', target }], skipped };
    }
    case 'vat': {
      if (filter.text !== null) skipped.push('text');
      const direction = filter.kinds.length === 1 ? (filter.kinds[0] === 'sales' ? ('output' as const) : ('input' as const)) : undefined;
      const next: VatFilter = { ...(direction ? { direction } : {}), ...ids(filter.partnerIds), ...rangeOf(filter.amount, filter.dates, base, skipped) };
      const sides = direction ? [direction] : (['output', 'input'] as const);
      return {
        apply: () => vatFilter.set(() => next),
        selections: sides.map((side) => ({ labelKey: `books.vat.total.${side}`, target: selectionTarget('vat', next, side) as SelectionTarget })),
        skipped,
      };
    }
    case 'questions':
      // The review lists questions in groups and has no filter to set; the reply says so.
      return { apply: null, selections: [], skipped };
  }
}
