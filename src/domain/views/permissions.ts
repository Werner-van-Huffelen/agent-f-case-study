// Permissions in a view (F12): what a role may not see is removed from the rows, not just hidden.
// The tax advisor never sees bank or contact details; the managing director sees totals only.
import type { Permissions } from '../../profile/types';
import { applyFilter, totalOf } from './apply';
import type { RowsByTarget, ViewFilter, ViewTarget, ViewTotals } from './types';

const BANK_KEYS = new Set(['iban', 'counterparty_iban']);
const CONTACT_KEYS = new Set(['email', 'contact_person']);
const IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g;
const EMAIL = /[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+/g;

type Json = unknown;

function scrub(value: Json, bank: boolean, contact: boolean): Json {
  if (typeof value === 'string') {
    let text = value;
    if (bank) text = text.replace(IBAN, '');
    if (contact) text = text.replace(EMAIL, '');
    return text === value ? value : text.replace(/\s{2,}/g, ' ').trim();
  }
  if (Array.isArray(value)) return value.map((v) => scrub(v, bank, contact));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, Json> = {};
    for (const [key, inner] of Object.entries(value)) {
      if (bank && BANK_KEYS.has(key)) continue;
      if (contact && CONTACT_KEYS.has(key)) continue;
      out[key] = scrub(inner, bank, contact);
    }
    return out;
  }
  return value;
}

/**
 * Rows as a role may see them: the bank fields (IBANs) go when the role may not see bank details, the
 * contact fields (e-mail, contact person) when it may not see contact details, and an IBAN or an
 * e-mail address written inside any text goes too. Rows are copied; the input is not changed.
 */
export function stripForRole<T extends ViewTarget>(target: T, rows: readonly RowsByTarget[T][], permissions: Pick<Permissions, 'canSeeBankDetails' | 'canSeeContactDetails'>): RowsByTarget[T][] {
  const bank = !permissions.canSeeBankDetails;
  const contact = !permissions.canSeeContactDetails;
  if (!bank && !contact) return [...rows];
  return rows.map((row) => {
    const clean = scrub(row, bank, contact) as RowsByTarget[T];
    // The counterparty and the reference of a payment are bank details too (the Bank screen hides them from this role),
    // so a sentence that searches for them finds nothing.
    if (bank && target === 'bank_transactions') {
      const { transaction, ...rest } = clean as RowsByTarget['bank_transactions'];
      const { counterparty_name: _name, reference: _reference, ...kept } = transaction;
      return { ...rest, transaction: kept } as unknown as RowsByTarget[T];
    }
    return clean;
  });
}

export interface RoleView<T extends ViewTarget> extends ViewTotals {
  /** Empty for a role that sees totals only. */
  rows: RowsByTarget[T][];
}

/** A view for a role: the filter's rows with the role's fields removed, plus count and total. The overview role gets totals and no rows. */
export function viewForRole<F extends ViewFilter>(rows: readonly RowsByTarget[F['target']][], filter: F, permissions: Permissions): RoleView<F['target']> {
  const kept = applyFilter(rows, filter);
  const totals = totalOf(filter.target, kept);
  return { ...totals, rows: permissions.view === 'overview' ? [] : stripForRole(filter.target, kept as never, permissions) as RowsByTarget[F['target']][] };
}
