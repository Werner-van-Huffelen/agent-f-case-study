import { isView } from './views';
import type { View } from './views';

// The address mirrors the screen, so a reload lands in the same place: `#/home`, `#/decisions/<group id>`.

export interface Location {
  view: View;
  /** The decision group open on the decisions screen. */
  groupId: string | null;
}

/** Reads a hash like `#/decisions/tax%3Avat`; null when it names no screen. */
export function parseHash(hash: string): Location | null {
  const match = /^#\/([a-z]+)(?:\/(.+))?$/.exec(hash);
  if (!match || !isView(match[1])) return null;
  let groupId: string | null = null;
  if (match[2]) {
    try {
      groupId = decodeURIComponent(match[2]);
    } catch {
      groupId = null;
    }
  }
  return { view: match[1], groupId: match[1] === 'decisions' ? groupId : null };
}

export function formatHash(view: View, groupId?: string | null): string {
  return view === 'decisions' && groupId ? `#/${view}/${encodeURIComponent(groupId)}` : `#/${view}`;
}
