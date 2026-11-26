import { parseProfile } from './validate';
import type { Profile } from './types';

// Every customers/<id>/profile.json is bundled; folders starting with "_" (the template) are skipped.
const files = import.meta.glob('../../customers/*/profile.json', { eager: true, import: 'default' }) as Record<string, unknown>;
// Copy per screen area: customers/<id>/strings/<area>.json, merged into the profile's strings.
const areaFiles = import.meta.glob('../../customers/*/strings/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

const byId = new Map<string, { raw: unknown; source: string; areas: Record<string, unknown> }>();
for (const [path, raw] of Object.entries(files)) {
  const match = /customers\/([^/]+)\/profile\.json$/.exec(path);
  if (match && !match[1].startsWith('_')) byId.set(match[1], { raw, source: `customers/${match[1]}/profile.json`, areas: {} });
}
for (const [path, raw] of Object.entries(areaFiles)) {
  const match = /customers\/([^/]+)\/strings\/([^/]+)\.json$/.exec(path);
  if (match) {
    const entry = byId.get(match[1]);
    if (entry) entry.areas[match[2]] = raw;
  }
}

export function listProfileIds(): string[] {
  return [...byId.keys()].sort();
}

/** Loads and validates one profile. Throws a ProfileError listing every problem if it is invalid. */
export function loadProfile(id: string): Profile {
  const entry = byId.get(id);
  if (!entry) throw new Error(`No profile "${id}". Available: ${listProfileIds().join(', ') || 'none'}.`);
  return parseProfile(entry.raw, entry.source, entry.areas);
}
