// Types for every resource the engine returns. Shapes come from engine-output/README.md and from the
// keys actually present in the data. A field that is missing for some records is optional (`?`),
// a field that is present but empty is `| null`.

/** A decimal amount as a string with a dot, always paired with its currency. */
export interface Money {
  amount: string;
  currency: string;
}

// ---- summary.json -------------------------------------------------------------------------------

export type UserRole = 'finance_lead' | 'tax_advisor' | 'owner';

export interface User {
  name: string;
  role: UserRole;
  /** What this role may see, in the engine's words (for example "everything"). */
  can_see: string;
}

export interface CustomerInfo {
  name: string;
  chart_of_accounts: string;
  base_currency: string;
  /** ISO date. */
  migration_started: string;
  users: User[];
}

export type LoadKind = 'initial_export' | 'delta_export' | 'bank_statement';
export type LoadStatus = 'succeeded' | 'failed';

export interface Load {
  id: string;
  kind: LoadKind;
  file: string;
  started_at: string;
  finished_at: string;
  status: LoadStatus;
  /** Only on a failed load. */
  failed_step?: string;
  error?: string;
  rows_processed_before_failure?: number;
  /** Only on a retry: the id of the failed load it retries. */
  retry_of?: string;
}

export type DecisionType =
  | 'malformed_vat_id'
  | 'missing_country'
  | 'overpayment'
  | 'possible_duplicate_partner'
  | 'rounding_difference'
  | 'uncertain_classification'
  | 'unexplained_refund'
  | 'unmatched_receipt';

export interface SummaryCounts {
  invoice_rows_read: number;
  duplicate_rows_removed: number;
  invoices_loaded: number;
  invoices_corrected_in_later_export: number;
  partners_loaded: number;
  bank_transactions_loaded: number;
  bank_transactions_matched: number;
  rows_rejected: number;
  open_decisions: number;
  open_decisions_by_type: Record<DecisionType, number>;
}

export interface Summary {
  customer: CustomerInfo;
  loads: Load[];
  counts: SummaryCounts;
  /** Keyed `<direction>:<type>:<currency>`, for example `receivable:credit_note:EUR`. Decimal strings. */
  totals_by_currency_original: Record<string, string>;
  balance_check: { debits_eur: string; credits_eur: string; balanced: boolean };
  open_items_eur_only: { receivables: string; payables: string; note: string };
}

// ---- invoices.json ------------------------------------------------------------------------------

export type InvoiceDirection = 'receivable' | 'payable';
export type InvoiceType = 'invoice' | 'credit_note';
export type InvoiceFlag =
  | 'gross_differs_from_net_plus_vat'
  | 'corrected_in_later_export'
  | 'fx_rate_from_previous_business_day';
export type PaymentStatus = 'paid' | 'overdue' | 'partially_paid' | 'overpaid' | 'open' | 'open_credit';
export type DecidedBy = 'rule' | 'model' | 'fuzzy_reference' | 'person';

export interface AmountSet {
  net: Money;
  vat: Money;
  gross: Money;
}

export interface Source {
  file: string;
  row: number;
  load: string;
}

/** One version of an invoice as an export contained it. The list is in row order, not time order. */
export interface HistoryEntry {
  load: string;
  file: string;
  row: number;
  status_in_export: 'open' | 'corrected';
  gross_in_export: Money;
}

export interface Classification {
  account: string;
  account_name: string;
  decided_by: DecidedBy;
  /** 0 to 1. The engine asks for review below 0.80. */
  confidence: number;
  /** Present when decided_by is `model`: the text the model saw. */
  model_input?: string;
  /** Present when decided_by is `rule`: the rule that fired, in words. */
  rule?: string;
  needs_review?: boolean;
}

export interface Posting {
  account: string;
  /** Decimal strings in EUR; one of the two is zero. Can be negative on credit notes. */
  debit: string;
  credit: string;
}

export interface Payment {
  status: PaymentStatus;
  paid: Money;
  /** Positive, also on credit notes. */
  open: Money;
}

/** Only on invoices in a foreign currency. */
export interface FxInfo {
  rate_usd_per_eur: string;
  rate_date: string;
  rule: string;
}

export interface Invoice {
  id: string;
  direction: InvoiceDirection;
  type: InvoiceType;
  partner_id: string;
  partner_name: string;
  date: string;
  due_date: string;
  description: string;
  original: AmountSet & { vat_rate_percent: number };
  flags: InvoiceFlag[];
  decision_ids: string[];
  source: Source;
  history: HistoryEntry[];
  booked: AmountSet;
  classification: Classification;
  postings: Posting[];
  payment: Payment;
  fx?: FxInfo;
}

// ---- bank_transactions.json ---------------------------------------------------------------------

export type MatchKind = 'full' | 'partial' | 'combined' | 'overpayment' | 'bank_fee';

export interface BankMatch {
  /** Empty for a bank fee. */
  invoices: string[];
  kind: MatchKind;
  decided_by: DecidedBy;
  confidence: number;
  /** Only on bank fees: the account the fee was booked to. */
  account?: string;
}

export interface BankTransaction {
  id: string;
  booking_date: string;
  value_date: string;
  /** Negative for money out. */
  amount: Money;
  currency: string;
  counterparty_name: string;
  counterparty_iban: string;
  reference: string;
  source: { file: string; id: string; load: string };
  /** `null` when the engine could not match the transaction. */
  match: BankMatch | null;
  /** Only on transactions with an open question. */
  decision_ids?: string[];
}

// ---- decisions.json -----------------------------------------------------------------------------

export interface DecisionOption {
  id: string;
  label: string;
  effect: string;
}

/** Evidence link. Which keys are set depends on the decision type. */
export interface DecisionReference {
  invoice?: string;
  file?: string;
  row?: number;
  transaction?: string;
  partner?: string;
}

export interface Decision {
  id: string;
  type: DecisionType;
  status: 'open';
  title: string;
  question: string;
  options: DecisionOption[];
  /** `null` when the engine has no suggestion. */
  suggested_option: string | null;
  /**
   * `null` for some of the riskiest questions (partner data). Do not order or total on it.
   * The currency label is the engine's; see the report on decisions about USD invoices.
   */
  amount_affected: Money | null;
  references: DecisionReference[];
  why_suggested?: string;
  confidence?: number;
}

// ---- partners.json ------------------------------------------------------------------------------

export type PartnerFlag = 'possible_duplicate' | 'missing_country' | 'malformed_vat_id';

export interface Partner {
  id: string;
  type: 'customer' | 'supplier';
  name: string;
  /** `null` when unknown: show "unknown", never a guess. */
  country: string | null;
  vat_id: string;
  iban: string;
  email: string;
  contact_person: string;
  city: string | null;
  flags: PartnerFlag[];
  source: Source;
}

// ---- accounts.json ------------------------------------------------------------------------------

export interface Account {
  account: string;
  name: string;
  type: 'asset' | 'liability' | 'revenue' | 'expense';
}
