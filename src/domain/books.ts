// The books as the domain sees them: the engine's resources plus the indexes and derived figures every
// domain function needs (account balances, open items, posting roles). Built once from the data
// adapter; every function in src/domain takes it as its first argument, so tests can build books from
// changed copies of the data.
import {
  getAccounts,
  getBankTransactions,
  getDecisions,
  getInvoices,
  getPartners,
  getSummary,
} from '../data/api';
import { sumCents, toCents } from '../data/money';
import type {
  Account,
  BankTransaction,
  Decision,
  HistoryEntry,
  Invoice,
  Partner,
  Posting,
  Summary,
} from '../data/types';

/** An amount in integer cents with its currency. */
export interface CentsAmount {
  cents: number;
  currency: string;
}

export interface EngineData {
  summary: Summary;
  invoices: Invoice[];
  bankTransactions: BankTransaction[];
  decisions: Decision[];
  partners: Partner[];
  accounts: Account[];
}

export interface OpenItems {
  /** Open receivable invoices in the base currency, credit notes not included (as the summary reports it). */
  receivables: number;
  /** Open receivable credit notes in the base currency, as a positive figure. */
  creditNotes: number;
  /** Open payables in the base currency. */
  payables: number;
}

export interface Books extends EngineData {
  baseCurrency: string;
  invoiceById: Map<string, Invoice>;
  transactionById: Map<string, BankTransaction>;
  partnerById: Map<string, Partner>;
  accountById: Map<string, Account>;
  decisionById: Map<string, Decision>;
  invoicesByPartner: Map<string, Invoice[]>;
  /** Balance per account in cents of the base currency: debits minus credits over all postings. */
  accountBalances: Map<string, number>;
  openItems: OpenItems;
}

export function buildBooks(data: EngineData): Books {
  const baseCurrency = data.summary.customer.base_currency;
  const invoicesByPartner = new Map<string, Invoice[]>();
  for (const invoice of data.invoices) {
    const list = invoicesByPartner.get(invoice.partner_id) ?? [];
    list.push(invoice);
    invoicesByPartner.set(invoice.partner_id, list);
  }

  const accountBalances = new Map<string, number>(data.accounts.map((a) => [a.account, 0]));
  for (const invoice of data.invoices) {
    for (const posting of invoice.postings) {
      const current = accountBalances.get(posting.account) ?? 0;
      accountBalances.set(posting.account, sumCents([current, postingBalance(posting)]));
    }
  }

  return {
    ...data,
    baseCurrency,
    invoiceById: new Map(data.invoices.map((i) => [i.id, i])),
    transactionById: new Map(data.bankTransactions.map((t) => [t.id, t])),
    partnerById: new Map(data.partners.map((p) => [p.id, p])),
    accountById: new Map(data.accounts.map((a) => [a.account, a])),
    decisionById: new Map(data.decisions.map((d) => [d.id, d])),
    invoicesByPartner,
    accountBalances,
    openItems: openItemsOf(data.invoices, baseCurrency),
  };
}

/** The real books, from the data adapter. */
export async function loadBooks(): Promise<Books> {
  const [summary, invoices, bankTransactions, decisions, partners, accounts] = await Promise.all([
    getSummary(),
    getInvoices(),
    getBankTransactions(),
    getDecisions(),
    getPartners(),
    getAccounts(),
  ]);
  return buildBooks({ summary, invoices, bankTransactions, decisions, partners, accounts });
}

// ---- figures ------------------------------------------------------------------------------------

/** Debit minus credit of one posting, in cents. */
export function postingBalance(posting: Posting): number {
  return toCents(posting.debit) - toCents(posting.credit);
}

export function openItemsOf(invoices: Invoice[], baseCurrency: string): OpenItems {
  const open = (filter: (i: Invoice) => boolean) =>
    sumCents(
      invoices
        .filter((i) => i.payment.open.currency === baseCurrency && filter(i))
        .map((i) => toCents(i.payment.open.amount)),
    );
  return {
    receivables: open((i) => i.direction === 'receivable' && i.type === 'invoice'),
    creditNotes: open((i) => i.direction === 'receivable' && i.type === 'credit_note'),
    payables: open((i) => i.direction === 'payable'),
  };
}

/** Which open-items figure an invoice counts towards. */
export function openItemsKey(invoice: Invoice): keyof OpenItems {
  if (invoice.direction === 'payable') return 'payables';
  return invoice.type === 'credit_note' ? 'creditNotes' : 'receivables';
}

/**
 * The open amount an invoice would have at a given gross: what is left after what was paid, never
 * below zero. The data holds to this for every invoice (open = max(0, |gross| - paid)).
 */
