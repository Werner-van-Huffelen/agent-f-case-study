// Answers that need more than a click (Q7): an option that asks for a value (a VAT id, a country) or
// for an e-mail to the customer. Pure and without text: results carry string keys and values.
// Nothing here looks anything up: the format check is the only check there is (no VIES call).

/** What an option needs before it can be confirmed. */
export type OptionInput = { kind: 'vatId' } | { kind: 'country' } | { kind: 'email' };

/** The input an option of a decision type needs, or null when a click is enough. */
export function optionInput(decisionType: string, optionId: string): OptionInput | null {
  if (decisionType === 'malformed_vat_id' && optionId === 'enter') return { kind: 'vatId' };
  if (decisionType === 'malformed_vat_id' && optionId === 'ask_customer') return { kind: 'email' };
  if (decisionType === 'missing_country' && optionId === 'other') return { kind: 'country' };
  return null;
}

// ---- VAT id formats -----------------------------------------------------------------------------

interface VatFormat {
  /** The part after the country prefix. */
  pattern: RegExp;
  /** For ids that are digits only: how many. */
  digits?: number;
  /** The prefix the id carries when it differs from the country code (Greece). */
  prefix?: string;
}

/** The VAT id formats of the EU countries (the part after the prefix). */
const VAT_FORMATS: Record<string, VatFormat> = {
  AT: { pattern: /^U\d{8}$/ },
  BE: { pattern: /^[01]\d{9}$/ },
  BG: { pattern: /^\d{9,10}$/ },
  CY: { pattern: /^\d{8}[A-Z]$/ },
  CZ: { pattern: /^\d{8,10}$/ },
  DE: { pattern: /^\d{9}$/, digits: 9 },
  DK: { pattern: /^\d{8}$/, digits: 8 },
  EE: { pattern: /^\d{9}$/, digits: 9 },
  GR: { pattern: /^\d{9}$/, digits: 9, prefix: 'EL' },
  ES: { pattern: /^[A-Z0-9]\d{7}[A-Z0-9]$/ },
  FI: { pattern: /^\d{8}$/, digits: 8 },
  FR: { pattern: /^[A-Z0-9]{2}\d{9}$/ },
  HR: { pattern: /^\d{11}$/, digits: 11 },
  HU: { pattern: /^\d{8}$/, digits: 8 },
  IE: { pattern: /^(\d{7}[A-Z]{1,2}|\d[A-Z+*]\d{5}[A-Z])$/ },
  IT: { pattern: /^\d{11}$/, digits: 11 },
  LT: { pattern: /^(\d{9}|\d{12})$/ },
  LU: { pattern: /^\d{8}$/, digits: 8 },
  LV: { pattern: /^\d{11}$/, digits: 11 },
  MT: { pattern: /^\d{8}$/, digits: 8 },
  NL: { pattern: /^\d{9}B\d{2}$/ },
  PL: { pattern: /^\d{10}$/, digits: 10 },
  PT: { pattern: /^\d{9}$/, digits: 9 },
  RO: { pattern: /^\d{2,10}$/ },
  SE: { pattern: /^\d{12}$/, digits: 12 },
  SI: { pattern: /^\d{8}$/, digits: 8 },
  SK: { pattern: /^\d{10}$/, digits: 10 },
};

const KNOWN_PREFIXES = new Set(Object.entries(VAT_FORMATS).map(([code, format]) => format.prefix ?? code));

const prefixOf = (country: string): string => VAT_FORMATS[country]?.prefix ?? country;

/** What was typed without spaces, dots and dashes, in capitals. */
export const normalizeVatId = (value: string): string => value.replace(/[\s.\-/]/g, '').toUpperCase();

