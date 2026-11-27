import type { Partner } from '../../../src/data/types';
import type { Books } from '../../../src/domain/books';
import { parseView } from '../../../src/domain/views';
import type { ParsedView, ViewContext } from '../../../src/domain/views';
import { loadProfile } from '../../../src/profile';
import { books } from '../fixtures';

export const TODAY = '2026-11-27';

export async function realBooks(): Promise<Books> {
  return books();
}

/** The parser's context from the real books and a customer profile's vocabulary. */
export function contextOf(b: Books, overrides: Partial<ViewContext> = {}): ViewContext {
  const profile = loadProfile('nordlicht');
  return { partners: b.partners, accounts: b.accounts, locale: profile.locale, profileWords: profile.vocabulary, today: TODAY, ...overrides };
}

export function parseWith(b: Books, sentence: string, overrides: Partial<ViewContext> = {}): ParsedView {
  return parseView(sentence, contextOf(b, overrides));
}

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
const LEGAL = new Set(['gmbh', 'ag', 'kg', 'ek', 'ohg', 'ug', 'und', 'and', 'co']);

/** The words of a partner's name that carry the name: no legal forms, no joining words. Independent of the parser. */
export function nameWords(name: string): string[] {
  return fold(name)
    .replace(/e\.\s?k\./g, 'ek')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !LEGAL.has(w));
}

/**
 * Partners that can be told apart by name: every word of their name is used by no other partner and has
 * no spelling-slip neighbour among other partners' words. Picked at runtime, so no name is written here.
 */
export function distinctPartners(b: Books, type: Partner['type'] | null = null, count = 3, needLongWord = false): Partner[] {
  const owners = new Map<string, Set<string>>();
  for (const p of b.partners) for (const w of nameWords(p.name)) owners.set(w, (owners.get(w) ?? new Set()).add(p.id));
  const close = (a: string, c: string) => a !== c && Math.abs(a.length - c.length) <= 2 && a[0] === c[0] && !/\d/.test(a);
  const picked = b.partners.filter((p) => {
    if (type && p.type !== type) return false;
    const words = nameWords(p.name);
    if (words.length === 0 || /(bank|rechnung|invoice|account|konto|payment|zahlung|question|frage|vat|steuer|credit|paid|open|customer|supplier|partner|firma)/.test(words.join(' '))) return false;
    // no other partner's name holds all of this name's words
    const contained = b.partners.some((q) => q.id !== p.id && words.every((w) => nameWords(q.name).includes(w)));
    if (contained) return false;
    // no other partner is spelled almost like this one (every word of its name has a near neighbour elsewhere)
    const neighbours = b.partners.some((q) => q.id !== p.id && words.every((w) => nameWords(q.name).some((o) => o === w || close(w, o))));
    if (neighbours) return false;
    if (needLongWord) return words.some((w) => w.length >= 6 && /^[a-z]+$/.test(w));
    return true;
  });
  return picked.slice(0, count);
}
