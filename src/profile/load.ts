import { parseProfile } from './validate';
import type { Profile } from './types';

// Every customers/<id>/profile.json is bundled; folders starting with "_" (the template) are skipped.
const files = import.meta.glob('../../customers/*/profile.json', { eager: true, import: 'default' }) as Record<string, unknown>;

const byId = new Map<string, { raw: unknown; source: string }>();
for (const [path, raw] of Object.entries(files)) {
  const match = /customers\/([^/]+)\/profile\.json$/.exec(path);
  if (match && !match[1].startsWith('_')) byId.set(match[1], { raw, source: `customers/${match[1]}/profile.json` });
}

export function listProfileIds(): string[] {
  return [...byId.keys()].sort();
}

/** Loads and validates one profile. Throws a ProfileError listing every problem if it is invalid. */
export function loadProfile(id: string): Profile {
  const entry = byId.get(id);
  if (!entry) throw new Error(`No profile "${id}". Available: ${listProfileIds().join(', ') || 'none'}.`);
  return parseProfile(entry.raw, entry.source);
}
