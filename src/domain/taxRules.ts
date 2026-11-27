// The VAT rules the review's explanations rest on, and nothing else: which countries are in the EU, which
// country a VAT id belongs to, and which rule a sale falls under for a partner's country. No text, and no
// look-ups: whether a VAT id is registered is for the EU's VIES service, which the prototype doesn't call.
import { domesticCountries, type Books } from './books';
import { normalizeVatId } from './guide/input';

/** The EU member states, by ISO country code. */
export const EU_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
];

export const isEuCountry = (code: string | null): boolean => code !== null && EU_COUNTRIES.includes(code.toUpperCase());

/**
 * The country a VAT id says it is from: its two-letter prefix (EL is Greece). Null when the id has no
 * country prefix, such as a placeholder ("n/a") or an empty field.
 */
export function vatIdCountry(vatId: string): string | null {
  const prefix = vatIdPrefix(vatId);
  return prefix === 'EL' ? 'GR' : prefix;
}

/** The two letters at the start of a VAT id as they are written, or null when it has none. */
export function vatIdPrefix(vatId: string): string | null {
  const id = normalizeVatId(vatId);
  const prefix = /^([A-Z]{2})/.exec(id)?.[1];
  if (prefix === undefined) return null;
  // A digit after the letters, or a long id that starts with an EU prefix (Spanish and French ids may have a letter next).
  const known = prefix === 'EL' || EU_COUNTRIES.includes(prefix);
  return /^\d/.test(id.slice(2)) || (known && id.length >= 8) ? prefix : null;
}

/**
 * The rule a sale to a country falls under, from the company's own country in the books:
 * - `domestic`: the same country as the company; the VAT stays;
 * - `intraCommunity`: another EU country; 0 % only for a business customer with a valid VAT id from that country, otherwise the VAT stays;
 * - `export`: outside the EU; 0 % with proof of export.
 */
export type SupplyRule = 'domestic' | 'intraCommunity' | 'export';

export function supplyRule(books: Books, country: string): SupplyRule {
  const code = country.toUpperCase();
  if (domesticCountries(books).has(code)) return 'domestic';
  return isEuCountry(code) ? 'intraCommunity' : 'export';
}
