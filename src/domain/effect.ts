// F4 effect before confirming: for a decision and one of its options, what changes in the books.
// Which records change, and the before and after of the totals involved (open items, account
// balances, VAT accounts among them). Derived from the data only: where the data can't tell what an
// option does, the effect says so (`partial` or `notDerivable`, with string keys in `unknownKeys`)
// instead of guessing.
//
// What the engine's options allow, and what can be derived from the data:
// | type                       | option            | effect                                                           |
// |----------------------------|-------------------|------------------------------------------------------------------|
// | uncertain_classification   | <account>         | derived: the net moves from the current account to the chosen one |
// |                            |                   | when both accounts carry the same VAT treatment in the data;      |
// |                            |                   | otherwise partial: VAT treatment unknown                          |
// | rounding_difference        | use_net_plus_vat  | derived: no change                                                |
// |                            | use_export_gross  | partial: control account and open item move by the difference;   |
// |                            |                   | the rounding posting's account isn't in the data. Not derivable  |
// |                            |                   | in the base currency for an invoice in another currency          |
// | overpayment                | keep_as_credit    | derived: no change                                                |
// |                            | refund            | partial: the amount; payments carry no postings in the data       |
// |                            | write_off         | partial: the amount; the income account isn't in the data         |
// | unmatched_receipt          | assign_invoice    | needs a chosen invoice; then derived: its open amount goes down   |
// |                            | new_customer      | partial: the liability account isn't in the data                  |
// |                            | leave_open        | derived: no change                                                |
// | unexplained_refund         | pick_credit_note  | needs a chosen credit note; then derived: its open amount goes down |
// |                            | book_other        | not derivable: the engine names the account only in free text,    |
// |                            |                   | and an account read from text is never treated as derived         |
// | possible_duplicate_partner | merge / keep_both | derived: no change to any figure                                  |
// | missing_country            | <domestic country>| derived: no change (the invoices already carry domestic VAT)      |
// |                            | other / any other | not derivable: the VAT treatment depends on the country           |
// | malformed_vat_id           | enter             | not derivable: depends on the validation result                   |
// |                            | ask_customer      | derived: no change                                                |
// | anything else              |                   | not derivable                                                     |
//
// A bank amount only settles an item on the right side: money in settles a receivable invoice or a
// payable credit note, money out settles a payable invoice or a receivable credit note.
//
// String keys: `effect.<type>.<option>` for what an option does (`EFFECT_SUMMARY_KEYS`) and
// `effect.unknown.*` for what can't be derived (`EFFECT_UNKNOWN_KEYS`). Both lists are complete.
import { toCents } from '../data/money';
import type { BankTransaction, Decision, Invoice } from '../data/types';
import {
  controlPosting,
  currentVersion,
  decisionOrThrow,
  domesticCountries,
  openAt,
  openItemsKey,
  partnerOf,
  postingBalance,
  referencedInvoices,
  referencedPartners,
  referencedTransactions,
  transactionExcess,
  type Books,
  type CentsAmount,
  type OpenItems,
} from './books';

/** Every string key `unknownKeys` can hold, and the one for a missing option or type. */
export const EFFECT_UNKNOWN_KEYS = [
  'effect.unknown.option',
  'effect.unknown.baseCurrencyAmount',
  'effect.unknown.remainder',
  'effect.unknown.direction',
  'effect.unknown.netPosting',
  'effect.unknown.vatTreatment',
  'effect.unknown.exportGross',
  'effect.unknown.roundingAccount',
  'effect.unknown.controlAccount',
  'effect.unknown.bankPostings',
  'effect.unknown.incomeAccount',
  'effect.unknown.liabilityAccount',
  'effect.unknown.accountFromText',
  'effect.unknown.vatIdValidation',
] as const;

/** The summary key when the decision type or option is not one the domain knows. */
export const EFFECT_UNKNOWN_SUMMARY_KEY = 'effect.unknown.summary';

/** Every `summaryKey` an effect can have: `effect.<type>.<option>`, plus the unknown one. */
export const EFFECT_SUMMARY_KEYS = [
  EFFECT_UNKNOWN_SUMMARY_KEY,
  'effect.uncertainClassification.keepAccount',
  'effect.uncertainClassification.moveAccount',
  'effect.roundingDifference.useNetPlusVat',
  'effect.roundingDifference.useExportGross',
  'effect.overpayment.keepAsCredit',
  'effect.overpayment.refund',
  'effect.overpayment.writeOff',
  'effect.unmatchedReceipt.assignInvoice',
  'effect.unmatchedReceipt.newCustomer',
  'effect.unmatchedReceipt.leaveOpen',
  'effect.unexplainedRefund.pickCreditNote',
  'effect.unexplainedRefund.bookOther',
  'effect.possibleDuplicatePartner.merge',
  'effect.possibleDuplicatePartner.keepBoth',
  'effect.missingCountry.domestic',
  'effect.missingCountry.other',
  'effect.missingCountry.named',
  'effect.malformedVatId.enter',
  'effect.malformedVatId.askCustomer',
] as const;

