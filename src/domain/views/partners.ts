// Finding partners in a sentence: by id ("K00059") or by name, forgiving of case, accents, spelling
// slips and legal form. A name that fits several partners is never settled by the parser.
import { JOIN_WORDS, LEGAL_FORMS, LIST_ONLY_WORDS } from './lexicon';
import { norm, tokenize, wordMatch, type Token } from './text';
import type { ViewContext } from './types';

interface IndexedPartner {
  id: string;
  /** The name's words without legal forms and joining words. */
  core: string[];
  legal: string[];
}

export interface PartnerIndex {
  partners: IndexedPartner[];
  ids: Map<string, string>;
}

export function indexPartners(partners: ViewContext['partners']): PartnerIndex {
  const indexed = partners.map((p) => {
    const words = tokenize(p.name)
      .filter((t) => t.kind === 'word' || t.kind === 'number')
      .map((t) => t.norm);
    const legal = words.filter((w) => LEGAL_FORMS.has(w));
    let core = words.filter((w) => !LEGAL_FORMS.has(w) && !JOIN_WORDS.has(w));
    if (core.length === 0) core = words.filter((w) => !JOIN_WORDS.has(w));
    return { id: p.id, core, legal };
  });
  return { partners: indexed, ids: new Map(partners.map((p) => [norm(p.id), p.id])) };
}

export interface NameMatch {
  /** Partners the span fits, after the closest are chosen. One is a match; several are ambiguous. */
  candidates: string[];
}

/** Level of a span against one partner: 0 no match, 1 with a spelling slip, 2 exact words; `whole` when it is the whole name. */
function fit(span: string[], partner: IndexedPartner): { level: 0 | 1 | 2; whole: boolean } {
  const free = [...partner.core];
  let level: 0 | 1 | 2 = 2;
  for (const word of span) {
    let best = -1;
    let bestScore = 0;
    free.forEach((candidate, index) => {
      const score = wordMatch(word, candidate);
      if (score > bestScore) {
        best = index;
        bestScore = score;
      }
    });
    if (best < 0) return { level: 0, whole: false };
    free.splice(best, 1);
    if (bestScore === 1) level = 1;
  }
  return { level, whole: level === 2 && free.length === 0 };
}

/**
 * Which partners a written name fits. Legal forms the sentence gives narrow the choice when that
 * leaves someone ("schneider gmbh"); exact words beat spelling slips; a partner whose whole name is
 * the span beats partners that merely contain it. Anything still shared by several is returned as is.
 */
export function matchName(index: PartnerIndex, span: string[], legal: string[]): NameMatch | null {
  if (span.length === 0) return null;
  let fits = index.partners
    .map((partner) => ({ partner, ...fit(span, partner) }))
    .filter((f) => f.level > 0);
  if (fits.length === 0) return null;
  if (legal.length > 0) {
    const same = fits.filter((f) => legal.every((l) => f.partner.legal.includes(l)));
    if (same.length > 0) fits = same;
  }
  if (fits.some((f) => f.level === 2)) fits = fits.filter((f) => f.level === 2);
  const whole = fits.filter((f) => f.whole);
  if (whole.length > 0) fits = whole;
  return { candidates: fits.map((f) => f.partner.id) };
}

export interface PartnerSpan {
  first: number;
  last: number;
  candidates: string[];
  /** The words that carry the name and the legal forms written, to match again against fewer partners. `null` for an id. */
  written: { content: string[]; legal: string[] } | null;
}

/** The index with only the partners of one type kept. */
export function restrictIndex(index: PartnerIndex, ids: Set<string>): PartnerIndex {
  return { partners: index.partners.filter((p) => ids.has(p.id)), ids: index.ids };
}

const MAX_SPAN = 8;

/**
 * Walks the free tokens and takes, at each place, the longest run of words that fits at least one
 * partner. `canStart` keeps names from starting on a word the parser already knows ("invoices", "paid").
 */
export function findPartners(tokens: Token[], index: PartnerIndex, canStart: (token: Token) => boolean): PartnerSpan[] {
  const found: PartnerSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const start = tokens[i];
    if (start.used || (start.kind !== 'word' && start.kind !== 'number') || !canStart(start)) {
      i++;
      continue;
    }
    // A partner id on its own.
    const id = index.ids.get(start.norm);
    if (id !== undefined) {
      found.push({ first: i, last: i, candidates: [id], written: null });
      i++;
      continue;
    }
    let taken = false;
    for (let end = Math.min(tokens.length - 1, i + MAX_SPAN); end >= i; end--) {
      const run = tokens.slice(i, end + 1);
      if (run.some((t) => t.used || t.kind === 'separator' || t.kind === 'quote' || t.kind === 'date')) continue;
      const last = run[run.length - 1];
      if (last.kind !== 'word' && last.kind !== 'number') continue;
      // A list: "A and B", "A, B or C". A name neither ends on a list word nor holds "or"/"oder", so cut there.
      if (JOIN_WORDS.has(last.norm) || LIST_ONLY_WORDS.has(last.norm) || run.some((t) => LIST_ONLY_WORDS.has(t.norm))) continue;
      if (run.some((t) => t.kind === 'symbol' && t.norm !== '&' && t.norm !== '-' && t.norm !== '–')) continue;
      const words = run.filter((t) => t.kind === 'word' || t.kind === 'number').map((t) => t.norm);
      const legal = words.filter((w) => LEGAL_FORMS.has(w));
      const content = words.filter((w) => !LEGAL_FORMS.has(w) && !JOIN_WORDS.has(w));
      if (content.length === 0) continue;
      const match = matchName(index, content, legal);
      if (!match) continue;
      found.push({ first: i, last: end, candidates: match.candidates, written: { content, legal } });
      i = end + 1;
      taken = true;
      break;
    }
    if (!taken) i++;
  }
  return found;
}
