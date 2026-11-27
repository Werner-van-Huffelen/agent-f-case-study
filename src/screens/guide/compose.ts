import { useSyncExternalStore } from 'react';

// The guide asks the review page to open its composer: "Enter the correct VAT id" in the guide takes the
// person to the group and opens the overlay there, so both paths end in the same place. One request at a
// time; the page that handles it clears it.

export interface ComposeRequest {
  groupId: string;
  option: string;
}

let request: ComposeRequest | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function requestCompose(next: ComposeRequest): void {
  request = next;
  notify();
}

export function clearCompose(): void {
  if (request === null) return;
  request = null;
  notify();
}

export function useComposeRequest(): ComposeRequest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => request,
    () => null,
  );
}
