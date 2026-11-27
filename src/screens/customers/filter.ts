import type { Partner } from '../../data/types';
import { openItemsOf } from '../../domain';
import type { Books } from '../../domain';
import { createFilterStore, inDates, inIds, inRange } from '../books/shared/store';
import type { RangeFilter } from '../books/shared/store';

export type PartnerStatusFilter = 'all' | 'open' | 'question';
export const PARTNER_STATUS_FILTERS: readonly PartnerStatusFilter[] = ['all', 'open', 'question'];

/**
 * Everything the Customers and Suppliers screens can be filtered by, as one object each, set by their controls
 * and chips and from outside through `customerFilter` and `supplierFilter`. Amounts are integer cents of what
 * a partner still has open; a date range narrows the invoices that are counted to those of the period.
 */
export interface PartnerFilter extends RangeFilter {
  /** `open` has something open, `question` has a question for you. */
  status?: PartnerStatusFilter;
  /** Several partners at once; empty or missing means any. */
  partnerIds?: string[];
  /** Country codes; empty or missing means any. */
  countries?: string[];
  /** Matches the partner's name or id. Never an e-mail address or an IBAN. */
  text?: string;
}

export const customerFilter = createFilterStore<PartnerFilter>({ status: 'all' });

export const clearedPartnerFilter = (): PartnerFilter => ({ status: 'all' });

export const hasPartnerFilters = (filter: PartnerFilter): boolean =>
  (filter.status ?? 'all') !== 'all' ||
  (filter.text ?? '').trim() !== '' ||
  (filter.partnerIds?.length ?? 0) > 0 ||
  (filter.countries?.length ?? 0) > 0 ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined;

export type VatIdStatus = 'recorded' | 'looksWrong' | 'missing';

export const vatIdStatus = (partner: Partner): VatIdStatus => (partner.vat_id.trim() === '' ? 'missing' : partner.flags.includes('malformed_vat_id') ? 'looksWrong' : 'recorded');

export interface PartnerRow {
  id: string;
  name: string;
  /** `null` when the engine doesn't know it: shown as unknown, never guessed. */
  country: string | null;
  vatId: VatIdStatus;
  /** What the partner has open, in the base currency; for a customer the receivables, for a supplier the payables. */
  open: number;
  invoices: number;
  /** The decision group of the first question about this partner that is still open. */
  groupId: string | null;
  /** Contact and bank details: only for the screen to mask, never searched. */
  email: string;
  iban: string;
}

/** One row per partner of the type, with what is open from the invoices of the period. */
export function partnerRows(books: Books, type: Partner['type'], groupOfPartner: ReadonlyMap<string, string>, range: Pick<RangeFilter, 'dateFrom' | 'dateTo'> = {}): PartnerRow[] {
  return books.partners
    .filter((partner) => partner.type === type)
    .map((partner) => {
      const invoices = (books.invoicesByPartner.get(partner.id) ?? []).filter((invoice) => inDates(invoice.date, range.dateFrom, range.dateTo));
      const items = openItemsOf(invoices, books.baseCurrency);
      return {
        id: partner.id,
        name: partner.name,
        country: partner.country,
        vatId: vatIdStatus(partner),
        open: type === 'customer' ? items.receivables : items.payables,
        invoices: invoices.length,
        groupId: groupOfPartner.get(partner.id) ?? null,
        email: partner.email,
        iban: partner.iban,
      };
    })
    .sort((a, b) => b.open - a.open || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function applyPartnerFilter(rows: PartnerRow[], filter: PartnerFilter): PartnerRow[] {
  const query = (filter.text ?? '').trim().toLowerCase();
  const status = filter.status ?? 'all';
  const countries = filter.countries ?? [];
  return rows.filter(
    (row) =>
      (status !== 'open' || row.open > 0) &&
      (status !== 'question' || row.groupId !== null) &&
      inIds(row.id, filter.partnerIds) &&
      (countries.length === 0 || (row.country !== null && countries.includes(row.country))) &&
      inRange(row.open, filter.amountMin, filter.amountMax) &&
      (query === '' || row.name.toLowerCase().includes(query) || row.id.toLowerCase().includes(query)),
  );
}

/** Whether the footer total is the home's figure, so it can open that figure's lineage. */
export const isWholePartnerTotal = (filter: PartnerFilter): boolean =>
  (filter.text ?? '').trim() === '' &&
  (filter.status === undefined || filter.status === 'all' || filter.status === 'open') &&
  (filter.partnerIds?.length ?? 0) === 0 &&
  (filter.countries?.length ?? 0) === 0 &&
  filter.amountMin === undefined &&
  filter.amountMax === undefined &&
  filter.dateFrom === undefined &&
  filter.dateTo === undefined;
