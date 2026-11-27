// A filter holds BigInt cents, which JSON cannot carry. These two functions write a filter as text
// (amounts as digit strings) and read it back, so a saved view survives a reload.
import type { ViewFilter } from './types';
import { VIEW_TARGETS } from './types';

export function filterToJson(filter: ViewFilter): string {
  return JSON.stringify(filter, (_key, value) => (typeof value === 'bigint' ? { $cents: value.toString() } : value));
}

/** Reads what `filterToJson` wrote. Throws if the text is not a filter. */
export function filterFromJson(json: string): ViewFilter {
  const parsed = JSON.parse(json, (_key, value) => (value !== null && typeof value === 'object' && typeof value.$cents === 'string' ? BigInt(value.$cents) : value)) as ViewFilter;
  if (parsed === null || typeof parsed !== 'object' || !VIEW_TARGETS.includes(parsed.target)) throw new TypeError('Not a view filter');
  return parsed;
}
