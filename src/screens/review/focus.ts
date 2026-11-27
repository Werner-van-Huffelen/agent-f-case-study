import { useSyncExternalStore } from 'react';

// "Ask your guide" in the page header takes the person to the thread's composer. The header doesn't know
// the thread, so it asks through this counter and the thread, which does, moves focus when it changes.

let requests = 0;
const listeners = new Set<() => void>();

export function requestComposerFocus(): void {
  requests += 1;
  listeners.forEach((listener) => listener());
}

export function useComposerFocusRequests(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => requests,
    () => 0,
  );
}
