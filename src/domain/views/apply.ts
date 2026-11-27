// Running a filter over rows, and counting and adding up the result. This is the one place that says
// what a filter means, so a view's count and total can always be recomputed from the data.
import { toCents } from '../../data/money';
import type { Invoice, Partner } from '../../data/types';
import { linkedInvoices, referencedPartners, unique, type Books } from '../books';
import { norm } from './text';
import type {
  AccountRow,
  AmountRange,
  BankRow,
  DateRange,
  InvoiceFilter,
  QuestionRow,
  RowsByTarget,
  ViewFilter,
  ViewTarget,
  ViewTotals,
} from './types';

const cents = (amount: string): bigint => BigInt(toCents(amount));
const abs = (value: bigint): bigint => (value < 0n ? -value : value);

/** The rows a view of this target starts from: everything the books hold for it. */
export function viewRows<T extends ViewTarget>(books: Books, target: T): RowsByTarget[T][] {
  const rows: unknown[] = (() => {
    switch (target) {
      case 'invoices':
      case 'vat':
        return books.invoices;
      case 'customers':
        return books.partners.filter((p) => p.type === 'customer');
      case 'suppliers':
        return books.partners.filter((p) => p.type === 'supplier');
      case 'bank_transactions':
        return books.bankTransactions.map(
          (transaction): BankRow => ({
            transaction,
            partnerIds: unique((transaction.match?.invoices ?? []).map((id) => books.invoiceById.get(id)?.partner_id)),
          }),
        );
      case 'accounts':
        return books.accounts.map((account): AccountRow => ({ account, balance: BigInt(books.accountBalances.get(account.account) ?? 0), currency: books.baseCurrency }));
      case 'questions':
        return books.decisions.map(
          (decision): QuestionRow => ({
            decision,
            partnerIds: unique([...referencedPartners(books, decision), ...linkedInvoices(books, decision).map((i) => i.partner_id)]),
          }),
        );
    }
  })();
  return rows as RowsByTarget[T][];
}

// ---- the parts of a filter ----------------------------------------------------------------------

export function amountMatches(range: AmountRange | null, signedCents: bigint, currency: string): boolean {
  if (range === null) return true;
  if (range.currency !== null && range.currency !== currency) return false;
  const size = abs(signedCents);
  if (range.min !== null && (range.minInclusive ? size < range.min : size <= range.min)) return false;
  if (range.max !== null && (range.maxInclusive ? size > range.max : size >= range.max)) return false;
  return true;
}

export function datesMatch(range: DateRange | null, isoDate: string): boolean {
  if (range === null) return true;
  const day = isoDate.slice(0, 10);
  return (range.from === null || day >= range.from) && (range.to === null || day <= range.to);
}

export function textMatches(text: string | null, haystacks: readonly (string | null | undefined)[]): boolean {
  if (text === null) return true;
  const needle = norm(text).trim();
  return haystacks.some((h) => h != null && norm(h).includes(needle));
}

const anyOf = <V,>(wanted: readonly V[], test: (v: V) => boolean): boolean => wanted.length === 0 || wanted.some(test);

function invoiceKindMatches(kind: 'sales' | 'credit_notes' | 'supplier', i: Invoice): boolean {
  if (kind === 'sales') return i.direction === 'receivable' && i.type === 'invoice';
  if (kind === 'credit_notes') return i.type === 'credit_note';
  return i.direction === 'payable';
}

/**
 * The invoice's amount as the Invoices screen compares it: the booked gross in the base currency. Only a range
 * that names another currency ("$") looks at the amount as written, in its own currency.
 */
function grossMatches(range: AmountRange | null, i: Invoice): boolean {
  if (range === null || range.currency === null || range.currency === i.booked.gross.currency) return amountMatches(range, cents(i.booked.gross.amount), i.booked.gross.currency);
  return amountMatches(range, cents(i.original.gross.amount), i.original.gross.currency);
}

function invoiceMatches(f: InvoiceFilter, i: Invoice): boolean {
  return (
    anyOf(f.kinds, (k) => invoiceKindMatches(k, i)) &&
    (f.partnerIds.length === 0 || f.partnerIds.includes(i.partner_id)) &&
    grossMatches(f.amount, i) &&
    datesMatch(f.dates, i.date) &&
    anyOf(f.status, (s) => {
      switch (s) {
        case 'open':
          return cents(i.payment.open.amount) > 0n;
        case 'paid':
          return i.payment.status === 'paid';
        case 'no_payment_found':
          return i.payment.status === 'overdue';
        case 'corrected':
          return i.flags.includes('corrected_in_later_export');
        case 'waiting_on_question':
          return i.decision_ids.length > 0;
      }
    }) &&
    (f.accounts.length === 0 || f.accounts.includes(i.classification.account)) &&
    (f.decidedBy.length === 0 || f.decidedBy.includes(i.classification.decided_by)) &&
    textMatches(f.text, [i.description, i.partner_name, i.id, i.partner_id])
  );
}

