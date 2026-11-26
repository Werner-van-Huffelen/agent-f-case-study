// The product's API, as far as the app is concerned. Each function is one endpoint and returns what
// that endpoint would return; today the answer comes from the engine's JSON files, imported statically
// so it works in both Vite and Vitest. The rest of the app calls only these functions, so a real API
// can replace this file without touching anything else.
import accountsJson from '../../engine-output/accounts.json';
import bankTransactionsJson from '../../engine-output/bank_transactions.json';
import decisionsJson from '../../engine-output/decisions.json';
import invoicesJson from '../../engine-output/invoices.json';
import partnersJson from '../../engine-output/partners.json';
import summaryJson from '../../engine-output/summary.json';
import type { Account, BankTransaction, Decision, Invoice, Partner, Summary } from './types';

// The JSON files are inferred as wide literal types; the hand-written types are the contract.
const summary = summaryJson as unknown as Summary;
const invoices = invoicesJson as unknown as Invoice[];
const bankTransactions = bankTransactionsJson as unknown as BankTransaction[];
const decisions = decisionsJson as unknown as Decision[];
const partners = partnersJson as unknown as Partner[];
const accounts = accountsJson as unknown as Account[];

// Callers get copies, so nothing a screen does to a result can change what the next call returns.
const copy = <T>(value: T): T => structuredClone(value);

const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]));

export async function getSummary(): Promise<Summary> {
  return copy(summary);
}

export async function getInvoices(): Promise<Invoice[]> {
  return copy(invoices);
}

/** Resolves to `undefined` when there is no invoice with that id. */
export async function getInvoice(id: string): Promise<Invoice | undefined> {
  const invoice = invoiceById.get(id);
  return invoice === undefined ? undefined : copy(invoice);
}

export async function getBankTransactions(): Promise<BankTransaction[]> {
  return copy(bankTransactions);
}

export async function getDecisions(): Promise<Decision[]> {
  return copy(decisions);
}

export async function getPartners(): Promise<Partner[]> {
  return copy(partners);
}

export async function getAccounts(): Promise<Account[]> {
  return copy(accounts);
}
