// The types of "ask for your own view" (F18): what a sentence turns into. A sentence becomes one typed
// filter object per target; the parser never reads the records, only the partners, accounts and
// profile words it is given. Money is integer cents as BigInt, never a float.
import type { Account, BankTransaction, DecidedBy, Decision, DecisionType, Invoice, Partner } from '../../data/types';

/** What the view lists. The three invoice families (sales, credit notes, supplier) are one target with `kinds`. */
export type ViewTarget = 'invoices' | 'bank_transactions' | 'accounts' | 'customers' | 'suppliers' | 'vat' | 'questions';
export const VIEW_TARGETS: readonly ViewTarget[] = [
  'invoices',
  'bank_transactions',
  'accounts',
  'customers',
  'suppliers',
  'vat',
  'questions',
];

/** Sales invoices (receivable invoices), credit notes (receivable) and supplier invoices (payable). */
export type InvoiceKind = 'sales' | 'credit_notes' | 'supplier';
export const INVOICE_KINDS: readonly InvoiceKind[] = ['sales', 'credit_notes', 'supplier'];

/**
 * `open`: something is still to be paid. `paid`: settled in full. `no_payment_found`: nothing found yet
 * and past due (the engine's `overdue`, in the product's words). `corrected`: a later export changed it.
 * `waiting_on_question`: a review question is open about it.
 */
export type InvoiceStatus = 'open' | 'paid' | 'no_payment_found' | 'corrected' | 'waiting_on_question';
export const INVOICE_STATUSES: readonly InvoiceStatus[] = ['open', 'paid', 'no_payment_found', 'corrected', 'waiting_on_question'];

export type BankStatus = 'matched' | 'unmatched' | 'waiting_on_question';
export const BANK_STATUSES: readonly BankStatus[] = ['matched', 'unmatched', 'waiting_on_question'];

/** Every question the engine asks is open, so "open" is all a question can be asked for. */
export type QuestionStatus = 'open';

/**
 * An amount range in integer cents. A bound is `null` when there is none. `currency` is the ISO code
 * the sentence named ("€" gives EUR, "$" gives USD); `null` means "in each row's own currency".
 * Amounts are compared by size, so a credit note or a payment out counts with its absolute value.
 */
export interface AmountRange {
  min: bigint | null;
  max: bigint | null;
  minInclusive: boolean;
  maxInclusive: boolean;
  currency: string | null;
}

/** ISO dates (YYYY-MM-DD), both ends inclusive. A side is `null` when the range is open on it. */
export interface DateRange {
  from: string | null;
  to: string | null;
}

export interface InvoiceFilter {
  target: 'invoices';
  /** Empty means all kinds. */
  kinds: InvoiceKind[];
  partnerIds: string[];
  amount: AmountRange | null;
  /** The invoice date. */
  dates: DateRange | null;
  /** Several statuses are alternatives: open or paid. */
  status: InvoiceStatus[];
  /** Account numbers the invoices are booked to. */
  accounts: string[];
  decidedBy: DecidedBy[];
  text: string | null;
}

export interface BankFilter {
  target: 'bank_transactions';
  /** The partners of the invoices a transaction is matched to. */
  partnerIds: string[];
  amount: AmountRange | null;
  /** The booking date. */
  dates: DateRange | null;
  status: BankStatus[];
  /** Who decided the match. */
  decidedBy: DecidedBy[];
  text: string | null;
}

export interface AccountFilter {
  target: 'accounts';
  /** Account numbers. */
  accounts: string[];
  /** The size of the balance. */
  amount: AmountRange | null;
  text: string | null;
}

export interface PartnerFilter {
  target: 'customers' | 'suppliers';
  partnerIds: string[];
  text: string | null;
}

export interface VatFilter {
  target: 'vat';
  /** Sales (output VAT) or supplier (input VAT). Empty means both. */
  kinds: ('sales' | 'supplier')[];
  partnerIds: string[];
  /** The size of the VAT amount. */
  amount: AmountRange | null;
  dates: DateRange | null;
  text: string | null;
}

export interface QuestionFilter {
  target: 'questions';
  partnerIds: string[];
  /** The size of the amount a question affects; a question with no amount never matches. */
  amount: AmountRange | null;
  questionTypes: DecisionType[];
  status: QuestionStatus[];
  text: string | null;
}

export type ViewFilter = InvoiceFilter | BankFilter | AccountFilter | PartnerFilter | VatFilter | QuestionFilter;

export type FilterOf<T extends ViewTarget> = ViewFilter extends infer F ? (F extends { target: ViewTarget } ? (T extends F['target'] ? F : never) : never) : never;

/** The part of a sentence the parser understood, in the order it was written. `source` is the words as written. */
export type ChipKind =
  | 'target'
  | 'kind'
  | 'partner'
  | 'amount'
  | 'dates'
  | 'status'
  | 'account'
  | 'decidedBy'
  | 'questionType'
  | 'text';
export interface Chip {
  kind: ChipKind;
  source: string;
}

/** A name that fits several partners. `word` is the words as written, `candidates` are partner ids. */
export interface Ambiguity {
  word: string;
  candidates: string[];
}

/** What the parser needs to know. It never reads the clock: `today` is passed in. */
export interface ViewContext {
  partners: readonly Pick<Partner, 'id' | 'name' | 'type'>[];
  accounts: readonly Pick<Account, 'account' | 'name'>[];
  /** For example `de-DE`. Decides the order of a numeric date like 03/06/2026 (day first, except `en-US`). */
  locale: string;
  /** The profile's vocabulary: the customer's own words, such as `{ customer: 'client', supplier: 'vendor' }`. */
  profileWords: Readonly<Record<string, string>>;
  /** ISO date, "today" for relative dates ("last quarter"). */
  today: string;
  /** The screen the sentence is typed on. Used only when the sentence names no target. */
  screen?: ViewTarget;
}

export interface ParsedView {
  target: ViewTarget;
  /** Where the target came from: the words, the screen the sentence was typed on, or the fallback (invoices). */
  targetSource: 'sentence' | 'screen' | 'default';
  filter: ViewFilter;
  understood: Chip[];
  /** Words and phrases that were not understood, as written. Never dropped silently. */
  unknown: string[];
  ambiguous: Ambiguity[];
}

// ---- rows ---------------------------------------------------------------------------------------

/** An account with its balance in cents of the base currency (debits minus credits). */
export interface AccountRow {
  account: Account;
  balance: bigint;
  currency: string;
}

/** A bank transaction with the partners of the invoices it is matched to. */
export interface BankRow {
  transaction: BankTransaction;
  partnerIds: string[];
}

/** A review question with the partners it is about. */
export interface QuestionRow {
  decision: Decision;
  partnerIds: string[];
}

export interface RowsByTarget {
  invoices: Invoice;
  bank_transactions: BankRow;
  accounts: AccountRow;
  customers: Partner;
  suppliers: Partner;
  vat: Invoice;
  questions: QuestionRow;
}

/** Count and totals of a view. Totals are BigInt cents per currency, never mixed across currencies. */
export interface ViewTotals {
  count: number;
  /** What the view adds up (see `countAndTotal`), by currency. Empty when the target has no amount. */
  totals: Record<string, bigint>;
  /** Rows that have no amount to add. They are counted, never given a made-up value. */
  withoutAmount: number;
}

export type { DecidedBy, DecisionType };
