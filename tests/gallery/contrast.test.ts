import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIGNAL_PAIRS, contrastOf } from '../../src/gallery/contrast';

const sheets = ['colors', 'theme'].map((name) => readFileSync(new URL(`../../src/styles/${name}.css`, import.meta.url), 'utf8'));

describe('signal colours (Q5)', () => {
  for (const pair of SIGNAL_PAIRS) {
    it(`${pair.name} text is at least 4.5:1 on its background`, () => {
      expect(contrastOf(pair, sheets)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
