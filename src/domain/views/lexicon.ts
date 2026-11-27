// The words the parser knows, in English and German, all folded (no capitals, no umlauts: "für" is
// "fur"; both "fuer" and "fur" are listed where people type either). The customer's own words come from
// the profile and are added on top (`buildPhrases`).
import type { DecisionType } from '../../data/types';
import type { BankStatus, InvoiceKind, InvoiceStatus, QuestionStatus, ViewTarget } from './types';
import { norm } from './text';

export type Effect =
  | { type: 'noun'; target: ViewTarget; kind?: InvoiceKind }
  /** "companies", "partners": says what the names after it are, nothing more. */
  | { type: 'marker'; leans?: 'customers' | 'suppliers' }
  | { type: 'status'; status: InvoiceStatus | BankStatus | QuestionStatus }
  | { type: 'questionType'; questionType: DecisionType }
  | { type: 'kindOnly'; kind: InvoiceKind };

export interface Phrase {
  words: string[];
  effect: Effect;
}

const phrases: Phrase[] = [];
function add(effect: Effect, ...texts: string[]): void {
  for (const text of texts) phrases.push({ words: text.split(' '), effect });
}

// ---- targets ------------------------------------------------------------------------------------

add({ type: 'noun', target: 'invoices' }, 'invoice', 'invoices', 'rechnung', 'rechnungen');
add({ type: 'noun', target: 'invoices', kind: 'sales' }, 'sales invoice', 'sales invoices', 'receivable', 'receivables', 'forderung', 'forderungen', 'ausgangsrechnung', 'ausgangsrechnungen', 'kundenrechnung', 'kundenrechnungen', 'verkaufsrechnung', 'verkaufsrechnungen');
add({ type: 'noun', target: 'invoices', kind: 'supplier' }, 'purchase invoice', 'purchase invoices', 'payable', 'payables', 'verbindlichkeit', 'verbindlichkeiten', 'eingangsrechnung', 'eingangsrechnungen', 'lieferantenrechnung', 'lieferantenrechnungen');
add({ type: 'noun', target: 'invoices', kind: 'credit_notes' }, 'credit note', 'credit notes', 'credit memo', 'credit memos', 'gutschrift', 'gutschriften');
add({ type: 'noun', target: 'bank_transactions' }, 'bank', 'bank transaction', 'bank transactions', 'bank payment', 'bank payments', 'bank statement', 'bank statements', 'banktransaktion', 'banktransaktionen', 'bankumsatz', 'bankumsatze', 'bankumsaetze', 'transaction', 'transactions', 'payment', 'payments', 'transaktion', 'transaktionen', 'zahlung', 'zahlungen', 'zahlungseingang', 'zahlungseingange', 'zahlungseingaenge', 'bankbuchung', 'bankbuchungen', 'kontoauszug', 'kontoauszuge', 'kontoauszuege');
add({ type: 'noun', target: 'accounts' }, 'account', 'accounts', 'konto', 'konten', 'kontenplan', 'chart of accounts', 'sachkonto', 'sachkonten');
add({ type: 'noun', target: 'customers' }, 'customer', 'customers', 'client', 'clients', 'kunde', 'kunden', 'debitor', 'debitoren');
add({ type: 'noun', target: 'suppliers' }, 'supplier', 'suppliers', 'vendor', 'vendors', 'lieferant', 'lieferanten', 'kreditor', 'kreditoren');
add({ type: 'noun', target: 'vat' }, 'vat', 'mwst', 'ust', 'umsatzsteuer', 'vorsteuer', 'mehrwertsteuer', 'value added tax', 'sales tax', 'tax', 'steuer', 'steuern');
add({ type: 'noun', target: 'questions' }, 'question', 'questions', 'review question', 'review questions', 'decision', 'decisions', 'frage', 'fragen', 'ruckfrage', 'ruckfragen', 'rueckfrage', 'rueckfragen', 'entscheidung', 'entscheidungen');

add({ type: 'marker' }, 'company', 'companies', 'firm', 'firms', 'partner', 'partners', 'business', 'businesses', 'firma', 'firmen', 'unternehmen', 'partnern', 'geschaftspartner', 'geschaeftspartner');

// ---- status -------------------------------------------------------------------------------------

