/** BigInt cents (the parser's) as the integer cents the screens and `Amount` use. Throws outside the safe range instead of rounding. */
export function safeCents(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Amount is outside the safe range');
  return Number(value); // check-allow: BigInt cents converted after the safe-range check above
}
