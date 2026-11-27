// Amounts in a sentence: "over 100.000 €", "above €100,000", "unter 5.000", "between 1k and 5k".
// Everything is BigInt cents; a number is read from its digits, never through a float.
import type { AmountRange } from './types';
import type { Token } from './text';

const CURRENCY_SYMBOLS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP' };
const CURRENCY_WORDS: Record<string, string> = {
  eur: 'EUR', euro: 'EUR', euros: 'EUR',
  usd: 'USD', dollar: 'USD', dollars: 'USD',
  gbp: 'GBP', pfund: 'GBP', pounds: 'GBP',
  chf: 'CHF', franken: 'CHF',
};
const MULTIPLIERS: Record<string, bigint> = {
  k: 1000n, tsd: 1000n, tausend: 1000n, thousand: 1000n,
  m: 1000000n, mio: 1000000n, mln: 1000000n, million: 1000000n, millionen: 1000000n,
};

const CENTS_PER_UNIT = 100n;

/**
 * The digits of a written number as cents, or null. One separator that is followed by exactly three
 * digits is a thousands separator ("5.000", "5,000"); a last separator followed by one or two digits,
 * or four or more, is the decimal point ("5,50", "1.5"). With both kinds, the last one is the decimal point.
 */
export function numberToCents(text: string, multiplier: bigint = 1n): bigint | null {
  const clean = text.replace(/'/g, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(clean)) return null;
  const parts = clean.split(/[.,]/);
  const separators = [...clean.matchAll(/[.,]/g)].map((m) => m[0]);
  const kinds = new Set(separators);
  let whole = parts[0];
  let fraction = '';
  if (separators.length > 0) {
    const tail = parts[parts.length - 1];
    const grouping = kinds.size === 1 && (separators.length > 1 || (tail.length === 3 && !clean.startsWith('0')));
    if (grouping) {
      if (parts.slice(1).some((g) => g.length !== 3)) return null;
      whole = parts.join('');
    } else {
      if (kinds.size === 1 && separators.length > 1) return null;
      const integerParts = parts.slice(0, -1);
      if (integerParts.slice(1).some((g) => g.length !== 3)) return null;
      whole = integerParts.join('');
      fraction = tail;
    }
  }
  const numerator = BigInt(whole + fraction) * multiplier * CENTS_PER_UNIT;
  const denominator = 10n ** BigInt(fraction.length);
  return numerator % denominator === 0n ? numerator / denominator : null;
}

interface Amt {
  cents: bigint;
  currency: string | null;
  /** Index after the last token used. */
  end: number;
}

const free = (tokens: Token[], i: number) => i < tokens.length && !tokens[i].used;

function currencyAt(tokens: Token[], i: number): string | null {
  if (!free(tokens, i)) return null;
  const t = tokens[i];
  if (t.kind === 'symbol') return CURRENCY_SYMBOLS[t.text] ?? null;
  if (t.kind === 'word') return CURRENCY_WORDS[t.norm] ?? null;
  return null;
}

function amountAt(tokens: Token[], i: number): Amt | null {
  let j = i;
  let currency = currencyAt(tokens, j);
  if (currency) j++;
  if (!free(tokens, j) || tokens[j].kind !== 'number') return null;
  const numberToken = tokens[j];
  j++;
  let multiplier = 1n;
  if (free(tokens, j) && tokens[j].kind === 'word' && Object.prototype.hasOwnProperty.call(MULTIPLIERS, tokens[j].norm)) {
    multiplier = MULTIPLIERS[tokens[j].norm];
    j++;
  }
  const cents = numberToCents(numberToken.norm, multiplier);
  if (cents === null) return null;
  const after = currencyAt(tokens, j);
  if (after) {
    if (currency && currency !== after) return null;
    currency = after;
    j++;
  }
  return { cents, currency, end: j };
}

type Bound = 'gt' | 'gte' | 'lt' | 'lte';

/** Words that start a one-sided amount, longest first. Folded words; symbols as written. */
const TRIGGERS: { words: string[]; bound: Bound }[] = [
  { words: ['more', 'than'], bound: 'gt' },
  { words: ['greater', 'than'], bound: 'gt' },
  { words: ['bigger', 'than'], bound: 'gt' },
  { words: ['larger', 'than'], bound: 'gt' },
  { words: ['higher', 'than'], bound: 'gt' },
  { words: ['mehr', 'als'], bound: 'gt' },
  { words: ['groesser', 'als'], bound: 'gt' },
  { words: ['grosser', 'als'], bound: 'gt' },
  { words: ['over'], bound: 'gt' },
  { words: ['above'], bound: 'gt' },
  { words: ['exceeding'], bound: 'gt' },
  { words: ['ueber'], bound: 'gt' },
  { words: ['uber'], bound: 'gt' },
  { words: ['>'], bound: 'gt' },
  { words: ['at', 'least'], bound: 'gte' },
  { words: ['minimum'], bound: 'gte' },
  { words: ['mindestens'], bound: 'gte' },
  { words: ['ab'], bound: 'gte' },
  { words: ['>='], bound: 'gte' },
  { words: ['≥'], bound: 'gte' },
  { words: ['less', 'than'], bound: 'lt' },
  { words: ['smaller', 'than'], bound: 'lt' },
  { words: ['lower', 'than'], bound: 'lt' },
  { words: ['weniger', 'als'], bound: 'lt' },
  { words: ['kleiner', 'als'], bound: 'lt' },
  { words: ['under'], bound: 'lt' },
  { words: ['below'], bound: 'lt' },
  { words: ['unter'], bound: 'lt' },
  { words: ['<'], bound: 'lt' },
  { words: ['at', 'most'], bound: 'lte' },
  { words: ['up', 'to'], bound: 'lte' },
  { words: ['bis', 'zu'], bound: 'lte' },
  { words: ['maximum'], bound: 'lte' },
  { words: ['hoechstens'], bound: 'lte' },
  { words: ['bis'], bound: 'lte' },
  { words: ['<='], bound: 'lte' },
  { words: ['≤'], bound: 'lte' },
];
const RANGE_STARTS = new Set(['between', 'zwischen', 'from', 'von']);
const RANGE_JOINS = new Set(['and', 'und', 'to', 'bis']);

const emptyRange = (): AmountRange => ({ min: null, max: null, minInclusive: true, maxInclusive: true, currency: null });

export interface AmountExpression {
  first: number;
  last: number;
}

/**
 * Reads amount expressions from the tokens that are still free and merges them into one range.
 * Returns the range, the token spans it used, and the spans it could not merge (a second lower bound,
 * or a currency that disagrees), which the caller reports as unknown.
 */
export function readAmounts(tokens: Token[]): { range: AmountRange | null; spans: AmountExpression[]; rejected: AmountExpression[] } {
  const range = emptyRange();
  const spans: AmountExpression[] = [];
  const rejected: AmountExpression[] = [];
  let found = false;

  const mergeCurrency = (currency: string | null): boolean => {
    if (currency === null) return true;
    if (range.currency !== null && range.currency !== currency) return false;
    range.currency = currency;
    return true;
  };
  const setMin = (cents: bigint, inclusive: boolean): boolean => {
    if (range.min !== null) return false;
    range.min = cents;
    range.minInclusive = inclusive;
    return true;
  };
  const setMax = (cents: bigint, inclusive: boolean): boolean => {
    if (range.max !== null) return false;
    range.max = cents;
    range.maxInclusive = inclusive;
    return true;
  };
  const use = (first: number, last: number) => {
    for (let k = first; k <= last; k++) tokens[k].used = true;
    spans.push({ first, last });
    found = true;
  };

  for (let i = 0; i < tokens.length; i++) {
    if (!free(tokens, i)) continue;
    const t = tokens[i];

    // between 1k and 5k, from 1.000 to 5.000, zwischen 1k und 5k
    if (t.kind === 'word' && RANGE_STARTS.has(t.norm)) {
      const a = amountAt(tokens, i + 1);
      if (a && free(tokens, a.end) && tokens[a.end].kind !== 'number') {
        const joinToken = tokens[a.end];
        const isJoin = (joinToken.kind === 'word' && RANGE_JOINS.has(joinToken.norm)) || (joinToken.kind === 'symbol' && (joinToken.norm === '-' || joinToken.norm === '–'));
        const b = isJoin ? amountAt(tokens, a.end + 1) : null;
        if (b) {
          const lo = a.cents <= b.cents ? a : b;
          const hi = a.cents <= b.cents ? b : a;
          const currency = a.currency ?? b.currency;
          if ((a.currency && b.currency && a.currency !== b.currency) || !mergeCurrency(currency) || range.min !== null || range.max !== null) {
            rejected.push({ first: i, last: b.end - 1 });
          } else {
            setMin(lo.cents, true);
            setMax(hi.cents, true);
            use(i, b.end - 1);
          }
          i = b.end - 1;
          continue;
        }
      }
    }

    // one-sided: over 5k, unter 5.000 €, > 100
    for (const trigger of TRIGGERS) {
      const n = trigger.words.length;
      const matches = trigger.words.every((w, k) => free(tokens, i + k) && (tokens[i + k].kind === 'word' || tokens[i + k].kind === 'symbol') && tokens[i + k].norm === w);
      if (!matches) continue;
      const a = amountAt(tokens, i + n);
      if (!a) break;
      const ok = mergeCurrency(a.currency) && (trigger.bound === 'gt' ? setMin(a.cents, false) : trigger.bound === 'gte' ? setMin(a.cents, true) : trigger.bound === 'lt' ? setMax(a.cents, false) : setMax(a.cents, true));
      if (ok) use(i, a.end - 1);
      else rejected.push({ first: i, last: a.end - 1 });
      i = a.end - 1;
      break;
    }
  }
  return { range: found ? range : null, spans, rejected };
}

/** True when a token sits next to an amount word, so a bare 4-digit number there is not a year. */
export function looksLikeAmountContext(tokens: Token[], index: number): boolean {
  const prev = tokens[index - 1];
  const next = tokens[index + 1];
  const isCurrency = (t: Token | undefined) => !!t && ((t.kind === 'symbol' && t.text in CURRENCY_SYMBOLS) || (t.kind === 'word' && (t.norm in CURRENCY_WORDS || t.norm in MULTIPLIERS)));
  if (isCurrency(prev) || isCurrency(next)) return true;
  if (!prev) return false;
  return TRIGGERS.some((trigger) => {
    const last = trigger.words[trigger.words.length - 1];
    return (prev.kind === 'word' || prev.kind === 'symbol') && prev.norm === last && trigger.words.length === 1;
  }) || (prev.kind === 'word' && ['than', 'als', 'least', 'most'].includes(prev.norm));
}