add({ type: 'status', status: 'open' }, 'open', 'unpaid', 'outstanding', 'offen', 'offene', 'offenen', 'offener', 'unbezahlt', 'unbezahlte', 'unbezahlten', 'ausstehend', 'ausstehende', 'ausstehenden');
add({ type: 'status', status: 'paid' }, 'paid', 'fully paid', 'settled', 'bezahlt', 'bezahlte', 'bezahlten', 'beglichen', 'beglichene', 'beglichenen');
add(
  { type: 'status', status: 'no_payment_found' },
  'no payment found yet', 'no payment found', 'no payment yet', 'without payment', 'without payments', 'overdue', 'past due',
  'ueberfallig', 'uberfallig', 'ueberfaellig', 'ueberfaellige', 'ueberfalligen', 'uberfallige', 'uberfalligen',
  'noch keine zahlung', 'noch keine zahlung gefunden', 'keine zahlung gefunden', 'kein zahlungseingang', 'noch kein zahlungseingang', 'ohne zahlung', 'ohne zahlungseingang',
);
add({ type: 'status', status: 'matched' }, 'matched', 'abgeglichen', 'abgeglichene', 'abgeglichenen', 'zugeordnet', 'zugeordnete', 'zugeordneten');
add(
  { type: 'status', status: 'unmatched' },
  'unmatched', 'not matched', 'without match', 'nicht zugeordnet', 'nicht zugeordnete', 'nicht zugeordneten', 'nicht abgeglichen', 'nicht abgeglichene', 'nicht abgeglichenen',
  'unzugeordnet', 'unzugeordnete', 'unzugeordneten', 'ohne zuordnung',
);
add({ type: 'status', status: 'corrected' }, 'corrected', 'revised', 'korrigiert', 'korrigierte', 'korrigierten', 'berichtigt', 'berichtigte', 'berichtigten');
add(
  { type: 'status', status: 'waiting_on_question' },
  'waiting on a question', 'waiting for a question', 'waiting on question', 'waiting on questions', 'waiting on an answer', 'awaiting a question',
  'with an open question', 'with open questions', 'with a question', 'with questions', 'with a pending question',
  'wartet auf eine frage', 'warten auf eine frage', 'wartend auf eine frage', 'mit offener frage', 'mit offenen fragen', 'mit einer offenen frage', 'mit frage', 'mit fragen', 'mit einer frage', 'mit rueckfrage', 'mit ruckfrage', 'mit einer rueckfrage', 'mit einer ruckfrage',
);

// ---- review question types (only meaningful on the questions target) ----------------------------

add({ type: 'questionType', questionType: 'overpayment' }, 'overpayment', 'overpayments', 'ueberzahlung', 'ueberzahlungen', 'uberzahlung', 'uberzahlungen');
add({ type: 'questionType', questionType: 'unexplained_refund' }, 'refund', 'refunds', 'unexplained refund', 'unexplained refunds', 'erstattung', 'erstattungen', 'rueckerstattung', 'rueckerstattungen', 'ruckerstattung', 'ruckerstattungen');
add({ type: 'questionType', questionType: 'possible_duplicate_partner' }, 'duplicate', 'duplicates', 'duplicate partner', 'duplicate partners', 'duplikat', 'duplikate', 'dublette', 'dubletten');
add({ type: 'questionType', questionType: 'rounding_difference' }, 'rounding', 'rounding difference', 'rounding differences', 'rundung', 'rundungsdifferenz', 'rundungsdifferenzen');
add({ type: 'questionType', questionType: 'uncertain_classification' }, 'classification', 'uncertain classification', 'uncertain classifications', 'klassifizierung', 'klassifizierungen', 'kontierung', 'kontierungen');
add({ type: 'questionType', questionType: 'unmatched_receipt' }, 'unmatched receipt', 'unmatched receipts', 'receipt', 'receipts', 'beleg', 'belege', 'unzugeordneter beleg', 'unzugeordnete belege');
add({ type: 'questionType', questionType: 'missing_country' }, 'missing country', 'missing countries', 'country', 'fehlendes land', 'fehlende lander', 'fehlende laender');
add({ type: 'questionType', questionType: 'malformed_vat_id' }, 'vat id', 'malformed vat id', 'invalid vat id', 'ust idnr', 'ustid', 'ust id');

// ---- the customer's own words -------------------------------------------------------------------

