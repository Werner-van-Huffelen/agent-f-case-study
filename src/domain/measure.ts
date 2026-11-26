// What a decision moves, per linked record, in cents. Shared by the money at stake of a group
// (grouping.ts) and the money at risk of a question (urgency.ts). Never reads `amount_affected`.
import { toCents } from '../data/money';
import type { Decision } from '../data/types';
import {
  currentVersion,
  linkedInvoices,
  partnerOf,
  referencedInvoices,
  referencedTransactions,
  transactionExcess,
  type Books,
  type CentsAmount,
} from './books';
import type { MoneyAtStakeMeasure } from './priority';

/** Amounts per record, keyed by record so a record shared by two decisions counts once. */
export type RecordAmounts = Map<string, CentsAmount>;

export function measureDecision(books: Books, decision: Decision, measure: MoneyAtStakeMeasure): RecordAmounts {
  const out: RecordAmounts = new Map();
  const abs = (cents: number) => Math.abs(cents);
  switch (measure) {
    case 'bookedNet':
      for (const i of referencedInvoices(books, decision)) {
        out.set(`invoice:${i.id}`, { cents: abs(toCents(i.booked.net.amount)), currency: i.booked.net.currency });
      }
      break;
    case 'exportGrossDifference':
      for (const i of referencedInvoices(books, decision)) {
        const version = currentVersion(i);
        if (!version || version.gross_in_export.currency !== i.original.gross.currency) continue;
        const difference = toCents(version.gross_in_export.amount) - toCents(i.original.gross.amount);
        out.set(`invoice:${i.id}`, { cents: abs(difference), currency: i.original.gross.currency });
      }
      break;
    case 'transactionExcess':
      for (const t of referencedTransactions(books, decision)) {
        const excess = transactionExcess(books, t.id);
        if (excess !== undefined) out.set(`transaction:${t.id}`, excess);
      }
      break;
    case 'transactionAmount':
      for (const t of referencedTransactions(books, decision)) {
        out.set(`transaction:${t.id}`, { cents: abs(toCents(t.amount.amount)), currency: t.amount.currency });
      }
      break;
    case 'partnerInvoiceVolume': {
      const partnerId = partnerOf(books, decision);
      for (const i of partnerId === undefined ? [] : (books.invoicesByPartner.get(partnerId) ?? [])) {
        out.set(`invoice:${i.id}`, { cents: abs(toCents(i.booked.gross.amount)), currency: i.booked.gross.currency });
      }
      break;
    }
    case 'linkedRecords':
      for (const i of linkedInvoices(books, decision)) {
        out.set(`invoice:${i.id}`, { cents: abs(toCents(i.booked.gross.amount)), currency: i.booked.gross.currency });
      }
      for (const t of referencedTransactions(books, decision)) {
        out.set(`transaction:${t.id}`, { cents: abs(toCents(t.amount.amount)), currency: t.amount.currency });
      }
      break;
    case 'none':
      break;
  }
  return out;
}