/** Keeps the rows a filter lets through, in their order. */
export function applyFilter<F extends ViewFilter>(rows: readonly RowsByTarget[F['target']][], filter: F): RowsByTarget[F['target']][] {
  const list = rows as readonly unknown[];
  const kept = list.filter((row) => matches(row, filter));
  return kept as RowsByTarget[F['target']][];
}

function matches(row: unknown, f: ViewFilter): boolean {
  switch (f.target) {
    case 'invoices':
      return invoiceMatches(f, row as Invoice);
    case 'vat': {
      const i = row as Invoice;
      return (
        anyOf(f.kinds, (k) => invoiceKindMatches(k, i)) &&
        (f.partnerIds.length === 0 || f.partnerIds.includes(i.partner_id)) &&
        amountMatches(f.amount, cents(i.original.vat.amount), i.original.vat.currency) &&
        datesMatch(f.dates, i.date) &&
        textMatches(f.text, [i.description, i.partner_name, i.id])
      );
    }
    case 'bank_transactions': {
      const { transaction: t, partnerIds } = row as BankRow;
      return (
        (f.partnerIds.length === 0 || partnerIds.some((id) => f.partnerIds.includes(id))) &&
        amountMatches(f.amount, cents(t.amount.amount), t.amount.currency) &&
        datesMatch(f.dates, t.booking_date) &&
        anyOf(f.status, (s) => (s === 'matched' ? t.match !== null : s === 'unmatched' ? t.match === null : (t.decision_ids?.length ?? 0) > 0)) &&
        (f.decidedBy.length === 0 || (t.match !== null && f.decidedBy.includes(t.match.decided_by))) &&
        textMatches(f.text, [t.reference, t.counterparty_name, t.id])
      );
    }
    case 'accounts': {
      const { account, balance, currency } = row as AccountRow;
      return (f.accounts.length === 0 || f.accounts.includes(account.account)) && amountMatches(f.amount, balance, currency) && textMatches(f.text, [account.account, account.name]);
    }
    case 'customers':
    case 'suppliers': {
      const p = row as Partner;
      return (
        p.type === (f.target === 'customers' ? 'customer' : 'supplier') &&
        (f.partnerIds.length === 0 || f.partnerIds.includes(p.id)) &&
        textMatches(f.text, [p.id, p.name, p.city, p.country])
      );
    }
    case 'questions': {
      const { decision: d, partnerIds } = row as QuestionRow;
      return (
        (f.partnerIds.length === 0 || partnerIds.some((id) => f.partnerIds.includes(id))) &&
        (f.amount === null || (d.amount_affected !== null && amountMatches(f.amount, cents(d.amount_affected.amount), d.amount_affected.currency))) &&
        (f.questionTypes.length === 0 || f.questionTypes.includes(d.type)) &&
        textMatches(f.text, [d.title, d.question, d.id])
      );
    }
  }
}

// ---- count and total ----------------------------------------------------------------------------

/**
 * What a view adds up, per currency, as BigInt cents:
 * invoices, the gross in the invoice's own currency (credit notes count negative); VAT, the VAT amount;
 * bank transactions, the amount (money out is negative); accounts, the balance in the base currency;
 * review questions, the amount they affect (a question without one is counted in `withoutAmount`);
 * customers and suppliers have no amount.
 */
export function totalOf<T extends ViewTarget>(target: T, rows: readonly RowsByTarget[T][]): ViewTotals {
  const totals: Record<string, bigint> = {};
  let withoutAmount = 0;
  const add = (currency: string, value: bigint) => {
    totals[currency] = (totals[currency] ?? 0n) + value;
  };
  for (const row of rows as readonly unknown[]) {
    switch (target) {
      case 'invoices': {
        const i = row as Invoice;
        add(i.original.gross.currency, cents(i.original.gross.amount));
        break;
      }
      case 'vat': {
        const i = row as Invoice;
        add(i.original.vat.currency, cents(i.original.vat.amount));
        break;
      }
      case 'bank_transactions': {
        const { transaction: t } = row as BankRow;
        add(t.amount.currency, cents(t.amount.amount));
        break;
      }
      case 'accounts': {
        const a = row as AccountRow;
        add(a.currency, a.balance);
        break;
      }
      case 'questions': {
        const { decision: d } = row as QuestionRow;
        if (d.amount_affected === null) withoutAmount++;
        else add(d.amount_affected.currency, cents(d.amount_affected.amount));
        break;
      }
      case 'customers':
      case 'suppliers':
        break;
    }
  }
  return { count: rows.length, totals, withoutAmount };
}

/** Applies the filter, then counts and adds up what is left. */
export function countAndTotal<F extends ViewFilter>(rows: readonly RowsByTarget[F['target']][], filter: F): ViewTotals {
  return totalOf(filter.target, applyFilter(rows, filter));
}
