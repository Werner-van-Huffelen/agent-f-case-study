import type { Profile } from './types';

export type Params = Record<string, string | number>;

export interface Translator {
  t: (key: string, params?: Params) => string;
  /** Keys looked up that no language had. */
  missing: () => string[];
  clear: () => void;
}

const isDevelopment = (): boolean => {
  try {
    return Boolean(import.meta.env?.DEV);
  } catch {
    return false;
  }
};

function fill(text: string, profile: Profile, params?: Params): string {
  return text.replace(/\{([\w.]+)\}/g, (whole, name: string) => {
    if (name.startsWith('vocab.')) return profile.vocabulary[name.slice(6)] ?? whole;
    const value = params?.[name];
    return value === undefined ? whole : String(value);
  });
}

/**
 * Builds a `t()` for one profile: the active language first, then English, then the key itself
 * (in brackets while developing). Never throws; a missing key is recorded, not raised.
 */
export function createTranslator(profile: Profile, options: { dev?: boolean } = {}): Translator {
  const dev = options.dev ?? isDevelopment();
  const missing = new Set<string>();
  const lookup = (table: Record<string, string> | undefined, key: string) =>
    table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

  return {
    t(key, params) {
      const text = lookup(profile.strings[profile.language], key) ?? lookup(profile.strings.en, key);
      if (text === undefined) {
        missing.add(key);
        return dev ? `[${key}]` : key;
      }
      return fill(text, profile, params);
    },
    missing: () => [...missing],
    clear: () => missing.clear(),
  };
}

// ---- the active profile, used by the app -------------------------------------------------------

let active: Translator | null = null;
const lost = new Set<string>();

export function setActiveProfile(profile: Profile): void {
  active = createTranslator(profile);
}

export function t(key: string, params?: Params): string {
  if (!active) {
    lost.add(key);
    return isDevelopment() ? `[${key}]` : key;
  }
  const text = active.t(key, params);
  return text;
}

/** Keys looked up so far that the active profile doesn't have. A test can assert this is empty. */
export function getMissingKeys(): string[] {
  return [...new Set([...lost, ...(active?.missing() ?? [])])];
}

export function clearMissingKeys(): void {
  lost.clear();
  active?.clear();
}
