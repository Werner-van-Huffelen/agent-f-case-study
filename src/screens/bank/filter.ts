import { toCents } from '../../data/money';
import type { BankTransaction } from '../../data/types';
import type { Books } from '../../domain';
import { createFilterStore, inDates, inIds, inRange } from '../books/shared/store';
import type { RangeFilter } from '../books/shared/store';

export type BankStatusFilter = 'all' | 'matched' | 'unmatched';
export const BANK_STATUS_FILTERS: readonly BankStatusFilter[] = ['all', 'matched', 'unmatched'];

/**
 * Everything the Bank screen can be filtered by, as one object, set by its controls and chips and from
 * outside through `bankFilter`. Amounts are integer cents of the payment (money in or out, without the sign),
 * dates are ISO booking days, partners are those of the invoices a payment is matched to.
 */
export interface BankFilter extends RangeFilter {
  status?: BankStatusFilter;
  partnerIds?: string[];
  /** Matches the payment's id and its invoices; for a role that may see bank details also the counterparty and the reference. */
  text?: string;
}

export const INITIAL_BANK_FILTER: BankFilter = { status: 'all' };
export const bankFilter = createFilterStore<BankFilter>(INITIAL_BANK_FILTER);

export const clearedBankFilter = (): BankFilter => ({ status: 'all' });

export const hasBankFilters = (filter: BankFilter): boolean =>
  (filter.status ?? 'all') !== 'all' ||
  (filter.text ?? '').trim() !== '' ||
  (filter.partnerIds?.length ?? 0) > 0 ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined;

/** A payment the engine matched to invoices, or booked as a bank fee. */
export const isMatched = (transaction: BankTransaction): boolean => transaction.match !== null;

export function applyBankFilter(books: Books, filter: BankFilter, seeBankDetails: boolean): BankTransaction[] {
  const query = (filter.text ?? '').trim().toLowerCase();
  const status = filter.status ?? 'all';
  const partners = filter.partnerIds ?? [];
  return books.bankTransactions.filter((transaction) => {
    const matched = isMatched(transaction);
    if (status === 'matched' && !matched) return false;
    if (status === 'unmatched' && matched) return false;
    if (!inDates(transaction.booking_date, filter.dateFrom, filter.dateTo)) return false;
    if (!inRange(Math.abs(toCents(transaction.amount.amount)), filter.amountMin, filter.amountMax)) return false;
    const invoiceIds = transaction.match?.invoices ?? [];
    if (partners.length > 0 && !invoiceIds.some((id) => inIds(books.invoiceById.get(id)?.partner_id ?? '', partners))) return false;
    if (query === '') return true;
    const haystack = [transaction.id, ...invoiceIds, ...(seeBankDetails ? [transaction.counterparty_name, transaction.reference] : [])];
    return haystack.some((text) => text.toLowerCase().includes(query));
  });
}

/** Newest first; the id breaks a tie. */
export function sortTransactions(transactions: BankTransaction[]): BankTransaction[] {
  return [...transactions].sort((a, b) =>
    a.booking_date === b.booking_date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.booking_date < b.booking_date ? 1 : -1,
  );
}
