// A suggested answer from the data (Q10): for a group of questions, the best answer the books point to,
// with one line on where it comes from and the records it rests on. Nothing here is invented and nothing
// is looked up outside the books: where the data doesn't help, there is no suggestion.
import { toCents } from '../../data/money';
import { domesticCountries, partnerOf, referencedTransactions } from '../books';
import type { Books } from '../books';
import type { DecisionGroup } from '../grouping';
import { candidateRecords } from './candidates';
import { checkVatId } from './input';
import type { GuideParams } from './types';

export type SuggestionKind = 'duplicatePartner' | 'vatPrefix' | 'domesticInvoices' | 'bestMatch' | 'majority' | 'engine';

/** A record the suggestion rests on. Invoices, payments and accounts open in the lineage panel; a partner shows its source row. */
export interface EvidenceRef {
  kind: 'invoice' | 'transaction' | 'account' | 'partner';
  id: string;
}

export interface Suggestion {
  kind: SuggestionKind;
  /** The option to choose. */
  option: string;
  /** What goes with the option: a typed value (a VAT id) or the record picked (an invoice, a credit note). */
  value?: string;
  /** The sentence: a string key with its values. */
  key: string;
  params: GuideParams;
  /** Where it comes from, one line. */
  source: { key: string; params: GuideParams };
  evidence: EvidenceRef[];
  /** How many of the group's questions the answer is for. */
  count: number;
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** The best answer the books point to for the group's open questions, or null when nothing does. */
export function suggestAnswer(books: Books, group: DecisionGroup, openIds: string[]): Suggestion | null {
  const first = openIds.length > 0 ? books.decisionById.get(openIds[0]) : undefined;
  if (!first) return null;
  switch (first.type) {
    case 'malformed_vat_id':
      return vatIdSuggestion(books, openIds[0]);
    case 'missing_country':
      return countrySuggestion(books, openIds[0]);
    case 'unmatched_receipt':
      return matchSuggestion(books, openIds[0], 'assign_invoice', 'invoice');
    case 'unexplained_refund':
      return matchSuggestion(books, openIds[0], 'pick_credit_note', 'creditNote');
    default:
      return majoritySuggestion(books, group, openIds);
  }
}

// ---- a VAT id: the same partner elsewhere in the data -----------------------------------------------

function vatIdSuggestion(books: Books, decisionId: string): Suggestion | null {
  const decision = books.decisionById.get(decisionId)!;
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  if (!partner) return null;
  // Another record of the same partner (same name or same bank account) that carries a VAT id which passes the check.
  const other = books.partners.find((p) => {
    if (p.id === partner.id) return false;
    const same = sameName(p.name, partner.name) || (partner.iban !== '' && p.iban === partner.iban);
    return same && checkVatId(p.vat_id, partner.country).valid;
  });
  if (!other) return null;
  const checked = checkVatId(other.vat_id, partner.country);
  if (!checked.valid) return null;
  return {
    kind: 'duplicatePartner',
    option: 'enter',
    value: checked.value,
    key: 'guide.suggest.duplicatePartner',
    params: { other: other.name, otherId: other.id, vatId: checked.value },
    source: { key: 'guide.source.partnerRow', params: { id: other.id, file: other.source.file, row: other.source.row, load: other.source.load } },
    evidence: [
      { kind: 'partner', id: other.id },
      { kind: 'partner', id: partner.id },
    ],
    count: 1,
  };
}

// ---- a country: from the VAT id, or from the invoices ------------------------------------------------

function countrySuggestion(books: Books, decisionId: string): Suggestion | null {
  const decision = books.decisionById.get(decisionId)!;
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  if (!partner) return null;
  const options = new Set(decision.options.map((o) => o.id));
  const pick = (code: string) => (options.has(code) ? { option: code } : options.has('other') ? { option: 'other', value: code } : null);

  const prefix = partner.vat_id.trim().slice(0, 2).toUpperCase();
  if (/^[A-Z]{2}$/.test(prefix) && checkVatId(partner.vat_id, prefix === 'EL' ? 'GR' : prefix).valid) {
    const answer = pick(prefix);
    if (answer) {
      return {
        kind: 'vatPrefix',
        ...answer,
        key: 'guide.suggest.vatPrefix',
        params: { partner: partner.name, country: prefix },
        source: { key: 'guide.source.vatId', params: { id: partner.id, file: partner.source.file, row: partner.source.row, load: partner.source.load } },
        evidence: [{ kind: 'partner', id: partner.id }],
        count: 1,
      };
    }
  }
  // VAT charged as for a domestic sale on every invoice, and the books know one domestic country.
  const invoices = (books.invoicesByPartner.get(partner.id) ?? []).filter((i) => i.direction === 'receivable');
  const domestic = [...domesticCountries(books)];
  if (invoices.length > 0 && domestic.length === 1 && invoices.every((i) => toCents(i.original.vat.amount) !== 0)) {
    const answer = pick(domestic[0]);
    if (answer) {
      return {
        kind: 'domesticInvoices',
        ...answer,
        key: 'guide.suggest.domesticInvoices',
        params: { partner: partner.name, count: invoices.length, country: domestic[0] },
        source: { key: 'guide.source.invoices', params: { partner: partner.name } },
        evidence: invoices.slice(0, 5).map((i) => ({ kind: 'invoice' as const, id: i.id })),
        count: 1,
      };
    }
  }
  return null;
}

// ---- a payment: the open invoice or credit note that fits --------------------------------------------

function matchSuggestion(books: Books, decisionId: string, option: string, record: 'invoice' | 'creditNote'): Suggestion | null {
  const best = candidateRecords(books, decisionId, option, 1)[0];
  // Only a record that fits on the amount or on the partner is worth suggesting.
  if (!best || (!best.exactAmount && !best.samePartner)) return null;
  const decision = books.decisionById.get(decisionId)!;
  const transaction = referencedTransactions(books, decision)[0];
  return {
    kind: 'bestMatch',
    option,
    value: best.recordId,
    key: `guide.suggest.${record}.${best.fit}`,
    params: { id: best.recordId },
    source: { key: 'guide.source.match', params: { payment: transaction.id, id: best.recordId } },
    evidence: best.evidence,
    count: 1,
  };
}

// ---- everything else: what the engine chose most often --------------------------------------------------

function majoritySuggestion(books: Books, group: DecisionGroup, openIds: string[]): Suggestion | null {
  const counts = new Map<string, number>();
  for (const id of openIds) {
    const suggested = books.decisionById.get(id)?.suggested_option;
    if (suggested) counts.set(suggested, (counts.get(suggested) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (ranked.length === 0) return null;
  const [option, count] = ranked[0];
  const decision = books.decisionById.get(openIds[0])!;
  const label = decision.options.find((o) => o.id === option)?.label ?? option;
  const account = books.accountById.get(option);
  const why = decision.why_suggested;
  if (group.canApplyToAll && openIds.length > 1) {
    return {
      kind: 'majority',
      option,
      key: account ? 'guide.suggest.majority' : 'guide.suggest.agreed',
      params: account ? { option, count, all: openIds.length } : { count, all: openIds.length },
      source: { key: 'guide.source.engine', params: {} },
      evidence: account ? [{ kind: 'account', id: option }] : [],
      count,
    };
  }
  return {
    kind: 'engine',
    option,
    key: why ? 'guide.suggest.engineWhy' : 'guide.suggest.engine',
    params: { option: label, ...(why ? { why } : {}) },
    source: { key: 'guide.source.engine', params: {} },
    evidence: account ? [{ kind: 'account', id: option }] : [],
    count: openIds.length,
  };
}

/** Every string key a suggestion can use, for the key coverage tests. */
export const SUGGESTION_STRING_KEYS: readonly string[] = [
  'guide.suggest.duplicatePartner',
  'guide.suggest.vatPrefix',
  'guide.suggest.domesticInvoices',
  'guide.suggest.invoice.exactAmount',
  'guide.suggest.invoice.samePartner',
  'guide.suggest.invoice.sameAmountOtherPartner',
  'guide.suggest.creditNote.exactAmount',
  'guide.suggest.creditNote.samePartner',
  'guide.suggest.creditNote.sameAmountOtherPartner',
  'guide.suggest.majority',
  'guide.suggest.agreed',
  'guide.suggest.engine',
  'guide.suggest.engineWhy',
  'guide.suggest.none',
  'guide.source.partnerRow',
  'guide.source.vatId',
  'guide.source.invoices',
  'guide.source.match',
  'guide.source.engine',
  'guide.option.useSuggestion',
  'guide.option.openSource',
  'guide.option.lookup',
  'guide.lookup.lead',
  'guide.lookup.needs',
  'guide.lookup.notRun',
];
