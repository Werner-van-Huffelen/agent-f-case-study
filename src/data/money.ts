// Money maths on integer cents. Amounts arrive as decimal strings ("24929183.08"); they are parsed
// with string and BigInt arithmetic only, never through binary floating point.

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

function assertSafeInteger(value: number, what: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${what} is not a safe integer number of cents: ${value}`);
  }
}

/** Parses a decimal string ("-560940.33") into integer cents. Throws on anything that is not a plain decimal. */
export function toCents(value: string): number {
  const match = typeof value === 'string' ? DECIMAL.exec(value) : null;
  if (!match) throw new TypeError(`Not a decimal amount: ${JSON.stringify(value)}`);
  const [, sign, whole, fraction = ''] = match;
  const extra = fraction.slice(2);
  if (/[1-9]/.test(extra)) {
    throw new RangeError(`Amount has sub-cent precision: ${value}`);
  }
  const cents = BigInt(whole) * 100n + BigInt(fraction.slice(0, 2).padEnd(2, '0'));
  const signed = sign === '-' ? -cents : cents;
  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`Amount is outside the safe range: ${value}`);
  }
  return Number(signed); // check-allow: BigInt cents converted after the safe-range check above
}

/** Adds integer cents. Throws if an input is not an integer or the sum leaves the safe range. */
export function sumCents(values: number[]): number {
  let total = 0;
  for (const value of values) {
    assertSafeInteger(value, 'Input');
    total += value;
    assertSafeInteger(total, 'Sum');
  }
  return total;
}

/** Integer cents back to a decimal string with two decimals ("-560940.33"). */
export function fromCents(cents: number): string {
  assertSafeInteger(cents, 'Value');
  const abs = BigInt(Math.abs(cents));
  const body = `${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
  return cents < 0 ? `-${body}` : body;
}

/**
 * Formats integer cents for display, e.g. `formatMoney(2492918308, 'EUR', 'de-DE')` gives "24.929.183,08 €".
 * The currency is always part of the output. The value goes to Intl as an exact decimal string.
 */
export function formatMoney(cents: number, currency: string, locale: string): string {
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatter.format(fromCents(cents) as unknown as number);
}
