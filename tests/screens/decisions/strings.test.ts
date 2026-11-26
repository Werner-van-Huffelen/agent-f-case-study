import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emittedStringKeys } from '../../../src/domain';
import { listProfileIds, loadProfile } from '../../../src/profile';

const folder = new URL('../../../src/screens/decisions/', import.meta.url);
const source = readdirSync(folder)
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => readFileSync(new URL(name, folder), 'utf8'))
  .join('\n');
const literalKeys = [...new Set([...source.matchAll(/\bt\(\s*'([a-zA-Z][\w.]*)'/g)].map((m) => m[1]))].sort();

describe('the decisions copy', () => {
  it('finds the keys the screen asks for (so this test is looking at something)', () => {
    expect(literalKeys.length).toBeGreaterThan(30);
  });

  it.each(listProfileIds())('%s has every key the screen asks for, and every key the domain emits for decisions, urgency and effects', (id) => {
    const { strings } = loadProfile(id);
    const wanted = [...literalKeys, ...emittedStringKeys().filter((key) => !key.startsWith('finding.'))];
    const missing = wanted.filter((key) => typeof strings.en[key] !== 'string');
    expect(missing).toEqual([]);
  });
});
