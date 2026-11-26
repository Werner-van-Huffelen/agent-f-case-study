import { toCents, sumCents } from '../../src/data/money';
import type { Invoice } from '../../src/data/types';

/** Sum of a money field over a list of invoices, in cents. */
export function sumBy<T>(items: T[], pick: (item: T) => string): number {
  return sumCents(items.map((item) => toCents(pick(item))));
}

export const isEur = (invoice: Invoice) => invoice.payment.open.currency === 'EUR';
