// The checks before handing the books over (decision 201), computed from the books and the answers given:
// the bank balance the books show, and which months already filed with the tax office the answers change.
import { partnerOf, postingRole, referencedInvoices } from './books';
import type { Books } from './books';
import { decisionEffect } from './effect';
import { toCents } from '../data/money';
import { vatImpact } from './vatImpact';

/**
 * The bank movements the books hold (decision 201): every bank transaction loaded, from the first booking date
 * to the last, and their net in cents. The engine's accounts carry no bank postings, so the check compares a
 * statement's closing minus opening balance with this net, for the same period.
 */
export function bankMovement(books: Books): { from: string; to: string; netCents: number; count: number } | null {
  const transactions = books.bankTransactions;
  if (transactions.length === 0) return null;
  const dates = transactions.map((t) => t.booking_date).sort();
  const netCents = transactions.reduce((sum, t) => sum + toCents(t.amount.amount), 0);
  return { from: dates[0], to: dates[dates.length - 1], netCents, count: transactions.length };
}

/** One month already filed that the answers change: how many answers touch it, and by how much VAT, where an amount moves. */
export interface FiledMonthChange {
  /** YYYY-MM */
  month: string;
  answers: number;
  /** The VAT the answers move in this month, in cents; null when they only settle how VAT is treated. */
  cents: number | null;
}

interface Answer {
  option: string;
  value?: string;
}

/** The accounts VAT is posted to. */
function vatAccounts(books: Books): Set<string> {
  const accounts = new Set<string>();
  for (const invoice of books.invoices) for (const posting of invoice.postings) if (postingRole(invoice, posting) === 'vat') accounts.add(posting.account);
  return accounts;
}

/**
 * The months up to `filedThrough` (YYYY-MM) that the answers change, oldest first. An answer about an invoice
 * counts in that invoice's month; an answer about a partner (a country, a VAT id) counts in each month that
 * partner was invoiced. Only answers that change VAT count (`vatImpact`).
 */
export function filedMonthChanges(books: Books, answers: Readonly<Record<string, Answer>>, filedThrough: string): FiledMonthChange[] {
  const vat = vatAccounts(books);
  const months = new Map<string, { answers: Set<string>; cents: number; amount: boolean }>();
  for (const [decisionId, answer] of Object.entries(answers)) {
    const decision = books.decisionById.get(decisionId);
    if (!decision) continue;
    let effect;
    try {
      effect = decisionEffect(books, decisionId, answer.option, answer.value !== undefined ? { value: answer.value, recordId: answer.value } : {});
    } catch {
      continue;
    }
    const impact = vatImpact(books, effect);
    if (impact === null) continue;
    const cents = effect.totals.filter((t) => t.key === 'accountBalance' && t.account !== undefined && vat.has(t.account)).reduce((sum, t) => sum + (t.after.cents - t.before.cents), 0);
    const partner = partnerOf(books, decision);
    const invoices = referencedInvoices(books, decision);
    const touched = invoices.length > 0 ? invoices : partner ? books.invoicesByPartner.get(partner) ?? [] : [];
    const inFiled = [...new Set(touched.map((i) => i.date.slice(0, 7)).filter((m) => m <= filedThrough))].sort();
    inFiled.forEach((month, index) => {
      const entry = months.get(month) ?? { answers: new Set<string>(), cents: 0, amount: false };
      entry.answers.add(decisionId);
      // An amount is counted once, in the first filed month it touches.
      if (impact === 'amount' && index === 0) {
        entry.cents += cents;
        entry.amount = true;
      }
      months.set(month, entry);
    });
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, entry]) => ({ month, answers: entry.answers.size, cents: entry.amount ? entry.cents : null }));
}
