// Dates in a sentence: months, quarters, years, days and the words that turn them into ranges
// ("from March to June", "since September", "letztes Quartal"). Integer arithmetic only; nothing here
// reads the clock, so "today" is always passed in.
import type { DateRange } from './types';
import { norm, type Token } from './text';

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

export function parseIso(iso: string): Ymd {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Not an ISO date: ${iso}`);
  return { y: parseInt(match[1], 10), m: parseInt(match[2], 10), d: parseInt(match[3], 10) };
}

export function iso({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Days since 1970-01-01 (proleptic Gregorian), for adding and subtracting days. */
function dayNumber({ y, m, d }: Ymd): number {
  const shifted = m <= 2 ? y - 1 : y;
  const era = Math.floor(shifted / 400);
  const yoe = shifted - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy; // check-allow: calendar days, not money
  return era * 146097 + doe - 719468;
}

function fromDayNumber(n: number): Ymd {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)); // check-allow: calendar days, not money
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

export function addDays(isoDate: string, days: number): string {
  return iso(fromDayNumber(dayNumber(parseIso(isoDate)) + days));
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, januar: 1, jaenner: 1, janner: 1,
  february: 2, feb: 2, februar: 2,
  march: 3, mar: 3, marz: 3, maerz: 3, mrz: 3,
  april: 4, apr: 4,
  may: 5, mai: 5,
  june: 6, jun: 6, juni: 6,
  july: 7, jul: 7, juli: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, okt: 10, oktober: 10,
  november: 11, nov: 11,
  december: 12, dec: 12, dez: 12, dezember: 12,
};

/** Month number for a folded month name in English or German, or 0. */
export function monthNumber(word: string): number {
  return Object.prototype.hasOwnProperty.call(MONTHS, word) ? MONTHS[word] : 0;
}

export const MONTH_WORDS: readonly string[] = Object.keys(MONTHS);

// ---- periods ------------------------------------------------------------------------------------

/** A stretch of the calendar that may or may not name its year. */
type Period =
  | { kind: 'month'; m: number }
  | { kind: 'quarter'; q: number }
  | { kind: 'day'; m: number; d: number }
  | { kind: 'year' };

export interface DateAtom {
  /** First and last token of the expression, as indexes into the token list. */
  start: number;
  length: number;
  period: Period;
  /** Null when the sentence did not name the year. */
  year: number | null;
}

const rangeOf = (period: Period, year: number): { from: string; to: string } => {
  switch (period.kind) {
    case 'month':
      return { from: iso({ y: year, m: period.m, d: 1 }), to: iso({ y: year, m: period.m, d: daysInMonth(year, period.m) }) };
    case 'quarter': {
      const first = (period.q - 1) * 3 + 1;
      const last = first + 2;
      return { from: iso({ y: year, m: first, d: 1 }), to: iso({ y: year, m: last, d: daysInMonth(year, last) }) };
    }
    case 'day': {
      const day = iso({ y: year, m: period.m, d: period.d });
      return { from: day, to: day };
    }
    case 'year':
      return { from: `${String(year).padStart(4, '0')}-01-01`, to: `${String(year).padStart(4, '0')}-12-31` };
  }
};

/**
 * The year a period without a year belongs to: this year, or last year when it has not started yet.
 * "December" typed in November means the December that has been.
 */
function yearlessYear(period: Period, today: string): number {
  const now = parseIso(today);
  return rangeOf(period, now.y).from <= today ? now.y : now.y - 1;
}

export function resolveAtom(atom: DateAtom, today: string): { from: string; to: string } {
  return rangeOf(atom.period, atom.year ?? yearlessYear(atom.period, today));
}

/** Both ends of "from A to B": the end follows the start's year, and moves on a year if it would end before. */
export function resolveSpan(a: DateAtom, b: DateAtom, today: string): { from: string; to: string } | null {
  let from: string;
  let to: string;
  if (a.year !== null && b.year === null) {
    from = rangeOf(a.period, a.year).from;
    let end = rangeOf(b.period, a.year).to;
    if (end < from) end = rangeOf(b.period, a.year + 1).to;
    to = end;
  } else if (a.year === null && b.year !== null) {
    to = rangeOf(b.period, b.year).to;
    let start = rangeOf(a.period, b.year).from;
    if (start > to) start = rangeOf(a.period, b.year - 1).from;
    from = start;
  } else {
    from = resolveAtom(a, today).from;
    const resolvedTo = resolveAtom(b, today).to;
    to = resolvedTo;
    if (a.year === null && b.year === null && to < from) {
      // "from November to February": the end is the next February.
      to = rangeOf(b.period, parseIso(from).y + 1).to;
    }
  }
  return from <= to ? { from, to } : null;
}

// ---- finding dates in tokens --------------------------------------------------------------------

const ORDINAL_SUFFIX = new Set(['st', 'nd', 'rd', 'th']);
const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4,
  erstes: 1, erste: 1, ersten: 1, zweites: 2, zweite: 2, zweiten: 2, drittes: 3, dritte: 3, dritten: 3, viertes: 4, vierte: 4, vierten: 4,
};
const QUARTER_WORDS = new Set(['quarter', 'quartal', 'quartals']);
const LAST_WORDS = new Set([
  'last', 'previous', 'past', 'prior', 'letzte', 'letztes', 'letzten', 'letzter', 'vergangene', 'vergangenes', 'vergangenen', 'vorheriges', 'vorherigen', 'vorherige', 'vorige', 'voriges', 'vorigen',
]);
const THIS_WORDS = new Set([
  'this', 'current', 'dieses', 'diesen', 'diesem', 'dieser', 'diese', 'aktuelles', 'aktuellen', 'aktuelle', 'laufendes', 'laufenden', 'laufende',
]);
const MONTH_UNIT = new Set(['month', 'monat', 'monats']);
const YEAR_UNIT = new Set(['year', 'jahr', 'jahres']);

const quarterOf = (m: number) => Math.floor((m - 1) / 3) + 1;

/** Whether the numeric date order is month first (en-US) or day first (everywhere else). */
function monthFirst(locale: string): boolean {
  return /^en-(us|ca|ph)$/i.test(locale);
}

function dayNumberToken(token: Token | undefined): number {
  if (!token || token.kind !== 'number' || !/^\d{1,2}$/.test(token.norm)) return 0;
  const n = parseInt(token.norm, 10);
  return n >= 1 && n <= 31 ? n : 0;
}

function yearToken(token: Token | undefined): number {
  if (!token || token.kind !== 'number' || !/^\d{4}$/.test(token.norm)) return 0;
  const n = parseInt(token.norm, 10);
  return n >= 1990 && n <= 2100 ? n : 0;
}

const validDay = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

/**
 * Finds the date expressions in the tokens, leaving the keywords ("from", "to", "since") for the range
 * grammar. `blocked(i)` says a token must not start a bare year (it belongs to an amount).
 */
export function findDateAtoms(tokens: Token[], today: string, locale: string, isBareYearBlocked: (index: number) => boolean): DateAtom[] {
  const atoms: DateAtom[] = [];
  const free = (i: number) => i < tokens.length && !tokens[i].used;
  const word = (i: number) => (free(i) && tokens[i].kind === 'word' ? tokens[i].norm : '');
  const nowYear = parseIso(today).y;

  for (let i = 0; i < tokens.length; i++) {
    if (!free(i)) continue;
    const token = tokens[i];
    let atom: DateAtom | null = null;

    if (token.kind === 'date') {
      atom = numericDate(token, i, locale, nowYear);
    } else if (token.kind === 'number') {
      atom = dayFirst(tokens, i, free, word) ?? quarterByNumber(tokens, i, free, word);
      if (!atom) {
        const year = yearToken(token);
        if (year && !isBareYearBlocked(i)) atom = { start: i, length: 1, period: { kind: 'year' }, year };
      }
    } else if (token.kind === 'word') {
      atom = monthFirst_(tokens, i, free, word) ?? quarterByWord(tokens, i, free, word) ?? relative(i, word, today) ?? dayWords(token, i, today);
    }

    if (atom) {
      for (let k = atom.start; k < atom.start + atom.length; k++) tokens[k].used = true;
      atoms.push(atom);
      // The tokens are marked so the amount pass leaves them alone; the grammar claims keywords later.
      i = atom.start + atom.length - 1;
    }
  }
  // Give the tokens back: the grammar marks the ones it consumes.
  for (const atom of atoms) for (let k = atom.start; k < atom.start + atom.length; k++) tokens[k].used = false;
  return atoms;
}

function numericDate(token: Token, i: number, locale: string, nowYear: number): DateAtom | null {
  const text = token.norm;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    const [y, m, d] = [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
    return validDay(y, m, d) ? { start: i, length: 1, period: { kind: 'day', m, d }, year: y } : null;
  }
  match = /^(\d{4})-(\d{2})$/.exec(text);
  if (match) {
    const [y, m] = [parseInt(match[1], 10), parseInt(match[2], 10)];
    return m >= 1 && m <= 12 ? { start: i, length: 1, period: { kind: 'month', m }, year: y } : null;
  }
  match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(text);
  if (match) {
    const d = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const y = match[3] ? parseInt(match[3], 10) : null;
    return validDay(y ?? nowYear, m, d) || (y === null && m === 2 && d === 29) ? { start: i, length: 1, period: { kind: 'day', m, d }, year: y } : null;
  }
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) {
    const first = parseInt(match[1], 10);
    const second = parseInt(match[2], 10);
    const [m, d] = monthFirst(locale) ? [first, second] : [second, first];
    const y = parseInt(match[3], 10);
    return validDay(y, m, d) ? { start: i, length: 1, period: { kind: 'day', m, d }, year: y } : null;
  }
  return null;
}

/** "1 March", "1st March 2026", "1st of March", "1. März". */
function dayFirst(tokens: Token[], i: number, free: (i: number) => boolean, word: (i: number) => string): DateAtom | null {
  const day = dayNumberToken(tokens[i]);
  if (!day) return null;
  let j = i + 1;
  if (ORDINAL_SUFFIX.has(word(j)) && tokens[j].start === tokens[i].end) j++;
  if (word(j) === 'of') j++;
  const m = monthNumber(word(j));
  if (!m) return null;
  j++;
  const year = free(j) ? yearToken(tokens[j]) : 0;
  if (year) j++;
  if (day > daysInMonth(year || 2000, m)) return null;
  return { start: i, length: j - i, period: { kind: 'day', m, d: day }, year: year || null };
}

/** "March", "March 2026", "March 1", "March 1st, 2026". */
function monthFirst_(tokens: Token[], i: number, free: (i: number) => boolean, word: (i: number) => string): DateAtom | null {
  const m = monthNumber(word(i));
  if (!m) return null;
  let j = i + 1;
  const year = free(j) ? yearToken(tokens[j]) : 0;
  if (year) return { start: i, length: 2, period: { kind: 'month', m }, year };
  const day = free(j) ? dayNumberToken(tokens[j]) : 0;
  if (day && day <= daysInMonth(2000, m) + (m === 2 ? 0 : 0)) {
    j++;
    if (ORDINAL_SUFFIX.has(word(j)) && tokens[j].start === tokens[j - 1].end) j++;
    if (free(j) && tokens[j].kind === 'separator' && tokens[j].norm === ',' && yearToken(tokens[j + 1]) && free(j + 1)) j++;
    const y = free(j) ? yearToken(tokens[j]) : 0;
    if (y) j++;
    return { start: i, length: j - i, period: { kind: 'day', m, d: day }, year: y || null };
  }
  return { start: i, length: 1, period: { kind: 'month', m }, year: null };
}

/** "3rd quarter", "3. Quartal", "drittes Quartal 2026". */
function quarterByNumber(tokens: Token[], i: number, free: (i: number) => boolean, word: (i: number) => string): DateAtom | null {
  const q = /^[1-4]$/.test(tokens[i].norm) ? parseInt(tokens[i].norm, 10) : 0;
  if (!q) return null;
  let j = i + 1;
  if (ORDINAL_SUFFIX.has(word(j)) && tokens[j].start === tokens[i].end) j++;
  if (!QUARTER_WORDS.has(word(j))) return null;
  j++;
  const year = free(j) ? yearToken(tokens[j]) : 0;
  if (year) j++;
  return { start: i, length: j - i, period: { kind: 'quarter', q }, year: year || null };
}

/** "Q3", "Q3 2026", "third quarter", "viertes Quartal", "quarter 3". */
function quarterByWord(tokens: Token[], i: number, free: (i: number) => boolean, word: (i: number) => string): DateAtom | null {
  const w = word(i);
  let q = 0;
  let j = i + 1;
  const short = /^q([1-4])$/.exec(w);
  if (short) {
    q = parseInt(short[1], 10);
  } else if (Object.prototype.hasOwnProperty.call(ORDINAL_WORDS, w) && QUARTER_WORDS.has(word(i + 1))) {
    q = ORDINAL_WORDS[w];
    j = i + 2;
  } else if (QUARTER_WORDS.has(w) && free(i + 1) && /^[1-4]$/.test(tokens[i + 1].norm) && tokens[i + 1].kind === 'number') {
    q = parseInt(tokens[i + 1].norm, 10);
    j = i + 2;
  }
  if (!q) return null;
  const year = free(j) ? yearToken(tokens[j]) : 0;
  if (year) j++;
  return { start: i, length: j - i, period: { kind: 'quarter', q }, year: year || null };
}

/** "last quarter", "letztes Quartal", "this month", "dieses Jahr", "last year". */
function relative(i: number, word: (i: number) => string, today: string): DateAtom | null {
  const w = word(i);
  const unit = word(i + 1);
  const isLast = LAST_WORDS.has(w);
  if (!isLast && !THIS_WORDS.has(w)) return null;
  const now = parseIso(today);
  if (QUARTER_WORDS.has(unit)) {
    let q = quarterOf(now.m);
    let y = now.y;
    if (isLast) {
      q -= 1;
      if (q === 0) {
        q = 4;
        y -= 1;
      }
    }
    return { start: i, length: 2, period: { kind: 'quarter', q }, year: y };
  }
  if (MONTH_UNIT.has(unit)) {
    let m = now.m;
    let y = now.y;
    if (isLast) {
      m -= 1;
      if (m === 0) {
        m = 12;
        y -= 1;
      }
    }
    return { start: i, length: 2, period: { kind: 'month', m }, year: y };
  }
  if (YEAR_UNIT.has(unit)) return { start: i, length: 2, period: { kind: 'year' }, year: isLast ? now.y - 1 : now.y };
  return null;
}

function dayWords(token: Token, i: number, today: string): DateAtom | null {
  const now = parseIso(today);
  if (token.norm === 'today' || token.norm === 'heute') return { start: i, length: 1, period: { kind: 'day', m: now.m, d: now.d }, year: now.y };
  if (token.norm === 'yesterday' || token.norm === 'gestern') {
    const day = parseIso(addDays(today, -1));
    return { start: i, length: 1, period: { kind: 'day', m: day.m, d: day.d }, year: day.y };
  }
  return null;
}

// ---- the grammar of ranges ----------------------------------------------------------------------

const FROM_WORDS = new Set(['from', 'since', 'starting', 'seit', 'ab', 'von', 'vom']);
const AFTER_WORDS = new Set(['after', 'nach']);
const BEFORE_WORDS = new Set(['before', 'vor']);
const UNTIL_WORDS = new Set(['until', 'till', 'through', 'thru', 'bis']);
const IN_WORDS = new Set(['in', 'im', 'during', 'for', 'on', 'am', 'fur', 'fuer', 'wahrend', 'waehrend']);
const BETWEEN_WORDS = new Set(['between', 'zwischen']);
const TO_WORDS = new Set(['to', 'until', 'till', 'through', 'thru', 'bis']);
const AND_WORDS = new Set(['and', 'und']);

export interface DateExpression {
  /** The tokens the expression uses, first to last. */
  first: number;
  last: number;
  range: DateRange;
}

/**
 * Turns date atoms and the words around them into ranges. Marks the tokens it uses. Several separate
 * expressions come back in order; the caller decides what to do with a second one.
 */
export function readDateRanges(tokens: Token[], atoms: DateAtom[], today: string): { expressions: DateExpression[]; unresolved: DateAtom[] } {
  const expressions: DateExpression[] = [];
  const unresolved: DateAtom[] = [];
  const atomAt = new Map(atoms.map((a) => [a.start, a]));
  const claim = (from: number, to: number) => {
    for (let k = from; k <= to; k++) tokens[k].used = true;
  };
  const prevWord = (index: number) => (index >= 0 && !tokens[index].used && tokens[index].kind === 'word' ? tokens[index].norm : '');
  const isConnector = (index: number, between: boolean) => {
    const t = tokens[index];
    if (!t || t.used) return false;
    if (t.kind === 'symbol') return t.norm === '-' || t.norm === '–' || t.norm === '—';
    if (t.kind !== 'word') return false;
    return TO_WORDS.has(t.norm) || (between && AND_WORDS.has(t.norm));
  };

  for (const atom of atoms) {
    if (tokens[atom.start].used) continue;
    const afterIndex = atom.start + atom.length;
    const before = prevWord(atom.start - 1);
    const between = BETWEEN_WORDS.has(before);
    const next = atomAt.get(afterIndex + 1);

    if (next && !tokens[next.start].used && isConnector(afterIndex, between)) {
      const span = resolveSpan(atom, next, today);
      if (span) {
        const first = before && (BETWEEN_WORDS.has(before) || FROM_WORDS.has(before)) ? atom.start - 1 : atom.start;
        const last = next.start + next.length - 1;
        claim(first, last);
        expressions.push({ first, last: Math.max(last, afterIndex), range: { from: span.from, to: span.to } });
        continue;
      }
    }

    const resolved = resolveAtom(atom, today);
    let range: DateRange = { from: resolved.from, to: resolved.to };
    let first = atom.start;
    if (FROM_WORDS.has(before)) {
      range = { from: resolved.from, to: null };
      first = atom.start - 1;
    } else if (AFTER_WORDS.has(before)) {
      range = { from: addDays(resolved.to, 1), to: null };
      first = atom.start - 1;
    } else if (BEFORE_WORDS.has(before)) {
      range = { from: null, to: addDays(resolved.from, -1) };
      first = atom.start - 1;
    } else if (UNTIL_WORDS.has(before)) {
      range = { from: null, to: resolved.to };
      first = atom.start - 1;
    } else if (IN_WORDS.has(before)) {
      first = atom.start - 1;
    }
    claim(first, atom.start + atom.length - 1);
    expressions.push({ first, last: atom.start + atom.length - 1, range });
  }
  return { expressions, unresolved };
}

/** True when a token is a month, quarter or date word, so a name never starts there. */
export function isDateWord(folded: string): boolean {
  return monthNumber(folded) > 0 || /^q[1-4]$/.test(folded);
}

export { norm as foldText };
