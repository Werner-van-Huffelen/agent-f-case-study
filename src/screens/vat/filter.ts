import { sumCents, toCents } from '../../data/money';
import { postingRole } from '../../domain';
import type { Books } from '../../domain';
import type { Invoice } from '../../data/types';
import { createFilterStore, inDates, inIds, inRange } from '../books/shared/store';
import type { RangeFilter } from '../books/shared/store';

/** Output VAT is charged on sales, input VAT is paid on purchases. */
export type VatDirection = 'output' | 'input';
export const VAT_DIRECTIONS: readonly VatDirection[] = ['output', 'input'];

/**
 * Everything the VAT screen can be filtered by, as one object, set by its controls and chips and from outside
 * through `vatFilter`. Amounts are integer cents of a line's VAT (without the sign), dates are ISO days of the
 * invoices that are counted, so a range gives the VAT of that period.
 */
export interface VatFilter extends RangeFilter {
  /** Missing means both. */
  direction?: VatDirection;
  /** VAT rates in percent, for example 19; empty or missing means all. */
  rates?: number[];
  /** Several partners at once; empty or missing means any. */
  partnerIds?: string[];
}

export const INITIAL_VAT_FILTER: VatFilter = {};
export const vatFilter = createFilterStore<VatFilter>(INITIAL_VAT_FILTER);

export const hasVatFilters = (filter: VatFilter): boolean =>
  filter.direction !== undefined ||
  (filter.rates?.length ?? 0) > 0 ||
  (filter.partnerIds?.length ?? 0) > 0 ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined;

export interface VatLine {
  key: string;
  direction: VatDirection;
  /** The month, `2026-03`. */
  period: string;
  /** The rate in percent. */
  rate: number;
  /** The VAT booked on these invoices, in cents of the base currency; credit notes take it off. */
  vat: number;
  invoices: number;
  /** The account the VAT was booked on; null for a rate with no VAT (0 %). */
  account: string | null;
  /** An invoice in this line sits behind a tax question that is still open. */
  provisional: boolean;
}

/** Output and input VAT from the postings, one line per direction, month and rate. */
export function vatLines(books: Books, filter: VatFilter, taxInvoiceIds: ReadonlySet<string>): VatLine[] {
  const lines = new Map<string, VatLine & { amounts: number[]; accounts: Map<string, number> }>();
  for (const invoice of books.invoices) {
    const direction: VatDirection = invoice.direction === 'receivable' ? 'output' : 'input';
    const rate = invoice.original.vat_rate_percent;
    if (filter.direction !== undefined && filter.direction !== direction) continue;
    if ((filter.rates?.length ?? 0) > 0 && !filter.rates!.includes(rate)) continue;
    if (!inIds(invoice.partner_id, filter.partnerIds)) continue;
    if (!inDates(invoice.date, filter.dateFrom, filter.dateTo)) continue;
    const period = invoice.date.slice(0, 7);
    const key = `${direction}|${period}|${rate}`;
    const line = lines.get(key) ?? { key, direction, period, rate, vat: 0, invoices: 0, account: null, provisional: false, amounts: [], accounts: new Map<string, number>() };
    lines.set(key, line);
    line.invoices += 1;
    if (taxInvoiceIds.has(invoice.id)) line.provisional = true;
    for (const posting of invoice.postings) {
      if (postingRole(invoice, posting) !== 'vat') continue;
      const net = direction === 'output' ? toCents(posting.credit) - toCents(posting.debit) : toCents(posting.debit) - toCents(posting.credit);
      line.amounts.push(net);
      line.accounts.set(posting.account, (line.accounts.get(posting.account) ?? 0) + 1);
    }
  }
  return [...lines.values()]
    .map(({ amounts, accounts, ...line }) => ({
      ...line,
      vat: sumCents(amounts),
      account: [...accounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    }))
    .filter((line) => inRange(Math.abs(line.vat), filter.amountMin, filter.amountMax))
    .sort((a, b) => (a.period < b.period ? -1 : a.period > b.period ? 1 : a.direction === b.direction ? b.rate - a.rate : a.direction === 'output' ? -1 : 1));
}

/** What a set of lines adds up to, per direction. */
export function vatTotals(lines: VatLine[]): { output: number; input: number; provisional: boolean } {
  return {
    output: sumCents(lines.filter((line) => line.direction === 'output').map((line) => line.vat)),
    input: sumCents(lines.filter((line) => line.direction === 'input').map((line) => line.vat)),
    provisional: lines.some((line) => line.provisional),
  };
}

/** The VAT postings of one invoice, as the amounts they add to VAT owed (output) or VAT to take off (input), with the account. */
function invoiceVatPostings(invoice: Invoice): { cents: number; account: string }[] {
  const output = invoice.direction === 'receivable';
  return invoice.postings
    .filter((posting) => postingRole(invoice, posting) === 'vat')
    .map((posting) => ({ cents: output ? toCents(posting.credit) - toCents(posting.debit) : toCents(posting.debit) - toCents(posting.credit), account: posting.account }));
}

/** The VAT of one invoice. */
export const invoiceVat = (invoice: Invoice): number => sumCents(invoiceVatPostings(invoice).map((entry) => entry.cents));

export interface VatInvoice {
  invoice: Invoice;
  direction: VatDirection;
  vat: number;
}

/** The invoices behind the lines a filter leaves, so the VAT of the lines is the sum of these. `only` keeps one direction. */
export function vatInvoices(books: Books, filter: VatFilter, only?: VatDirection): VatInvoice[] {
  const kept = new Set(vatLines(books, filter, new Set()).map((line) => line.key));
  const rows: VatInvoice[] = [];
  for (const invoice of books.invoices) {
    const direction: VatDirection = invoice.direction === 'receivable' ? 'output' : 'input';
    if (only !== undefined && only !== direction) continue;
    if (kept.has(`${direction}|${invoice.date.slice(0, 7)}|${invoice.original.vat_rate_percent}`) && vatInvoiceMatches(invoice, filter)) {
      rows.push({ invoice, direction, vat: invoiceVat(invoice) });
    }
  }
  return rows;
}

function vatInvoiceMatches(invoice: Invoice, filter: VatFilter): boolean {
  const direction: VatDirection = invoice.direction === 'receivable' ? 'output' : 'input';
  return (
    (filter.direction === undefined || filter.direction === direction) &&
    ((filter.rates?.length ?? 0) === 0 || filter.rates!.includes(invoice.original.vat_rate_percent)) &&
    inIds(invoice.partner_id, filter.partnerIds) &&
    inDates(invoice.date, filter.dateFrom, filter.dateTo)
  );
}

/** The filter that leaves exactly one line of the table: its direction, month and rate, within what the filter already had. */
export function lineFilter(filter: VatFilter, line: Pick<VatLine, 'direction' | 'period' | 'rate'>): VatFilter {
  const monthStart = `${line.period}-01`;
  const monthEnd = `${line.period}-31`;
  return {
    ...filter,
    amountMin: undefined,
    amountMax: undefined,
    direction: line.direction,
    rates: [line.rate],
    dateFrom: filter.dateFrom !== undefined && filter.dateFrom > monthStart ? filter.dateFrom : monthStart,
    dateTo: filter.dateTo !== undefined && filter.dateTo < monthEnd ? filter.dateTo : monthEnd,
  };
}
