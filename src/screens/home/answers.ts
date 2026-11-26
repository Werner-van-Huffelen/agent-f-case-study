import { useSyncExternalStore } from 'react';

// The quick check's answers (F1, step 2). The app store has no action for them, so they live here, for
// the length of the session: a correction is a note for the tax advisor, never a change to the data.

export type QuickCheckItem = 'company' | 'people' | 'language';
export type QuickCheckAnswer = { status: 'confirmed' } | { status: 'corrected'; note: string; by: string };

let answers: Partial<Record<QuickCheckItem, QuickCheckAnswer>> = {};
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

export function answerQuickCheck(item: QuickCheckItem, answer: QuickCheckAnswer): void {
  answers = { ...answers, [item]: answer };
  emit();
}

export function clearQuickCheckAnswer(item: QuickCheckItem): void {
  const { [item]: _removed, ...rest } = answers;
  answers = rest;
  emit();
}

/** Forgets every answer (tests, and a restart of the walkthrough). */
export function resetQuickCheck(): void {
  answers = {};
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useQuickCheck(): Partial<Record<QuickCheckItem, QuickCheckAnswer>> {
  return useSyncExternalStore(subscribe, () => answers);
}
