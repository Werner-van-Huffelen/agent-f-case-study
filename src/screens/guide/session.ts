import { useSyncExternalStore } from 'react';
import type { GuideTurn } from '../../domain/guide';
import type { ViewReply } from '../views/reply';

// What the guide remembers while the app is open: the conversation so far, the groups left for later and
// an answer waiting to be confirmed. It lives outside the panel because the panel closes whenever a
// lineage opens beside the screen, and the conversation shouldn't start again every time. It isn't
// saved: the next message is always worked out from the app's state, so a reload loses only the history.

export type LogEntry = { id: number; kind: 'you'; text: string } | { id: number; kind: 'guide'; turn: GuideTurn } | { id: number; kind: 'view'; reply: ViewReply };

export interface GuideSession {
  log: readonly LogEntry[];
  skipped: readonly string[];
  pending: { groupId: string; option: string; value?: string } | null;
  /** The chat overlay has answered a sentence: the guide's next-step message waits until it is asked for. */
  hideNext: boolean;
}

const EMPTY: GuideSession = { log: [], skipped: [], pending: null, hideNext: false };
const sessions = new Map<string, GuideSession>();
const listeners = new Set<() => void>();
let nextId = 1;

const notify = () => listeners.forEach((listener) => listener());

export function updateSession(key: string, change: (session: GuideSession) => Partial<GuideSession>): void {
  const current = sessions.get(key) ?? EMPTY;
  sessions.set(key, { ...current, ...change(current) });
  notify();
}

export const clearSession = (key: string): void => {
  if (sessions.delete(key)) notify();
};

/** For tests: forget every conversation. */
export function resetGuideSessions(): void {
  sessions.clear();
  notify();
}

export const you = (text: string): LogEntry => ({ id: nextId++, kind: 'you', text });
export const said = (turn: GuideTurn): LogEntry => ({ id: nextId++, kind: 'guide', turn });
/** The answer to a sentence that asked for a view (F18). */
export const showed = (reply: ViewReply): LogEntry => ({ id: nextId++, kind: 'view', reply });

export function useGuideSession(key: string): GuideSession {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => sessions.get(key) ?? EMPTY,
    () => EMPTY,
  );
}
