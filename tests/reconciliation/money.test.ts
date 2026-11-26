import { describe, expect, it } from 'vitest';
import { formatMoney, fromCents, sumCents, toCents } from '../../src/data/money';

describe('toCents', () => {
  it('parses decimal strings to integer cents', () => {
    expect(toCents('24929183.08')).toBe(2492918308);
    expect(toCents('0.01')).toBe(1);
    expect(toCents('100')).toBe(10000);
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('0.00')).toBe(0);
  });

  it('parses negative amounts', () => {
    expect(toCents('-560940.33')).toBe(-56094033);
    expect(toCents('-0.05')).toBe(-5);
  });

  it('never returns negative zero', () => {
    expect(Object.is(toCents('-0.00'), 0)).toBe(true);
    expect(Object.is(toCents('-0'), 0)).toBe(true);
  });

  it('is exact where binary floats are not', () => {
    expect(toCents('0.1') + toCents('0.2')).toBe(toCents('0.3'));
    expect(toCents('1.15') + toCents('2.30')).toBe(toCents('3.45'));
  });

  it('accepts trailing zeros beyond two decimals, rejects real sub-cent precision', () => {
    expect(toCents('12.3400')).toBe(1234);
    expect(() => toCents('1.005')).toThrow(RangeError);
  });

  it('rejects anything that is not a plain decimal string', () => {
    for (const bad of ['', ' ', 'abc', '1,5', '1.2.3', '1e5', '+1', '.5', '5.', '1 000.00', '--1', '12.3x']) {
      expect(() => toCents(bad), `"${bad}"`).toThrow();
    }
  });

  it('rejects values beyond the safe integer range', () => {
    expect(() => toCents('90071992547409.93')).toThrow(RangeError);
    expect(toCents('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('sumCents', () => {
  it('adds integer cents', () => {
    expect(sumCents([])).toBe(0);
    expect(sumCents([100, 250, -50])).toBe(300);
  });

  it('sums decimal strings without drift over many items', () => {
    const tenCents = Array.from({ length: 1000 }, () => toCents('0.10'));
    expect(sumCents(tenCents)).toBe(toCents('100.00'));
  });

  it('refuses non-integer input and results outside the safe range', () => {
    expect(() => sumCents([1.5])).toThrow();
    expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
  });
});

describe('fromCents', () => {
  it('turns integer cents back into a decimal string', () => {
    expect(fromCents(2492918308)).toBe('24929183.08');
    expect(fromCents(-56094033)).toBe('-560940.33');
    expect(fromCents(5)).toBe('0.05');
    expect(fromCents(0)).toBe('0.00');
  });

  it('round-trips with toCents', () => {
    for (const v of ['0.00', '0.01', '-0.01', '999978.99', '-560940.33', '24929183.08']) {
      expect(fromCents(toCents(v))).toBe(v);
    }
  });

  it('refuses non-integers', () => {
    expect(() => fromCents(1.5)).toThrow();
  });
});

describe('formatMoney', () => {
  // Intl uses a no-break space (U+00A0) in de-DE and sometimes a narrow one; normalise for comparison.
  const plain = (s: string) => s.replace(/[  ]/g, ' ');

  it('formats EUR in de-DE', () => {
    expect(plain(formatMoney(2492918308, 'EUR', 'de-DE'))).toBe('24.929.183,08 €');
    expect(plain(formatMoney(5, 'EUR', 'de-DE'))).toBe('0,05 €');
    expect(plain(formatMoney(0, 'EUR', 'de-DE'))).toBe('0,00 €');
  });

  it('formats EUR in en-GB', () => {
    expect(formatMoney(2492918308, 'EUR', 'en-GB')).toBe('€24,929,183.08');
    expect(formatMoney(5, 'EUR', 'en-GB')).toBe('€0.05');
  });

  it('formats negatives in both locales', () => {
    expect(plain(formatMoney(-56094033, 'EUR', 'de-DE'))).toBe('-560.940,33 €');
    expect(formatMoney(-56094033, 'EUR', 'en-GB')).toBe('-€560,940.33');
  });

  it('always shows the currency, also for USD', () => {
    expect(formatMoney(70257669, 'USD', 'en-GB')).toBe('US$702,576.69');
    expect(plain(formatMoney(70257669, 'USD', 'de-DE'))).toBe('702.576,69 $');
  });

  it('is exact for amounts above 2^53 / 100 / 100', () => {
    // the largest amount whose cents are still a safe integer; no float rounding may creep in
    expect(formatMoney(Number.MAX_SAFE_INTEGER, 'EUR', 'en-GB')).toBe('€90,071,992,547,409.91');
  });

  it('rejects non-integer cents', () => {
    expect(() => formatMoney(1.5, 'EUR', 'en-GB')).toThrow();
  });
});
