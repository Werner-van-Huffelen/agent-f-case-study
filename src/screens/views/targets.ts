import type { View } from '../../app';
import type { ViewTarget } from '../../domain/views';

/** The screen each kind of view lives on. The review (`decisions`) has no filters of its own yet. */
export const VIEW_OF_TARGET: Record<ViewTarget, View> = {
  invoices: 'books',
  bank_transactions: 'bank',
  accounts: 'accounts',
  customers: 'customers',
  suppliers: 'suppliers',
  vat: 'vat',
  questions: 'decisions',
};

/** What a sentence typed on this screen is about when it names nothing else; none for the screens that list no records. */
export function targetOfView(view: View): ViewTarget | undefined {
  return (Object.keys(VIEW_OF_TARGET) as ViewTarget[]).find((target) => VIEW_OF_TARGET[target] === view);
}
