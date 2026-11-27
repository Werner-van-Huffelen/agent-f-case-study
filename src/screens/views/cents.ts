import type { ViewFilter } from '../../domain/views';

const fits = (value: bigint): boolean => value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER);

/** Whether a sentence names an amount too large to hold as integer cents. Such an amount can't be filtered on, so the sentence isn't understood. */
export function amountOutOfRange(filter: ViewFilter): boolean {
  const amount = 'amount' in filter ? filter.amount : null;
  return amount !== null && [amount.min, amount.max].some((value) => value !== null && !fits(value));
}

/** BigInt cents (the parser's) as the integer cents the screens and `Amount` use. Throws outside the safe range instead of rounding. */
export function safeCents(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Amount is outside the safe range');
  return Number(value); // check-allow: BigInt cents converted after the safe-range check above
}