export function openAt(grossCents: number, paidCents: number): number {
  return Math.max(0, Math.abs(grossCents) - paidCents);
}

/**
 * The role a posting plays on its invoice, read from the invoice itself: the classification account
 * carries the net amount, the posting for the booked gross is the partner's control account
 * (receivables or payables), anything else is VAT.
 */
export type PostingRole = 'net' | 'control' | 'vat';

export function postingRole(invoice: Invoice, posting: Posting): PostingRole {
  if (posting.account === invoice.classification.account) return 'net';
  const amount = toCents(posting.debit) + toCents(posting.credit);
  if (amount === toCents(invoice.booked.gross.amount)) return 'control';
  return 'vat';
}

/** The posting on the partner's control account, if the invoice has one. */
export function controlPosting(invoice: Invoice): Posting | undefined {
  return invoice.postings.find((p) => postingRole(invoice, p) === 'control');
}

/**
 * The version of an invoice that the booked record came from: the history entry with the same load
 * and row as its source. History is in row order, not time order, so this is not always the last one.
 */
export function currentVersion(invoice: Invoice): HistoryEntry | undefined {
  return invoice.history.find((h) => h.load === invoice.source.load && h.row === invoice.source.row);
}

// ---- what a decision is about -------------------------------------------------------------------

export function decisionOrThrow(books: Books, decisionId: string): Decision {
  const decision = books.decisionById.get(decisionId);
  if (!decision) throw new RangeError(`No decision with id ${decisionId}`);
  return decision;
}

export function referencedInvoices(books: Books, decision: Decision): Invoice[] {
  return unique(decision.references.map((r) => r.invoice))
    .map((id) => books.invoiceById.get(id))
    .filter((i): i is Invoice => i !== undefined);
}

export function referencedTransactions(books: Books, decision: Decision): BankTransaction[] {
  return unique(decision.references.map((r) => r.transaction))
    .map((id) => books.transactionById.get(id))
    .filter((t): t is BankTransaction => t !== undefined);
}

/** Ids of the referenced partners that exist. */
export function referencedPartners(books: Books, decision: Decision): string[] {
  return unique(decision.references.map((r) => r.partner)).filter((id) => books.partnerById.has(id));
}

/** Invoices a decision is about: referenced directly, or matched to a referenced transaction. */
export function linkedInvoices(books: Books, decision: Decision): Invoice[] {
  const viaTransactions = referencedTransactions(books, decision).flatMap((t) => t.match?.invoices ?? []);
  const ids = unique([...referencedInvoices(books, decision).map((i) => i.id), ...viaTransactions]);
  return ids.map((id) => books.invoiceById.get(id)).filter((i): i is Invoice => i !== undefined);
}

/** The partner a decision is about: referenced, or the partner of its first linked invoice. */
export function partnerOf(books: Books, decision: Decision): string | undefined {
  return referencedPartners(books, decision)[0] ?? linkedInvoices(books, decision)[0]?.partner_id;
}

/** A supply charged no VAT at all: a 0 % rate and no VAT amount. */
export function isZeroRated(invoice: Invoice): boolean {
  return invoice.original.vat_rate_percent === 0 && toCents(invoice.original.vat.amount) === 0;
}

/**
 * Countries the books treat as domestic: those of partners whose receivables carry VAT. Derived from
 * the data, so no country is assumed.
 */
export function domesticCountries(books: Books): Set<string> {
  const countries = new Set<string>();
  for (const partner of books.partners) {
    if (partner.country === null) continue;
    const invoices = books.invoicesByPartner.get(partner.id) ?? [];
    if (invoices.some((i) => i.direction === 'receivable' && toCents(i.original.vat.amount) !== 0)) {
      countries.add(partner.country);
    }
  }
  return countries;
}

/**
 * What a transaction paid beyond the gross of the invoices it is matched to, in the transaction's
 * currency. Undefined when it matches nothing or an invoice in another currency.
 */
export function transactionExcess(books: Books, transactionId: string): CentsAmount | undefined {
  const t = books.transactionById.get(transactionId);
  const invoices = (t?.match?.invoices ?? []).map((id) => books.invoiceById.get(id));
  if (!t || invoices.length === 0) return undefined;
  if (invoices.some((i) => i === undefined || i.original.gross.currency !== t.currency)) return undefined;
  const gross = sumCents(invoices.map((i) => toCents(i!.original.gross.amount)));
  return { cents: toCents(t.amount.amount) - gross, currency: t.currency };
}

export function unique(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== undefined))];
}