export type VatIdProblem =
  /** Nothing typed. */
  | { key: 'vatid.problem.empty'; params: Record<string, never> }
  /** The id starts with another country than the partner's. */
  | { key: 'vatid.problem.prefix'; params: { prefix: string; country: string } }
  /** A digits-only format with the wrong number of digits. */
  | { key: 'vatid.problem.digits'; params: { value: string; actual: number; expected: number; country: string } }
  /** The id doesn't follow the country's format. */
  | { key: 'vatid.problem.format'; params: { value: string; country: string } }
  /** Not an id at all (a placeholder such as "n/a"). */
  | { key: 'vatid.problem.notAnId'; params: { value: string; prefix: string; country: string } }
  /** The country has no format here. */
  | { key: 'vatid.problem.noFormat'; params: { country: string } };

export type VatIdCheck = { valid: true; value: string } | { valid: false; problem: VatIdProblem };

/**
 * Checks an id against the format of the partner's country. This is a format check only: whether the
 * number exists is for the EU's VIES register, which the prototype doesn't call.
 */
export function checkVatId(value: string, country: string | null): VatIdCheck {
  const id = normalizeVatId(value);
  if (id === '') return { valid: false, problem: { key: 'vatid.problem.empty', params: {} } };
  if (country === null || !(country in VAT_FORMATS)) return { valid: false, problem: { key: 'vatid.problem.noFormat', params: { country: country ?? '' } } };
  const format = VAT_FORMATS[country];
  const prefix = prefixOf(country);
  // An id that starts with another country's prefix is that country's, whatever the rest looks like.
  const head = id.slice(0, 2);
  const foreign = /^[A-Z]{2}$/.test(head) && head !== prefix && KNOWN_PREFIXES.has(head) && /\d/.test(id.slice(2, 3));
  if (foreign) return { valid: false, problem: { key: 'vatid.problem.prefix', params: { prefix: head, country } } };
  const rest = id.startsWith(prefix) ? id.slice(prefix.length) : id;
  if (format.pattern.test(rest)) return { valid: true, value: `${prefix}${rest}` };
  return { valid: false, problem: describeProblem(id, rest, country, format) };
}

function describeProblem(id: string, rest: string, country: string, format: VatFormat): VatIdProblem {
  if (!/\d/.test(id)) return { key: 'vatid.problem.notAnId', params: { value: id, prefix: prefixOf(country), country } };
  if (format.digits !== undefined && /^\d+$/.test(rest)) {
    return { key: 'vatid.problem.digits', params: { value: id, actual: rest.length, expected: format.digits, country } };
  }
  return { key: 'vatid.problem.format', params: { value: id, country } };
}

/** Why the id in the books is flagged: the same check, on what the old system has. Null when it passes. */
export function vatIdFlagReason(vatId: string, country: string | null): VatIdProblem | null {
  const check = checkVatId(vatId, country);
  return check.valid ? null : check.problem;
}

// ---- a country typed for "other" ------------------------------------------------------------------

/** A country code as two capital letters. */
export function checkCountry(value: string): { valid: true; value: string } | { valid: false } {
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? { valid: true, value: code } : { valid: false };
}

// ---- masking --------------------------------------------------------------------------------------

export type MaskKind = 'iban' | 'email' | 'contact';

/** A contact detail with most of it hidden: enough to recognise it, not to read it out. */
export function maskDetail(kind: MaskKind, value: string): string {
  if (value === '') return '';
  const dots = '••••';
  switch (kind) {
    case 'iban': {
      const compact = value.replace(/\s/g, '');
      return compact.length <= 6 ? dots : `${compact.slice(0, 2)}${dots}${compact.slice(-3)}`;
    }
    case 'email': {
      const at = value.indexOf('@');
      return at <= 0 ? dots : `${value[0]}${dots}${value.slice(at)}`;
    }
    case 'contact':
      return value
        .split(/\s+/)
        .map((word) => `${word[0]}${dots}`)
        .join(' ');
  }
}

// ---- the e-mail to the customer -----------------------------------------------------------------

/** The invoices an e-mail lists: the first few, and how many more there are. */
export function mailInvoices(ids: string[], limit = 4): { listed: string[]; more: number } {
  return { listed: ids.slice(0, limit), more: Math.max(0, ids.length - limit) };
}

/** The date a reply is asked for: two weeks after the e-mail. */
export function replyBy(from: Date, days = 14): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}
