import { sumCents, toCents } from '../../data/money';
import { postingRole } from '../../domain';
import type { Books } from '../../domain';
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
