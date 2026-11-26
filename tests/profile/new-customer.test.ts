import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateProfile } from '../../src/profile';

const script = fileURLToPath(new URL('../../scripts/new-customer.mjs', import.meta.url));
let dir: string;

function run(...args: string[]) {
  return spawnSync('node', [script, ...args], { env: { ...process.env, CUSTOMERS_DIR: dir }, encoding: 'utf8' });
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'new-customer-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('npm run new-customer', () => {
  it('creates a valid starting profile and says what to fill in', () => {
    const result = run('acme-gmbh');
    expect(result.status).toBe(0);
    const file = join(dir, 'acme-gmbh', 'profile.json');
    expect(existsSync(file)).toBe(true);
    const profile = JSON.parse(readFileSync(file, 'utf8'));
    expect(profile.id).toBe('acme-gmbh');
    expect(validateProfile(profile)).toEqual([]);
    expect(profile.displayName).toBeUndefined();
    expect(result.stdout).toMatch(/brand/);
    expect(result.stdout).toMatch(/vocabulary/);
    expect(result.stdout).toMatch(/roles/);
  });

  it('refuses to overwrite an existing profile', () => {
    expect(run('acme').status).toBe(0);
    const file = join(dir, 'acme', 'profile.json');
    writeFileSync(file, '{"mine": true}');
    const second = run('acme');
    expect(second.status).not.toBe(0);
    expect(second.stderr).toMatch(/already exists/);
    expect(readFileSync(file, 'utf8')).toBe('{"mine": true}');
  });

  it('needs a name, and a name that is safe as a folder', () => {
    expect(run().status).not.toBe(0);
    expect(run('../escape').status).not.toBe(0);
    expect(run('Has Spaces').status).not.toBe(0);
  });
});
