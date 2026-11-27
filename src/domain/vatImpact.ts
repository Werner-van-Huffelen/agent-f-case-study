// What a decision does to VAT, read from its effect (`decisionEffect`) and never from ids: the VAT amount
// moves, or the VAT treatment does (country, VAT id, place of supply, rate, input VAT deductibility).
// Used by the tax advisor's record to list the decisions that change VAT.
import { postingRole, type Books } from './books';
import type { OptionEffect } from './effect';

export type VatImpact =
  /** a VAT account moves */
  | 'amount'
  /** no VAT figure is derived, but the treatment depends on the answer */
  | 'treatment';

/** The effect's unknowns that are about VAT: the data can't say how the VAT treatment ends up. */
const VAT_UNKNOWN_KEYS: readonly string[] = ['effect.unknown.vatTreatment', 'effect.unknown.vatIdValidation'];

/**
 * The effects that set a VAT input of a partner: its country (which fixes the place of supply) or its VAT
 * id (which decides zero rating and reverse charge). They count even when the invoices keep their VAT,
 * because the treatment is then confirmed rather than left open.
 */
const VAT_INPUT_SUMMARY_KEYS: readonly string[] = ['effect.missingCountry.domestic', 'effect.missingCountry.other', 'effect.malformedVatId.enter'];

const vatAccounts = new WeakMap<Books, Set<string>>();

/** The accounts the books post VAT to. */
function vatAccountsOf(books: Books): Set<string> {
  let accounts = vatAccounts.get(books);
  if (!accounts) {
    accounts = new Set();
    for (const invoice of books.invoices) {
      for (const posting of invoice.postings) if (postingRole(invoice, posting) === 'vat') accounts.add(posting.account);
    }
    vatAccounts.set(books, accounts);
  }
  return accounts;
}

/** Whether the effect changes a VAT amount or the VAT treatment, and which of the two; null when it does neither. */
export function vatImpact(books: Books, effect: OptionEffect): VatImpact | null {
  const accounts = vatAccountsOf(books);
  if (effect.totals.some((total) => total.key === 'accountBalance' && total.account !== undefined && accounts.has(total.account) && total.after.cents !== total.before.cents)) return 'amount';
  if (effect.unknownKeys.some((key) => VAT_UNKNOWN_KEYS.includes(key))) return 'treatment';
  if (VAT_INPUT_SUMMARY_KEYS.includes(effect.summaryKey)) return 'treatment';
  return null;
}
