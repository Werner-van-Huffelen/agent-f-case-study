import { sumCents, toCents } from '../../data/money';
import { inDates } from '../books/shared/store';
import type { CentsAmount, Books } from '../../domain';
import type { LineageTarget, PartnerTarget, SelectionTarget } from '../../app/Navigation';
import { applyAccountFilter, accountRows } from '../accounts/filter';
import { applyBankFilter, sortTransactions } from '../bank/filter';
import { applyInvoiceFilter } from '../books/filter';
import { sortInvoices } from '../books/model';
import { applyPartnerFilter, partnerRows } from '../customers/filter';
import { vatInvoices } from '../vat/filter';
import { formatDate } from './shared';

/** One row behind a filtered total: what it is, what it adds, and where that opens. */
export interface SelectionRow {
  key: string;
  label: string;
  sub?: string;
  money: CentsAmount;
  /** Whether the row is in the sum (an amount in another currency is listed but not added). */
  inTotal: boolean;
  target: LineageTarget;
}

export interface SelectionRows {
  rows: SelectionRow[];
  /** The sum of the rows that are in the total: the figure under the table. */
  total: CentsAmount;
}

export interface SelectionContext {
  /** The first group with an open question per partner, for the "with a question" filter. */
  groupOfPartner: ReadonlyMap<string, string>;
  seeBankDetails: boolean;
  /** The format locale for a booking date; without it the date stays as the data has it. */
  locale?: string;
}

/** The rows behind the total of a filtered list. Their sum is the footer's figure, by construction and by test. */
export function selectionRows(books: Books, target: SelectionTarget, context: SelectionContext): SelectionRows {
  const currency = books.baseCurrency;
  const sum = (rows: SelectionRow[]): CentsAmount => ({ cents: sumCents(rows.filter((row) => row.inTotal).map((row) => row.money.cents)), currency });
  let rows: SelectionRow[];
  switch (target.screen) {
    case 'invoices':
      rows = sortInvoices(applyInvoiceFilter(books.invoices, target.filter)).map((invoice) => ({
        key: invoice.id,
        label: invoice.id,
        sub: invoice.partner_name,
        money: { cents: toCents(invoice.payment.open.amount), currency: invoice.payment.open.currency },
        inTotal: invoice.payment.open.currency === currency,
        target: { kind: 'invoice', id: invoice.id },
      }));
      break;
    case 'bank':
      rows = sortTransactions(applyBankFilter(books, target.filter, context.seeBankDetails)).map((transaction) => ({
        key: transaction.id,
        label: transaction.id,
        sub: context.locale ? (formatDate(transaction.booking_date, context.locale) ?? transaction.booking_date) : transaction.booking_date,
        money: { cents: toCents(transaction.amount.amount), currency: transaction.amount.currency },
        inTotal: transaction.amount.currency === currency,
        target: { kind: 'transaction', id: transaction.id },
      }));
      break;
    case 'accounts': {
      const side = target.measure === 'credit' ? 'credit' : 'debit';
      rows = applyAccountFilter(accountRows(books, target.filter), target.filter).map((row) => ({
        key: row.account,
        label: row.account,
        sub: row.name,
        money: { cents: row[side], currency },
        inTotal: true,
        target: { kind: 'account', id: row.account },
      }));
      break;
    }
    case 'customers':
    case 'suppliers': {
      const type = target.screen === 'customers' ? 'customer' : 'supplier';
      rows = applyPartnerFilter(partnerRows(books, type, context.groupOfPartner, target.filter), target.filter).map((row) => ({
        key: row.id,
        label: row.name,
        sub: row.id,
        money: { cents: row.open, currency },
        inTotal: true,
        target: { kind: 'partner', id: row.id, dateFrom: target.filter.dateFrom, dateTo: target.filter.dateTo },
      }));
      break;
    }
    case 'vat': {
      const only = target.measure === 'output' || target.measure === 'input' ? target.measure : undefined;
      rows = vatInvoices(books, target.filter, only).map(({ invoice, vat }) => ({
        key: invoice.id,
        label: invoice.id,
        sub: invoice.partner_name,
        money: { cents: vat, currency },
        inTotal: true,
        target: { kind: 'invoice', id: invoice.id },
      }));
      break;
    }
  }
  return { rows, total: sum(rows) };
}

export interface PartnerOpen {
  /** The open invoices (receivable invoices of a customer, payable invoices of a supplier), in the base currency. */
  invoices: { id: string; partnerId: string; open: CentsAmount }[];
  /** Open credit notes of the partner: listed, not in the total, as on the home. */
  creditNotes: { id: string; partnerId: string; open: CentsAmount }[];
  total: CentsAmount;
  /** Open amounts in another currency, left out of the total. */
  otherCurrency: number;
}

/** What a partner has open, as the Customers and Suppliers screens add it up. Undefined for a partner the books don't have. */
export function partnerOpen(books: Books, target: PartnerTarget): PartnerOpen | undefined {
  const partner = books.partnerById.get(target.id);
  if (!partner) return undefined;
  const currency = books.baseCurrency;
  const invoices = (books.invoicesByPartner.get(partner.id) ?? []).filter((invoice) => inDates(invoice.date, target.dateFrom, target.dateTo));
  const open = (invoice: (typeof invoices)[number]) => ({ id: invoice.id, partnerId: partner.id, open: { cents: toCents(invoice.payment.open.amount), currency: invoice.payment.open.currency } });
  // The same rule as openItemsOf: receivables are a customer's invoices only (credit notes are listed apart); payables are every payable.
  const counted = invoices.filter((invoice) => (partner.type === 'customer' ? invoice.direction === 'receivable' && invoice.type === 'invoice' : invoice.direction === 'payable'));
  const inBase = counted.filter((invoice) => invoice.payment.open.currency === currency).map(open).filter((line) => line.open.cents > 0);
  return {
    invoices: inBase,
    creditNotes: invoices.filter((invoice) => invoice.type === 'credit_note' && invoice.payment.open.currency === currency).map(open).filter((line) => line.open.cents > 0),
    total: { cents: sumCents(inBase.map((line) => line.open.cents)), currency },
    otherCurrency: counted.filter((invoice) => invoice.payment.open.currency !== currency && toCents(invoice.payment.open.amount) > 0).length,
  };
}
