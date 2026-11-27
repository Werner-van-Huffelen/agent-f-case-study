import { useEffect, useSyncExternalStore } from 'react';

// A sentence typed somewhere else (the command palette) that the chat overlay should answer. The overlay may
// not be open yet, so the sentence waits here until it is, and is taken once.

let pending: string | null = null;
let version = 0;
const listeners = new Set<() => void>();

export function sendToChat(sentence: string): void {
  pending = sentence;
  version += 1;
  listeners.forEach((listener) => listener());
}

/** For tests: forget a sentence nobody took. */
export function clearChatInbox(): void {
  pending = null;
}

/** Calls `onSentence` with each sentence sent to the chat, once. Mount it where the chat is. */
export function useChatInbox(onSentence: (sentence: string) => void): void {
  const seen = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
  useEffect(() => {
    if (pending === null) return;
    const sentence = pending;
    pending = null;
    onSentence(sentence);
    // `onSentence` changes every render; the sentence is what triggers this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
}
