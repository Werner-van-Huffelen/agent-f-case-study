// Text handling for the view parser: folding case and accents, cutting a sentence into tokens that
// remember where they were written, and measuring how close two spellings are.

/** Lower case, accents and umlauts removed, ß as ss: "Müller" and "muller" fold to the same text. */
export function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss');
}

export type TokenKind = 'word' | 'number' | 'symbol' | 'separator' | 'quote' | 'date';

export interface Token {
  /** As written. */
  text: string;
  /** Folded; for a word also without dots ("e.K." gives "ek"). */
  norm: string;
  kind: TokenKind;
  /** Offsets in the sentence. */
  start: number;
  end: number;
  /** Set once a pass has made sense of it. */
  used: boolean;
}

const TOKEN_RE = new RegExp(
  [
    String.raw`(?<quote>"[^"]+"|“[^”]+”|„[^“”]+[“”])`,
    String.raw`(?<date>\d{4}-\d{2}-\d{2}(?!\d)|\d{4}-\d{2}(?![\d-])|\d{1,2}\.\d{1,2}\.(?:\d{4}(?!\d))?|\d{1,2}/\d{1,2}/\d{4}(?!\d))`,
    String.raw`(?<number>\d+(?:[.,']\d+)*)`,
    String.raw`(?<word>\p{L}[\p{L}\p{N}]*(?:[.'’]\p{L}[\p{L}\p{N}]*)*\.?)`,
    String.raw`(?<symbol>>=|<=|[<>≥≤€$£&–—-])`,
    String.raw`(?<separator>[,;])`,
  ].join('|'),
  'gu',
);

/**
 * Cuts a sentence into quotes, dates, numbers, words, symbols and separators. Punctuation that carries
 * no meaning (full stops, question marks, brackets) is not a token. `Token.used` starts false.
 */
export function tokenize(sentence: string): Token[] {
  const tokens: Token[] = [];
  for (const match of sentence.matchAll(TOKEN_RE)) {
    const groups = match.groups ?? {};
    const kind = (['quote', 'date', 'number', 'word', 'symbol', 'separator'] as const).find((k) => groups[k] !== undefined);
    if (kind === undefined) continue;
    const text = match[0];
    const start = match.index ?? 0;
    const folded = norm(text);
    tokens.push({
      text,
      norm: kind === 'word' ? folded.replace(/\./g, '') : kind === 'quote' ? folded.slice(1, -1) : folded,
      kind,
      start,
      end: start + text.length,
      used: false,
    });
  }
  return tokens;
}

/** The text of a quote token without its quote marks, as written. */
export function unquote(token: Token): string {
  return token.text.slice(1, -1).trim();
}

/** Edit distance between two short strings (insert, delete, replace, swap of two letters). */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * How well a written word matches a known one: 2 for the same word, 1 for a spelling slip (one letter
 * wrong, missing, extra or swapped; two for long words), 0 for no match. Short words never match loosely.
 */
export function wordMatch(written: string, known: string): 0 | 1 | 2 {
  if (written === known) return 2;
  if (written.length < 5 || known.length < 4) return 0;
  if (written[0] !== known[0]) return 0;
  if (/\d/.test(written) || /\d/.test(known)) return 0;
  const allowed = written.length >= 9 ? 2 : 1;
  return distance(written, known) <= allowed ? 1 : 0;
}

/** The sentence between two tokens, as written. */
export function sourceOf(sentence: string, first: Token, last: Token = first): string {
  return sentence.slice(first.start, last.end);
}
