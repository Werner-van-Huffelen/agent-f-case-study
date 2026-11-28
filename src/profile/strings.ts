import { LANGUAGES } from './types';

// A profile's copy can live in `profile.json` (`strings`) and in one file per screen area,
// `customers/<id>/strings/<area>.json`, so each screen's agent edits only its own file. The files are
// merged into `strings` when the profile loads. Each area file has the same shape as `strings`:
// `{ "en": { "key": "text" }, "de": { ... } }`. A translation can sit in `<area>.<language>.json`.

export const STRING_AREAS = [
  'shell',
  'welcome',
  'arrival',
  'home',
  'decisions',
  'review',
  'lineage',
  'handover',
  'guide',
  'books',
  'urgency',
  'findings',
  'effects',
  'views',
] as const;
export type StringArea = (typeof STRING_AREAS)[number];

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lays the area files over `raw.strings`, per language. A key defined twice in the same language (in
 * `profile.json` and an area file, or in two area files) is a problem, as is an unknown area name or a
 * file that is not shaped like `strings`. Returns the merged profile and every problem found; `raw`
 * itself is not changed. A `raw` without usable `strings` comes back as it is: the profile validation
 * reports that.
 */
export function mergeStringAreas(raw: unknown, areas: Record<string, unknown> | undefined): { merged: unknown; problems: string[] } {
  const names = Object.keys(areas ?? {}).sort();
  if (names.length === 0 || !isObject(raw) || !isObject(raw.strings)) return { merged: raw, problems: [] };

  const problems: string[] = [];
  const tables: Record<string, Record<string, unknown>> = {};
  const origin = new Map<string, string>(); // `${language}\u0000${key}` -> where it was first defined
  for (const [language, table] of Object.entries(raw.strings)) {
    if (!isObject(table)) {
      tables[language] = table as never; // reported by the profile validation
      continue;
    }
    tables[language] = { ...table };
    for (const key of Object.keys(table)) origin.set(`${language}\u0000${key}`, 'profile.json');
  }

  for (const area of names) {
    const where = `strings/${area}.json`;
    const file = (areas as Obj)[area];
    // One language of an area may live in its own file, `<area>.<language>.json` (e.g. `review.de.json`), so a
    // translation is written beside the English without touching it.
    const areaName = area.replace(/\.[a-z]{2}$/, '');
    if (!(STRING_AREAS as readonly string[]).includes(areaName)) {
      problems.push(`${where} is not a known string area (${STRING_AREAS.join(', ')}).`);
      continue;
    }
    if (!isObject(file)) {
      problems.push(`${where} must be an object of language to keys and text, like strings in profile.json.`);
      continue;
    }
    for (const [language, table] of Object.entries(file)) {
      if (!(LANGUAGES as readonly string[]).includes(language)) {
        problems.push(`${where}: "${language}" is not a supported language (${LANGUAGES.join(', ')}).`);
        continue;
      }
      if (!isObject(table)) {
        problems.push(`${where}.${language} must be an object of dotted keys to text.`);
        continue;
      }
      const target = (tables[language] ??= {});
      if (!isObject(target)) continue;
      for (const [key, text] of Object.entries(table)) {
        if (typeof text !== 'string') {
          problems.push(`${where}.${language}.${key} must be text.`);
          continue;
        }
        const first = origin.get(`${language}\u0000${key}`);
        if (first) {
          problems.push(`The string key "${key}" (${language}) is defined twice: in ${first} and in ${where}. Keep it in one place.`);
          continue;
        }
        origin.set(`${language}\u0000${key}`, where);
        target[key] = text;
      }
    }
  }
  return { merged: { ...raw, strings: tables }, problems };
}