export type EffectStatus =
  /** fully derived from the data */
  | 'derived'
  /** some of it derived; what isn't is listed in `unknownKeys` */
  | 'partial'
  /** the option needs a record chosen first (pass it as `choice.recordId`) */
  | 'needsChoice'
  /** the data can't tell what the option does; see `unknownKeys` */
  | 'notDerivable';

export interface RecordRef {
  kind: 'invoice' | 'transaction' | 'partner';
  id: string;
}

export interface TotalChange {
  key: 'openReceivables' | 'openCreditNotes' | 'openPayables' | 'accountBalance';
  /** For `accountBalance`: the account. */
  account?: string;
  before: CentsAmount;
  after: CentsAmount;
}

export interface OptionEffect {
  decisionId: string;
  optionId: string;
  status: EffectStatus;
  /** True when no figure in the books changes. */
  noChange: boolean;
  /** The records that change. */
  records: RecordRef[];
  /** Before and after of every total the option touches. */
  totals: TotalChange[];
  /** The money the option moves, when there is one. */
  amount: CentsAmount | null;
  /** One of `EFFECT_SUMMARY_KEYS`: what the option does, for the copy. */
  summaryKey: string;
  params: Record<string, string | number>;
  /** String keys (from `EFFECT_UNKNOWN_KEYS`) for what can't be derived from the data. Empty when the status is `derived`. */
  unknownKeys: string[];
}

export interface EffectChoice {
  /** The record an option needs chosen: the invoice to assign a receipt to, the credit note a refund closes. */
  recordId?: string;
  /** A value the answer carries, such as the country typed for "Another country". */
  value?: string;
}

export function decisionEffect(books: Books, decisionId: string, optionId: string, choice: EffectChoice = {}): OptionEffect {
  const decision = decisionOrThrow(books, decisionId);
  const base: OptionEffect = {
    decisionId,
    optionId,
    status: 'notDerivable',
    noChange: false,
    records: [],
    totals: [],
    amount: null,
    summaryKey: `effect.${camel(decision.type)}.${camel(optionId)}`,
    params: {},
    unknownKeys: [],
  };
  const unknown: OptionEffect = { ...base, summaryKey: EFFECT_UNKNOWN_SUMMARY_KEY, unknownKeys: ['effect.unknown.option'] };
  if (!decision.options.some((o) => o.id === optionId)) return unknown;
  return effectByType(books, decision, optionId, choice, base) ?? unknown;
}

type Builder = (books: Books, decision: Decision, optionId: string, choice: EffectChoice, base: OptionEffect) => OptionEffect | undefined;

function effectByType(...args: Parameters<Builder>): OptionEffect | undefined {
  const builders: Record<string, Builder> = {
    uncertain_classification: classification,
    rounding_difference: rounding,
    overpayment,
    unmatched_receipt: unmatchedReceipt,
    unexplained_refund: unexplainedRefund,
    possible_duplicate_partner: duplicatePartner,
    missing_country: missingCountry,
    malformed_vat_id: malformedVatId,
  };
  return builders[args[1].type]?.(...args);
}

// ---- building blocks ----------------------------------------------------------------------------

const noChange = (base: OptionEffect, records: RecordRef[] = []): OptionEffect => ({
  ...base,
  status: 'derived',
  noChange: true,
  records,
});

const invoiceRef = (i: Invoice): RecordRef => ({ kind: 'invoice', id: i.id });
const transactionRef = (t: BankTransaction): RecordRef => ({ kind: 'transaction', id: t.id });

function accountChange(books: Books, account: string, delta: number): TotalChange {
  const before = books.accountBalances.get(account) ?? 0;
  return {
    key: 'accountBalance',
    account,
    before: { cents: before, currency: books.baseCurrency },
    after: { cents: before + delta, currency: books.baseCurrency },
  };
}

const OPEN_TOTAL: Record<keyof OpenItems, TotalChange['key']> = {
  receivables: 'openReceivables',
  creditNotes: 'openCreditNotes',
  payables: 'openPayables',
};

function openChange(books: Books, key: keyof OpenItems, delta: number): TotalChange {
  const before = books.openItems[key];
  return {
    key: OPEN_TOTAL[key],
    before: { cents: before, currency: books.baseCurrency },
    after: { cents: before + delta, currency: books.baseCurrency },
  };
}

