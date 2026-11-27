import { useCallback, useSyncExternalStore } from 'react';

/**
 * One typed filter object per screen, held outside the screen so anything can set it: the arrival
 * overview, a link, the chat overlay's sentence parser. The screen reads it, its controls and chips write it.
 */
export interface FilterStore<F extends object> {
  get: () => F;
  /** Merges a patch; a key set to `undefined` is removed. Or replaces the filter with what a function returns. */
  set: (next: Partial<F> | ((current: F) => F)) => void;
  /** Back to where the screen starts. */
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
}

export function createFilterStore<F extends object>(initial: F): FilterStore<F> {
  let current = initial;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    get: () => current,
    set(next) {
      if (typeof next === 'function') current = next(current);
      else {
        const merged = { ...current, ...next } as Record<string, unknown>;
        for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
        current = merged as F;
      }
      emit();
    },
    reset() {
      current = initial;
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The filter, and how to change it. */
export function useFilter<F extends object>(store: FilterStore<F>): [F, FilterStore<F>['set']] {
  const filter = useSyncExternalStore(store.subscribe, store.get, store.get);
  const set = useCallback<FilterStore<F>['set']>((next) => store.set(next), [store]);
  return [filter, set];
}

/** The range every list shares: dates as ISO days, amounts as integer cents. */
export interface RangeFilter {
  amountMin?: number;
  amountMax?: number;
  dateFrom?: string;
  dateTo?: string;
}

export const inRange = (value: number, min: number | undefined, max: number | undefined): boolean => (min === undefined || value >= min) && (max === undefined || value <= max);

/** ISO dates compare as text. A missing bound is open. */
export const inDates = (day: string, from: string | undefined, to: string | undefined): boolean => (from === undefined || day >= from) && (to === undefined || day <= to);

/** A set of ids; an empty or missing one means "anyone". */
export const inIds = (id: string, ids: string[] | undefined): boolean => ids === undefined || ids.length === 0 || ids.includes(id);
