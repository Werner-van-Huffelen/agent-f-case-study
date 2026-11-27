// The countries the chatbox can suggest: the names come from the platform's own country names (Intl) in the
// language of the words, so there is no list of names to keep. Pure, and cached per language.

export interface Country {
  code: string;
  name: string;
}

/** Codes that Intl names but that are not countries a partner can be in (groupings and reserved codes). */
const NOT_COUNTRIES = new Set(['AC', 'CP', 'DG', 'EA', 'EU', 'EZ', 'IC', 'TA', 'UN', 'XA', 'XB', 'XK', 'QO']);

const cache = new Map<string, Country[]>();

export function countriesIn(locale: string): Country[] {
  const known = cache.get(locale);
  if (known) return known;
  let list: Country[] = [];
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' });
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const a of letters) {
      for (const b of letters) {
        const code = `${a}${b}`;
        const name = NOT_COUNTRIES.has(code) ? undefined : names.of(code);
        if (name !== undefined && name !== code) list.push({ code, name });
      }
    }
    list = list.sort((x, y) => x.name.localeCompare(y.name, locale));
  } catch {
    list = [];
  }
  cache.set(locale, list);
  return list;
}

/** Lower case without accents, so "Österreich" is found by "osterreich". */
export const plain = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();

/** The country a text names exactly: by its name or by its two-letter code. */
export function countryNamed(locale: string, text: string): Country | null {
  const wanted = plain(text);
  if (wanted === '') return null;
  const list = countriesIn(locale);
  return list.find((c) => plain(c.name) === wanted) ?? (wanted.length === 2 ? (list.find((c) => c.code.toLocaleLowerCase() === wanted) ?? null) : null);
}

/** Countries to suggest for what is typed: the code first, then names that start with it, then names that contain it. */
export function suggestCountries(locale: string, text: string, limit = 6): Country[] {
  const wanted = plain(text);
  if (wanted === '') return [];
  const list = countriesIn(locale);
  const code = wanted.length === 2 ? list.filter((c) => c.code.toLocaleLowerCase() === wanted) : [];
  const starts = list.filter((c) => plain(c.name).startsWith(wanted));
  const has = list.filter((c) => !plain(c.name).startsWith(wanted) && plain(c.name).includes(wanted));
  return [...new Set([...code, ...starts, ...has])].slice(0, limit);
}