function camel(value: string): string {
  return value.replace(/[_-]([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
}

/**
 * Which way money moves to settle an item: in for a receivable invoice or a payable credit note, out
 * for a payable invoice or a receivable credit note.
 */
function settlesWithMoneyIn(target: Invoice): boolean {
  return (target.direction === 'receivable') === (target.type === 'invoice');
}

/** Settling an open invoice or credit note with a bank amount: the open amount goes down by what it covers. */
function settle(books: Books, base: OptionEffect, t: BankTransaction, target: Invoice): OptionEffect {
  const amount = Math.abs(toCents(t.amount.amount));
  const records = [transactionRef(t), invoiceRef(target)];
  if (toCents(t.amount.amount) > 0 !== settlesWithMoneyIn(target)) {
    return { ...base, records, amount: { cents: amount, currency: t.currency }, unknownKeys: ['effect.unknown.direction'] };
  }
  if (target.payment.open.currency !== t.currency || t.currency !== books.baseCurrency) {
    return { ...base, records, amount: { cents: amount, currency: t.currency }, unknownKeys: ['effect.unknown.baseCurrencyAmount'] };
  }
  const open = toCents(target.payment.open.amount);
  const covered = Math.min(amount, open);
  const remainder = amount - covered;
  return {
    ...base,
    status: remainder > 0 ? 'partial' : 'derived',
    records,
    totals: [openChange(books, openItemsKey(target), -covered)],
    amount: { cents: amount, currency: t.currency },
    params: { recordId: target.id },
    unknownKeys: remainder > 0 ? ['effect.unknown.remainder'] : [],
  };
}

// ---- per decision type --------------------------------------------------------------------------

const classification: Builder = (books, decision, optionId, _choice, base) => {
  const invoice = referencedInvoices(books, decision)[0];
  if (!invoice || !books.accountById.has(optionId)) return undefined;
  const from = invoice.classification.account;
  const params = { from, to: optionId };
  const moveKey = 'effect.uncertainClassification.moveAccount';
  if (from === optionId) return { ...noChange(base, []), summaryKey: 'effect.uncertainClassification.keepAccount', params };
  const netPosting = invoice.postings.find((p) => p.account === from);
  if (!netPosting) {
    return { ...base, summaryKey: moveKey, records: [invoiceRef(invoice)], params, unknownKeys: ['effect.unknown.netPosting'] };
  }
  const moved = postingBalance(netPosting);
  // The net moves between the accounts; what happens to the VAT is known only when the data shows both
  // accounts carry the same VAT treatment.
  const vatKnown = sameVatTreatment(books, from, optionId);
  return {
    ...base,
    status: vatKnown ? 'derived' : 'partial',
    records: [invoiceRef(invoice)],
    totals: [accountChange(books, from, -moved), accountChange(books, optionId, moved)],
    amount: { cents: Math.abs(moved), currency: books.baseCurrency },
    summaryKey: moveKey,
    params,
    unknownKeys: vatKnown ? [] : ['effect.unknown.vatTreatment'],
  };
};

/**
 * The VAT rates of the invoices booked to an account. The treatment is known only when there is at
 * least one invoice and they all carry the same rate.
 */
function vatRateOf(books: Books, account: string): number | undefined {
  const rates = new Set(books.invoices.filter((i) => i.classification.account === account).map((i) => i.original.vat_rate_percent));
  return rates.size === 1 ? [...rates][0] : undefined;
}

export function sameVatTreatment(books: Books, a: string, b: string): boolean {
  const rate = vatRateOf(books, a);
  return rate !== undefined && rate === vatRateOf(books, b);
}

const rounding: Builder = (books, decision, optionId, _choice, base) => {
  const invoice = referencedInvoices(books, decision)[0];
  if (!invoice) return undefined;
  if (optionId === 'use_net_plus_vat') return noChange(base);
  if (optionId !== 'use_export_gross') return undefined;

  const version = currentVersion(invoice);
  const records = [invoiceRef(invoice)];
  if (!version) return { ...base, records, unknownKeys: ['effect.unknown.exportGross'] };
  const currency = invoice.original.gross.currency;
  const difference = toCents(version.gross_in_export.amount) - toCents(invoice.original.gross.amount);
  const amount = { cents: Math.abs(difference), currency };
  if (currency !== books.baseCurrency) {
    return { ...base, records, amount, unknownKeys: ['effect.unknown.baseCurrencyAmount'] };
  }

  const control = controlPosting(invoice);
  const totals: TotalChange[] = [];
  if (control) {
    const onDebitSide = toCents(control.debit) !== 0;
    totals.push(accountChange(books, control.account, onDebitSide ? difference : -difference));
  }
  const newGross = toCents(invoice.booked.gross.amount) + difference;
  const paid = toCents(invoice.payment.paid.amount);
  const openDelta = openAt(newGross, paid) - toCents(invoice.payment.open.amount);
  totals.push(openChange(books, openItemsKey(invoice), openDelta));
  return {
    ...base,
    status: 'partial',
    records,
    totals,
    amount,
    unknownKeys: control ? ['effect.unknown.roundingAccount'] : ['effect.unknown.roundingAccount', 'effect.unknown.controlAccount'],
  };
};

const overpayment: Builder = (books, decision, optionId, _choice, base) => {
  const t = referencedTransactions(books, decision)[0];
  if (!t) return undefined;
  const excess = transactionExcess(books, t.id) ?? null;
  const records = [transactionRef(t), ...referencedInvoices(books, decision).map(invoiceRef)];
  switch (optionId) {
    case 'keep_as_credit':
      return { ...noChange(base), amount: excess };
    case 'refund':
      return { ...base, status: 'partial', records, amount: excess, unknownKeys: ['effect.unknown.bankPostings'] };
    case 'write_off':
      return { ...base, status: 'partial', records, amount: excess, unknownKeys: ['effect.unknown.incomeAccount'] };
    default:
      return undefined;
  }
};

const unmatchedReceipt: Builder = (books, decision, optionId, choice, base) => {
  const t = referencedTransactions(books, decision)[0];
  if (!t) return undefined;
  const amount = { cents: Math.abs(toCents(t.amount.amount)), currency: t.currency };
  switch (optionId) {
    case 'leave_open':
      return { ...noChange(base), amount };
    case 'new_customer':
      return {
        ...base,
        status: 'partial',
        records: [transactionRef(t)],
        amount,
        unknownKeys: ['effect.unknown.liabilityAccount'],
      };
    case 'assign_invoice': {
      const target = choice.recordId === undefined ? undefined : books.invoiceById.get(choice.recordId);
      if (!target || target.type !== 'invoice') {
        return { ...base, status: 'needsChoice', records: [transactionRef(t)], amount, params: { choose: 'invoice' } };
      }
      return settle(books, base, t, target);
    }
    default:
      return undefined;
  }
};

const unexplainedRefund: Builder = (books, decision, optionId, choice, base) => {
  const t = referencedTransactions(books, decision)[0];
  if (!t) return undefined;
  const amount = { cents: Math.abs(toCents(t.amount.amount)), currency: t.currency };
  switch (optionId) {
    case 'pick_credit_note': {
      const target = choice.recordId === undefined ? undefined : books.invoiceById.get(choice.recordId);
      if (!target || target.type !== 'credit_note') {
        return { ...base, status: 'needsChoice', records: [transactionRef(t)], amount, params: { choose: 'creditNote' } };
      }
      return settle(books, base, t, target);
    }
    case 'book_other':
      // The engine names the account only in the option's free text, and the options carry no
      // structured account. An account read from text is never treated as derived.
      return { ...base, records: [transactionRef(t)], amount, unknownKeys: ['effect.unknown.accountFromText'] };
    default:
      return undefined;
  }
};

const duplicatePartner: Builder = (books, decision, optionId, _choice, base) => {
  if (optionId !== 'merge' && optionId !== 'keep_both') return undefined;
  const partners = referencedPartners(books, decision).map((id): RecordRef => ({ kind: 'partner', id }));
  return noChange(base, optionId === 'merge' ? partners : []);
};

const missingCountry: Builder = (books, decision, optionId, choice, base) => {
  const partnerId = partnerOf(books, decision);
  if (partnerId === undefined) return undefined;
  const invoices = books.invoicesByPartner.get(partnerId) ?? [];
  const records: RecordRef[] = [{ kind: 'partner', id: partnerId }, ...invoices.map(invoiceRef)];
  const chargedVat = invoices.some((i) => toCents(i.original.vat.amount) !== 0);
  if (domesticCountries(books).has(optionId) && chargedVat) {
    return { ...noChange(base, [{ kind: 'partner', id: partnerId }]), summaryKey: 'effect.missingCountry.domestic', params: { country: optionId } };
  }
  // Name the country when the answer carries one; otherwise say "another country".
  if (choice.value) return { ...base, records, summaryKey: 'effect.missingCountry.named', params: { country: choice.value }, unknownKeys: ['effect.unknown.vatTreatment'] };
  return { ...base, records, summaryKey: 'effect.missingCountry.other', unknownKeys: ['effect.unknown.vatTreatment'] };
};

const malformedVatId: Builder = (books, decision, optionId, _choice, base) => {
  const partnerId = partnerOf(books, decision);
  if (partnerId === undefined) return undefined;
  if (optionId === 'ask_customer') return noChange(base);
  if (optionId !== 'enter') return undefined;
  const invoices = books.invoicesByPartner.get(partnerId) ?? [];
  return {
    ...base,
    records: [{ kind: 'partner', id: partnerId }, ...invoices.map(invoiceRef)],
    unknownKeys: ['effect.unknown.vatIdValidation'],
  };
};
