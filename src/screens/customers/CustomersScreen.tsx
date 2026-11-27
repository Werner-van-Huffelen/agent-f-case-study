import { CUSTOMERS, PartnersScreen } from './PartnersScreen';
import { customerFilter } from './filter';

/** Customers (F6): who owes you what, with the details masked. */
export function CustomersScreen() {
  return <PartnersScreen kind={CUSTOMERS} store={customerFilter} />;
}
