import { sumCents, toCents } from '../../data/money';
import type { Account } from '../../data/types';
import type { Books } from '../../domain';
import { createFilterStore, inDates, inIds, inRange } from '../books/shared/store';
import type { RangeFilter } from '../books/shared/store';

export type AccountType = Account['type'];
export const ACCOUNT_TYPES: readonly AccountType[] = ['asset', 'liability', 'revenue', 'expense'];

/**
 * Everything the Accounts screen can be filtered by, as one object, set by its controls and chips and from
 * outside through `accountFilter`. Amounts are integer cents of an account's balance (without the sign).
 * A date range narrows the postings that are added up, so the balances are those of the period.
 */
export interface AccountFilter extends RangeFilter {
  /** One or several kinds of account; empty or missing means all. */
  types?: AccountType[];
  accountIds?: string[];
  /** Matches the account number or its name. */
  text?: string;
}

export const INITIAL_ACCOUNT_FILTER: AccountFilter = {};
export const accountFilter = createFilterStore<AccountFilter>(INITIAL_ACCOUNT_FILTER);

export const hasAccountFilters = (filter: AccountFilter): boolean =>
  (filter.types?.length ?? 0) > 0 ||
  (filter.accountIds?.length ?? 0) > 0 ||
  (filter.text ?? '').trim() !== '' ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined;

export interface AccountRow {
  account: string;
  name: string;
  type: AccountType;
  /** All in cents of the base currency. */
  debit: number;
  credit: number;
  balance: number;
}

/** Every account of the chart with what the postings add up to, in the order of the chart. */
export function accountRows(books: Books, range: Pick<RangeFilter, 'dateFrom' | 'dateTo'> = {}): AccountRow[] {
  const debit = new Map<string, number[]>();
  const credit = new Map<string, number[]>();
  for (const invoice of books.invoices) {
    if (!inDates(invoice.date, range.dateFrom, range.dateTo)) continue;
    for (const posting of invoice.postings) {
      (debit.get(posting.account) ?? debit.set(posting.account, []).get(posting.account)!).push(toCents(posting.debit));
      (credit.get(posting.account) ?? credit.set(posting.account, []).get(posting.account)!).push(toCents(posting.credit));
    }
  }
  return books.accounts
    .map((account) => {
      const d = sumCents(debit.get(account.account) ?? []);
      const c = sumCents(credit.get(account.account) ?? []);
      return { account: account.account, name: account.name, type: account.type, debit: d, credit: c, balance: d - c };
    })
    .sort((a, b) => (a.account < b.account ? -1 : a.account > b.account ? 1 : 0));
}

export function applyAccountFilter(rows: AccountRow[], filter: AccountFilter): AccountRow[] {
  const query = (filter.text ?? '').trim().toLowerCase();
  const types = filter.types ?? [];
  return rows.filter(
    (row) =>
      (types.length === 0 || types.includes(row.type)) &&
      inIds(row.account, filter.accountIds) &&
      inRange(Math.abs(row.balance), filter.amountMin, filter.amountMax) &&
      (query === '' || row.account.toLowerCase().includes(query) || row.name.toLowerCase().includes(query)),
  );
}

/** Whether the footer totals are the two sides of the whole books, so they can open that lineage. */
export const isWholeBooks = (filter: AccountFilter): boolean => !hasAccountFilters(filter);
