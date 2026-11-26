import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { emittedStringKeys } from '../../src/domain';
import { listProfileIds, loadProfile } from '../../src/profile';

// Every string key the app can ask for must exist in every customer's profile, or the screen would show
// a missing string. Three sources: the keys written in the screens and the app (`t('key')` and every
// other string that has the shape of a key), the families built from a prefix (`t(`prefix.${x}`)`, checked
// for the prefix and, where the values are known, for each value), and everything the domain emits
// (groups, urgency, effects, findings, the guide).

const root = fileURLToPath(new URL('../../src/', import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

const files = [...sourceFiles(join(root, 'screens')), ...sourceFiles(join(root, 'app'))];
const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');

const en = (id: string) => loadProfile(id).strings.en;
// A key starts with an area the profile has words for: `lineage.`, `home.`, `decisions.`, ...
const areas = new Set(Object.keys(en(listProfileIds()[0])).map((key) => key.split('.')[0]));
const KEY = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_-]+)+$/;

const literalKeys = [...new Set([...source.matchAll(/(['"])([^'"\s]+)\1/g)].map((m) => m[2]))].filter((text) => KEY.test(text) && areas.has(text.split('.')[0])).sort();
const prefixes = [...new Set([...source.matchAll(/`([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_-]+)*\.)\$\{/g)].map((m) => m[1]))].filter((prefix) => areas.has(prefix.split('.')[0])).sort();

/** Families whose values the data's types fix: the keys a prefix expands to. */
const FAMILIES: Record<string, string[]> = {
  'lineage.invoice.load.': ['initial_export', 'delta_export', 'bank_statement'],
  'lineage.decided.by.': ['rule', 'model', 'fuzzy_reference', 'person'],
  'lineage.account.type.': ['asset', 'liability', 'revenue', 'expense'],
  'lineage.transaction.kind.': ['full', 'partial', 'combined', 'overpayment', 'bank_fee'],
  'lineage.versions.status.': ['open', 'corrected'],
  'lineage.postings.side.': ['debit', 'credit'],
  'lineage.postings.role.': ['net', 'control', 'vat', 'net.accounting', 'control.accounting', 'vat.accounting'],
  'handover.check.status.': ['done', 'open', 'info'],
  'home.review.label.': ['doNow', 'next', 'canWait'],
};

describe('the keys the screens and the app ask for', () => {
  it('finds them (so this test is looking at something)', () => {
    expect(files.length).toBeGreaterThan(30);
    expect(literalKeys.length).toBeGreaterThan(300);
    expect(literalKeys).toContain('lineage.notfound.title');
    expect(prefixes).toContain('lineage.invoice.load.');
  });

  it.each(listProfileIds())('%s has every key written in the screens and the app', (id) => {
    const strings = en(id);
    const keys = Object.keys(strings);
    // A literal may also be the start of a few keys the code adds a part to (`${base}.title`, `${base}.did`).
    const missing = literalKeys.filter((key) => typeof strings[key] !== 'string' && !keys.some((candidate) => candidate.startsWith(`${key}.`)));
    expect(missing).toEqual([]);
  });

  it.each(listProfileIds())('%s has words for every family of keys built from a prefix', (id) => {
    const strings = en(id);
    const keys = Object.keys(strings);
    expect(prefixes.filter((prefix) => !keys.some((key) => key.startsWith(prefix)))).toEqual([]);
    const missing = Object.entries(FAMILIES).flatMap(([prefix, values]) => values.map((value) => `${prefix}${value}`)).filter((key) => typeof strings[key] !== 'string');
    expect(missing).toEqual([]);
  });
});

describe('the keys the domain emits', () => {
  it('include the groups, the urgency, the effects, the findings and the guide', () => {
    const emitted = emittedStringKeys();
    expect(emitted.some((key) => key.startsWith('group.'))).toBe(true);
    expect(emitted.some((key) => key.startsWith('urgency.'))).toBe(true);
    expect(emitted.some((key) => key.startsWith('effect.'))).toBe(true);
    expect(emitted.some((key) => key.startsWith('finding.'))).toBe(true);
    expect(emitted).toContain('guide.handover.lead');
  });

  it.each(listProfileIds())('%s has every key the domain emits', (id) => {
    const strings = en(id);
    expect(emittedStringKeys().filter((key) => typeof strings[key] !== 'string')).toEqual([]);
  });
});
