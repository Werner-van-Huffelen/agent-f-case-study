import { createFilterStore } from '../books/shared/store';
import type { PartnerFilter } from '../customers/filter';

export type { PartnerFilter } from '../customers/filter';

/** The Suppliers screen's filter, the same typed object as the customers', held here so it can be set from outside. */
export const supplierFilter = createFilterStore<PartnerFilter>({ status: 'all' });
