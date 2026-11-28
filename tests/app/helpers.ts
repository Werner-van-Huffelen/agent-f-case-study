import type { StorageLike } from '../../src/app/state';

/** A storage that lives in memory, so a test can "reload" by rendering again with the same one. */
export function fakeStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

import { loadBooks } from '../../src/domain';
import type { Books } from '../../src/domain';
import { initialState, storageKey } from '../../src/app/state';
import type { AppState } from '../../src/app/state';

let books: Promise<Books> | undefined;
/** The books, built once for the whole file: a stable loader for `<App load={…}>`. */
export const loadBooksOnce = (): Promise<Books> => (books ??= loadBooks());

/** A storage that already holds a saved walkthrough for a customer. */
// A saved walkthrough has been through the onboarding overlay unless a test says otherwise (decision 146).
export const savedAs = (customerId: string, changes: Partial<AppState>) =>
  fakeStorage({ [storageKey(customerId)]: JSON.stringify({ ...initialState(), onboarded: true, ...changes }) });
