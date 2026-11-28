// The records an answer can point at (F4, Q10): for a payment that matches no invoice, the open invoices
// it could settle; for a refund no credit note explains, the credit notes it could belong to. Computed
// from the books only, ranked by how well they fit, each with the record ids that are its evidence.
import { toCents } from '../../data/money';
import { referencedTransactions } from '../books';
import type { Books } from '../books';

export type CandidateFit = 'exactAmount' | 'samePartner' | 'sameAmountOtherPartner' | 'possible';

export interface Candidate {
  recordId: string;
  fit: CandidateFit;
  exactAmount: boolean;
  samePartner: boolean;
  /** Days between the payment and the record's date; null when a date is missing. */
  dayGap: number | null;
  /** The records the fit rests on: the payment and the candidate. */
  evidence: { kind: 'invoice' | 'transaction'; id: string }[];
}

/** The kind of record an option needs picked, or null when it needs none. */
export function recordKindFor(decisionType: string, optionId: string): 'invoice' | 'credit_note' | null {
  if (decisionType === 'unmatched_receipt' && optionId === 'assign_invoice') return 'invoice';
  if (decisionType === 'unexplained_refund' && optionId === 'pick_credit_note') return 'credit_note';
  return null;
}

const DAY = 86_400_000;

/** The open records a payment could settle, best fit first (at most `limit`). */
export function candidateRecords(books: Books, decisionId: string, optionId: string, limit = 8): Candidate[] {
  const decision = books.decisionById.get(decisionId);
  if (!decision) return [];
  const kind = recordKindFor(decision.type, optionId);
  const transaction = referencedTransactions(books, decision)[0];
  if (kind === null || !transaction) return [];

  const signed = toCents(transaction.amount.amount);
  const amount = Math.abs(signed);
  const moneyIn = signed > 0;
  const counterparty = transaction.counterparty_name.trim().toLocaleLowerCase();

  const found = books.invoices
    .filter((i) => {
      const settlesWithMoneyIn = (i.direction === 'receivable') === (i.type === 'invoice');
      return i.type === kind && settlesWithMoneyIn === moneyIn && i.payment.open.currency === transaction.currency && toCents(i.payment.open.amount) > 0;
    })
    .map((i): Candidate => {
      const exactAmount = toCents(i.payment.open.amount) === amount;
      const samePartner = i.partner_name.trim().toLocaleLowerCase() === counterparty;
      const gap = Date.parse(transaction.booking_date) - Date.parse(i.date);
      return {
        recordId: i.id,
        fit: exactAmount && samePartner ? 'exactAmount' : samePartner ? 'samePartner' : exactAmount ? 'sameAmountOtherPartner' : 'possible',
        exactAmount,
        samePartner,
        dayGap: Number.isNaN(gap) ? null : Math.abs(gap) / DAY,
        evidence: [
          { kind: 'transaction', id: transaction.id },
          { kind: 'invoice', id: i.id },
        ],
      };
    });

  const rank = (c: Candidate) => (c.exactAmount ? 2 : 0) + (c.samePartner ? 1 : 0);
  return found
    .sort((a, b) => rank(b) - rank(a) || (a.dayGap ?? Infinity) - (b.dayGap ?? Infinity) || (a.recordId < b.recordId ? -1 : 1))
    .slice(0, limit);
}

// ---- matching side by side (decision 165) ------------------------------------------------------------

/** A name without legal forms, punctuation or case, so "Weber Systeme GmbH" and "WEBER SYSTEME" meet. */
export function looseName(name: string): string {
  return name
    .toLocaleLowerCase()
    .replace(/\b(gmbh|ag|kg|e\.?\s?k\.?|ug|ohg|co|mbh|se|ltd|inc|gbr)\b/g, '')
    .replace(/[^a-z0-9äöüß]/g, '');
}

/**
 * The legal form in a name, or null: "GmbH & Co. KG", "GmbH", "AG", "KG", "e.K." are different companies
 * (decision 170), so a loose match never joins two names with different forms.
 */
export function legalForm(name: string): string | null {
  const n = name.toLocaleLowerCase().replace(/\s+/g, ' ');
  if (/gmbh\s*&\s*co\.?\s*kg/.test(n)) return 'gmbh-co-kg';
  for (const [form, re] of [['gmbh', /\bgmbh\b/], ['ag', /\bag\b/], ['kg', /\bkg\b/], ['ek', /\be\.\s?k\.?(?=\s|$)/], ['ug', /\bug\b/], ['ohg', /\bohg\b/], ['se', /\bse\b/]] as const) {
    if (re.test(n)) return form;
  }
  return null;
}

/** The partners whose name loosely matches a bank counterparty (one contains the other, same legal form where both name one), best first. */
export function likelyPartners(books: Books, counterparty: string): string[] {
  const name = looseName(counterparty);
  if (name.length < 3) return [];
  const form = legalForm(counterparty);
  return books.partners
    .filter((p) => {
      const n = looseName(p.name);
      const other = legalForm(p.name);
      if (form !== null && other !== null && form !== other) return false;
      return n.length >= 3 && (n.includes(name) || name.includes(n));
    })
    .sort((a, b) => Math.abs(looseName(a.name).length - name.length) - Math.abs(looseName(b.name).length - name.length))
    .map((p) => p.id);
}
