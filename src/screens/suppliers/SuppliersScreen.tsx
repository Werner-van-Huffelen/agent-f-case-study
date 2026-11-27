import { PartnersScreen, SUPPLIERS } from '../customers/PartnersScreen';
import { supplierFilter } from './filter';

/** Suppliers (F6): whom you owe what, with the details masked. */
export function SuppliersScreen() {
  return <PartnersScreen kind={SUPPLIERS} store={supplierFilter} />;
}
