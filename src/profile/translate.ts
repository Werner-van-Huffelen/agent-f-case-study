import type { Profile } from './types';

export type Params = Record<string, string | number>;

export interface Translator {
  t: (key: string, params?: Params) => string;
  /** Keys looked up that no language had; in development also `key {placeholder}` for placeholders left unfilled. */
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

const own = (object: object | undefined, key: string): boolean => object !== undefined && Object.prototype.hasOwnProperty.call(object, key);

/** Fills `{param}` and `{vocab.word}`; only the object's own properties count. Unfilled names are reported. */
function fill(text: string, profile: Profile, params: Params | undefined, unfilled: (name: string) => void): string {
  return text.replace(/\{([\w.]+)\}/g, (whole, name: string) => {
    if (name.startsWith('vocab.')) {
      const word = name.slice(6);
      // The UI language's own form first (decision 154), then the profile's words.
      const inLanguage = profile.vocabularies?.[profile.language];
      if (own(inLanguage, word)) return inLanguage![word];
      if (own(profile.vocabulary, word)) return profile.vocabulary[word];
    } else if (own(params, name) && params![name] !== undefined) {
      return String(params![name]);
    }
    unfilled(name);
    return whole;
  });
}

/**
 * Builds a `t()` for one profile: the active language first, then English, then the key itself
 * (in brackets while developing). Never throws; a missing key is recorded, not raised.
 */
export function createTranslator(profile: Profile, options: { dev?: boolean } = {}): Translator {
  const dev = options.dev ?? isDevelopment();
  const missing = new Set<string>();
  const unfilledIn = (key: string) => (name: string) => {
    if (dev) missing.add(`${key} {${name}}`);
  };
  const lookup = (table: Record<string, string> | undefined, key: string) =>
    table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

  return {
    t(key, params) {
      const text = lookup(profile.strings[profile.language], key) ?? lookup(profile.strings.en, key);
      if (text === undefined) {
        missing.add(key);
        return dev ? `[${key}]` : key;
      }
      return fill(text, profile, params, unfilledIn(key));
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

/**
 * The locale for words (month and country names): the profile's language with the region of its locale,
 * so an English interface for a German company says "January 2026" and "France", with German number formats.
 */
export function wordsLocale(profile: { locale: string; language: string }): string {
  const region = profile.locale.split('-')[1];
  return region ? `${profile.language}-${region}` : profile.language;
}