function forms(word: string): string[][] {
  const words = norm(word).split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length === 0) return [];
  const last = words[words.length - 1];
  const plural = /[^aeiou]y$/.test(last) ? `${last.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(last) ? `${last}es` : `${last}s`;
  const singular = last.endsWith('ies') ? `${last.slice(0, -3)}y` : last.endsWith('s') && !last.endsWith('ss') ? last.slice(0, -1) : last;
  return [...new Set([last, plural, singular])].map((l) => [...words.slice(0, -1), l]);
}

/**
 * The built-in phrases plus the profile's words: "client" and "vendor" become targets, and "client
 * invoices" and "vendor invoices" the sales and supplier families. Longest phrases first.
 */
export function buildPhrases(profileWords: Readonly<Record<string, string>>): Phrase[] {
  const extra: Phrase[] = [];
  const addForms = (word: string | undefined, effect: Effect) => {
    if (!word) return;
    for (const form of forms(word)) extra.push({ words: form, effect });
  };
  const customerWords = ['customer', 'client', 'sales', profileWords.customer].filter((w): w is string => !!w);
  const supplierWords = ['supplier', 'vendor', 'purchase', profileWords.supplier].filter((w): w is string => !!w);
  const invoiceWords = ['invoice', profileWords.invoice].filter((w): w is string => !!w);
  addForms(profileWords.customer, { type: 'noun', target: 'customers' });
  addForms(profileWords.supplier, { type: 'noun', target: 'suppliers' });
  addForms(profileWords.invoice, { type: 'noun', target: 'invoices' });
  for (const c of customerWords) for (const i of invoiceWords) for (const cf of forms(c)) for (const inf of forms(i)) extra.push({ words: [...cf, ...inf], effect: { type: 'noun', target: 'invoices', kind: 'sales' } });
  for (const s of supplierWords) for (const i of invoiceWords) for (const sf of forms(s)) for (const inf of forms(i)) extra.push({ words: [...sf, ...inf], effect: { type: 'noun', target: 'invoices', kind: 'supplier' } });
  return [...phrases, ...extra].sort((a, b) => b.words.length - a.words.length);
}

// ---- words with no meaning of their own ---------------------------------------------------------

/** Function words: articles, prepositions, conjunctions, auxiliaries and pronouns. Ignored silently. */
export const STOP_WORDS = new Set(
  [
    // English
    'a', 'an', 'the', 'of', 'for', 'from', 'in', 'on', 'at', 'by', 'to', 'with', 'and', 'or', 'about', 'into',
    'me', 'my', 'our', 'us', 'i', 'we', 'you', 'it', 'its', 'this', 'these', 'those', 'there',
    'that', 'which', 'who', 'is', 'are', 'was', 'were', 'be', 'been', 'has', 'have', 'had', 'do', 'does',
    'all', 'any', 'every', 'each', 'some', 'as', 'also', 'just', 'only', 'now',
    // German
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines',
    'und', 'oder', 'von', 'vom', 'fur', 'fuer', 'mit', 'zu', 'zum', 'zur', 'bei', 'im', 'am', 'an', 'auf', 'aus',
    'alle', 'allen', 'aller', 'alles', 'jede', 'jeden', 'jedes', 'mir', 'mich', 'uns', 'meine', 'meinen', 'meiner', 'unsere', 'unseren',
    'ist', 'sind', 'war', 'waren', 'hat', 'haben', 'dann', 'auch', 'nur', 'noch', 'dass', 'die', 'welche', 'welcher', 'welches', 'sie', 'es',
  ].map(norm),
);

/** Asking words: "show me", "zeig mir", "please". They say a view is wanted, not which one. */
export const COMMAND_WORDS = new Set(
  ['show', 'list', 'give', 'display', 'find', 'get', 'see', 'open up', 'please', 'zeige', 'zeig', 'zeigen', 'gib', 'gebe', 'liste', 'finde', 'suche', 'anzeigen', 'bitte', 'sehen', 'named', 'called', 'namens', 'genannt'].map(norm),
);

/** Words that mean a number follows or a free-text search starts; kept apart from the stop words. */
export const FREE_TEXT_TRIGGERS: string[][] = [
  ['containing'], ['contains'], ['mentioning'], ['mentions'], ['regarding'], ['about'], ['with', 'text'],
  ['enthalt'], ['enthaelt'], ['enthalten'], ['mit', 'text'], ['zum', 'thema'], ['betreffend'],
];

// ---- decided by ---------------------------------------------------------------------------------

export const DECIDED_BY_PHRASES: string[][] = [
  ['decided', 'by'], ['classified', 'by'], ['booked', 'by'], ['matched', 'by'], ['entschieden', 'von'], ['entschieden', 'durch'],
  ['klassifiziert', 'von'], ['klassifiziert', 'durch'], ['gebucht', 'von'], ['gebucht', 'durch'], ['zugeordnet', 'von'], ['zugeordnet', 'durch'],
];
export const DECIDED_BY_DETERMINERS = new Set(['a', 'an', 'the', 'ein', 'eine', 'einer', 'einem', 'der', 'die', 'das', 'dem', 'durch']);
export const DECIDED_BY_VALUES: Record<string, 'rule' | 'model' | 'person' | 'fuzzy'> = {
  rule: 'rule', rules: 'rule', regel: 'rule', regeln: 'rule', regelwerk: 'rule',
  model: 'model', modell: 'model', ai: 'model', ki: 'model', llm: 'model',
  person: 'person', human: 'person', mensch: 'person', people: 'person', user: 'person', benutzer: 'person', nutzer: 'person',
  fuzzy: 'fuzzy',
};

export const ACCOUNT_WORDS = new Set(['account', 'accounts', 'konto', 'konten', 'sachkonto', 'sachkonten']);
export const LEGAL_FORMS = new Set(['gmbh', 'ag', 'kg', 'ohg', 'ug', 'ek', 'gbr', 'mbh', 'se', 'co', 'inc', 'ltd', 'llc', 'bv', 'sarl', 'sa', 'oy', 'ab', 'srl', 'nv', 'plc', 'kgaa', 'ev', 'eg']);
export const JOIN_WORDS = new Set(['und', 'and', 'et']);
/** Words that separate the items of a list of partners (with commas). `JOIN_WORDS` can also sit inside one name ("Meyer und Söhne"); these two never do. */
export const LIST_ONLY_WORDS = new Set(['or', 'oder']);
