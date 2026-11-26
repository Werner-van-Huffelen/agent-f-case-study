import type { Decision } from '../../src/data/types';
import { buildBooks, loadBooks, type Books, type EngineData } from '../../src/domain/books';

let cached: Books | undefined;

/** The real books, loaded once per test file. */
export async function books(): Promise<Books> {
  cached ??= await loadBooks();
  return cached;
}

/** A copy of the engine data with changes applied, rebuilt into books. Never touches the real data. */
export async function booksWith(change: (data: EngineData) => void): Promise<Books> {
  const real = await books();
  const data: EngineData = structuredClone({
    summary: real.summary,
    invoices: real.invoices,
    bankTransactions: real.bankTransactions,
    decisions: real.decisions,
    partners: real.partners,
    accounts: real.accounts,
  });
  change(data);
  return buildBooks(data);
}

/** A made-up decision of a type the engine doesn't produce today. No real partner or record. */
export function unknownDecision(id: string, type: string): Decision {
  return {
    id,
    type: type as Decision['type'],
    status: 'open',
    title: 'Made-up question',
    question: 'Made-up question for a test',
    options: [{ id: 'yes', label: 'Yes', effect: 'Something happens.' }],
    suggested_option: 'yes',
    amount_affected: null,
    references: [],
  };
}

export const STRING_KEY = /^[a-z][A-Za-z]*(\.[a-z][A-Za-z0-9]*)+$/;
