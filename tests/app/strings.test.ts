import { describe, expect, it } from 'vitest';
import { STRING_AREAS, ProfileError, listProfileIds, loadProfile, mergeStringAreas, parseProfile, validateProfile } from '../../src/profile';
import template from '../../customers/_template/profile.json';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('string areas', () => {
  it('merge the area files into the profile, and keep what profile.json already had', () => {
    const profile = loadProfile('nordlicht');
    expect(profile.strings.en['welcome.title']).toBe('Welcome, {company}');
    expect(profile.strings.en['shell.skip']).toBeTruthy();
    expect(profile.strings.en['role.finance_lead.name']).toBe('Finance lead');
    expect(profile.strings.de?.['role.finance_lead.name']).toBeTruthy();
  });

  it('give every real customer the shell and the welcome copy', () => {
    for (const id of listProfileIds()) {
      const { strings } = loadProfile(id);
      expect(strings.en['shell.skip'], id).toBeTruthy();
      expect(strings.en['welcome.title'], id).toBeTruthy();
    }
  });

  it('fail validation when a key is defined in two area files', () => {
    const areas = { shell: { en: { 'x.key': 'one' } }, welcome: { en: { 'x.key': 'two' } } };
    const problems = validateProfile(template, areas);
    expect(problems.join('\n')).toMatch(/"x\.key".*defined twice.*strings\/shell\.json.*strings\/welcome\.json/);
    expect(() => parseProfile(template, 'customers/x/profile.json', areas)).toThrow(ProfileError);
  });

  it('fail validation when an area file repeats a key from profile.json', () => {
    const profile = clone(template) as { strings: { en: Record<string, string> } };
    const key = Object.keys(profile.strings.en)[0];
    const problems = validateProfile(profile, { shell: { en: { [key]: 'again' } } });
    expect(problems.join('\n')).toContain(`"${key}"`);
    expect(problems.join('\n')).toMatch(/profile\.json.*strings\/shell\.json/);
  });

  it('allow the same key in two languages, and in one file once', () => {
    const areas = { shell: { en: { 'x.key': 'one' }, de: { 'x.key': 'eins' } } };
    expect(validateProfile(template, areas)).toEqual([]);
    const merged = parseProfile(template, 'x', areas);
    expect(merged.strings.en['x.key']).toBe('one');
    expect(merged.strings.de?.['x.key']).toBe('eins');
  });

  it('report an unknown area, an unknown language and text that is not text', () => {
    const problems = validateProfile(template, {
      shelf: { en: { 'a.b': 'x' } },
      shell: { fr: { 'a.b': 'x' }, en: { 'a.c': 4 } },
      welcome: 'nope',
    }).join('\n');
    expect(problems).toMatch(/strings\/shelf\.json is not a known string area/);
    expect(problems).toMatch(/strings\/shell\.json: "fr" is not a supported language/);
    expect(problems).toMatch(/strings\/shell\.json\.en\.a\.c must be text/);
    expect(problems).toMatch(/strings\/welcome\.json must be an object/);
  });

  it('leave the profile itself alone', () => {
    const before = JSON.stringify(template);
    mergeStringAreas(template, { shell: { en: { 'a.b': 'x' } } });
    expect(JSON.stringify(template)).toBe(before);
  });

  it('name the fourteen areas the screens use', () => {
    expect(STRING_AREAS).toEqual(['shell', 'welcome', 'arrival', 'home', 'decisions', 'review', 'lineage', 'handover', 'guide', 'books', 'urgency', 'findings', 'effects', 'views']);
  });
});
