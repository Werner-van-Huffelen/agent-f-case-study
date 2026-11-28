// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyBrand,
  clearMissingKeys,
  createTranslator,
  getMissingKeys,
  getPermissions,
  loadProfile,
  listProfileIds,
  parseProfile,
  ProfileError,
  RESTRICTED_PERMISSIONS,
  setActiveProfile,
  t,
  validateProfile,
} from '../../src/profile';
import type { Profile } from '../../src/profile';
import template from '../../customers/_template/profile.json';

const ENGINE_ROLES = ['finance_lead', 'tax_advisor', 'owner'];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A made-up German-language profile for the t() tests, so they don't depend on a real customer's copy. */
function tiny(): Profile {
  const profile = clone(loadProfile('example-saas'));
  profile.language = 'de';
  profile.vocabulary = { customer: 'Kunde', supplier: 'Lieferant' };
  profile.strings = {
    en: {
      'greet.hello': 'Hello {name}',
      'greet.count': '{n} of {total} done',
      'greet.vocab': 'Open {vocab.customer} invoices',
      'only.english': 'Only in English',
      'both.keys': 'English text',
    },
    de: { 'both.keys': 'Deutscher Text', 'greet.hello': 'Hallo {name}' },
  };
  return profile;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'profile' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Literal keys passed to t('...') in some source text. */
function usedKeys(source: string): string[] {
  return [...source.matchAll(/(?<![\w.])t\(\s*['"`]([^'"`$]+)['"`]/g)].map((m) => m[1]);
}

function missingFrom(profile: Profile, keys: string[]): string[] {
  return [...new Set(keys)].filter((k) => typeof profile.strings.en[k] !== 'string' && typeof profile.strings[profile.language]?.[k] !== 'string');
}

describe('profiles load and validate', () => {
  it('lists the real customers and hides the template', () => {
    const ids = listProfileIds();
    expect(ids).toContain('nordlicht');
    expect(ids).toContain('example-saas');
    expect(ids).not.toContain('_template');
  });

  it.each(['nordlicht', 'example-saas'])('%s loads and validates', (id) => {
    const profile = loadProfile(id);
    expect(profile.id).toBe(id);
    expect(validateProfile(profile)).toEqual([]);
  });

  it('the new-customer template validates', () => {
    expect(validateProfile(template)).toEqual([]);
  });

  it('Nordlicht defines every role the engine output has', () => {
    const profile = loadProfile('nordlicht');
    for (const role of ENGINE_ROLES) expect(profile.roles[role]).toBeDefined();
  });

  it('example-saas has a founder with full view, an outside accountant with books view, no managing director', () => {
    const profile = loadProfile('example-saas');
    expect(profile.roles.finance_lead.permissions.view).toBe('full');
    expect(profile.roles.tax_advisor.permissions.view).toBe('books');
    expect(profile.roles.owner).toBeUndefined();
    expect(profile.language).toBe('en');
    expect(profile.vocabulary.customer).toBe('client');
    expect(profile.vocabulary.supplier).toBe('vendor');
  });

  it('every role name and description key exists in the profile strings', () => {
    for (const id of listProfileIds()) {
      const profile = loadProfile(id);
      for (const role of Object.values(profile.roles)) {
        expect(profile.strings.en[role.nameKey], `${id} ${role.nameKey}`).toBeTruthy();
        expect(profile.strings.en[role.descriptionKey], `${id} ${role.descriptionKey}`).toBeTruthy();
      }
    }
  });

  it('has the onboarding steps 0 to 5 and the sidebar sections in English', () => {
    const { strings } = loadProfile('nordlicht');
    for (let step = 0; step <= 5; step++) expect(strings.en[`onboarding.step${step}.title`]).toBeTruthy();
    expect(Object.keys(strings.en).some((k) => k.startsWith('sidebar.section.'))).toBe(true);
  });

  it('Nordlicht has German role names', () => {
    const profile = loadProfile('nordlicht');
    for (const role of Object.values(profile.roles)) expect(profile.strings.de?.[role.nameKey]).toBeTruthy();
  });

  it('throws a clear error for an unknown profile id', () => {
    expect(() => loadProfile('nobody')).toThrow(/nobody/);
  });
});

describe('an invalid profile fails with a useful message', () => {
  it('reports a missing id, a bad language and a bad colour together', () => {
    const bad = clone(loadProfile('nordlicht')) as unknown as Record<string, unknown>;
    delete bad.id;
    bad.language = 'fr';
    (bad.brand as Record<string, string>).accent = 'blueish';
    const errors = validateProfile(bad);
    expect(errors.join('\n')).toMatch(/id/);
    expect(errors.join('\n')).toMatch(/language/);
    expect(errors.join('\n')).toMatch(/brand\.accent/);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });

  it('parseProfile throws a ProfileError naming the source and every problem', () => {
    try {
      parseProfile({ id: 'x' }, 'customers/x/profile.json');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProfileError);
      expect((e as Error).message).toContain('customers/x/profile.json');
      expect((e as Error).message).toMatch(/locale/);
      expect((e as Error).message).toMatch(/roles/);
    }
  });

  it('rejects something that is not an object', () => {
    expect(validateProfile(null).length).toBeGreaterThan(0);
    expect(validateProfile('text').length).toBeGreaterThan(0);
  });

  it('rejects priorities that are not an object, and unknown tiers, risk kinds, sort keys and measures', () => {
    const base = clone(loadProfile('nordlicht')) as unknown as { priorities: unknown };
    base.priorities = [];
    expect(validateProfile(base).join('\n')).toMatch(/priorities must be an object/);

    const bad = clone(loadProfile('nordlicht')) as unknown as { priorities: Record<string, unknown> };
    bad.priorities = {
      tiers: ['tax', 'tax'],
      taxRiskOrder: ['zeroRatedNoVatId', 'nonsense'],
      sortWithinTier: { tax: ['taxRisk', 'amount_affected'], ghost: ['count'] },
      defaultSort: ['alphabet'],
      unknownTypeTier: 'nowhere',
      decisionTypes: { overpayment: { tier: 'missing', groupBy: 'x', moneyAtStake: 'y', batchable: 'yes' } },
    };
    const text = validateProfile(bad).join('\n');
    expect(text).toMatch(/priorities\.tiers.*more than once/);
    expect(text).toMatch(/priorities\.taxRiskOrder.*nonsense/);
    expect(text).toMatch(/priorities\.sortWithinTier\.tax.*amount_affected/);
    expect(text).toMatch(/priorities\.sortWithinTier\.ghost.*not in the tiers/);
    expect(text).toMatch(/priorities\.defaultSort.*alphabet/);
    expect(text).toMatch(/priorities\.unknownTypeTier.*nowhere/);
    expect(text).toMatch(/priorities\.decisionTypes\.overpayment\.tier/);
    expect(text).toMatch(/priorities\.decisionTypes\.overpayment\.groupBy/);
    expect(text).toMatch(/priorities\.decisionTypes\.overpayment\.moneyAtStake/);
    expect(text).toMatch(/priorities\.decisionTypes\.overpayment\.batchable/);
  });

  it('rejects a locale that Intl cannot use', () => {
    for (const locale of ['de_DE', 'not a locale', 'xx-INVALID-LOCALE-TAG-TOO-LONG']) {
      const bad = clone(loadProfile('nordlicht'));
      bad.locale = locale;
      expect(validateProfile(bad).join('\n'), locale).toMatch(/locale/);
    }
    for (const locale of ['de-DE', 'en-GB', 'nl-NL']) {
      const ok = clone(loadProfile('nordlicht'));
      ok.locale = locale;
      expect(validateProfile(ok), locale).toEqual([]);
    }
  });

  it('rejects a permission that is not a boolean and an unknown view', () => {
    const bad = clone(loadProfile('nordlicht')) as unknown as { roles: Record<string, { permissions: Record<string, unknown> }> };
    bad.roles.finance_lead.permissions.canDecide = 'yes';
    bad.roles.owner.permissions.view = 'everything';
    const text = validateProfile(bad).join('\n');
    expect(text).toMatch(/roles\.finance_lead\.permissions\.canDecide/);
    expect(text).toMatch(/roles\.owner\.permissions\.view/);
  });

  it('rejects a role whose name key is not in the English strings', () => {
    const bad = clone(loadProfile('example-saas'));
    bad.roles.finance_lead.nameKey = 'role.nope.name';
    expect(validateProfile(bad).join('\n')).toMatch(/role\.nope\.name/);
  });

  it('rejects English strings that are missing entirely', () => {
    const bad = clone(loadProfile('example-saas')) as unknown as { strings: Record<string, unknown> };
    delete bad.strings.en;
    expect(validateProfile(bad).join('\n')).toMatch(/strings\.en/);
  });
});

describe('t()', () => {
  it('takes a word from the UI language\'s own vocabulary first, with the form the string names, then the profile\'s (decision 154)', () => {
    const profile = tiny();
    profile.vocabulary = { customer: 'customer', invoice: 'invoice' };
    profile.vocabularies = { de: { customers: 'Kunden', 'customer.gen': 'Kunden' } };
    profile.strings.de = { 'a.plural': '{count} {vocab.customers}', 'a.case': 'Konto des {vocab.customer.gen}', 'a.fallback': '{vocab.invoice}' };
    const { t: tr } = createTranslator(profile, { dev: true });
    expect(tr('a.plural', { count: 3 })).toBe('3 Kunden');
    expect(tr('a.case')).toBe('Konto des Kunden');
    expect(tr('a.fallback')).toBe('invoice');
    expect(validateProfile({ ...clone(loadProfile('nordlicht')), vocabularies: { fr: {} } }).join(' ')).toMatch(/vocabularies\.fr/);
  });


  beforeEach(() => clearMissingKeys());

  it('fills in {param} placeholders, in the active language', () => {
    const { t: tt } = createTranslator(tiny(), { dev: true });
    expect(tt('greet.hello', { name: 'Anna' })).toBe('Hallo Anna');
  });

  it('fills in numbers and several params', () => {
    const { t: tt } = createTranslator(tiny(), { dev: true });
    expect(tt('greet.count', { n: 3, total: 11 })).toBe('3 of 11 done');
  });

  it('uses the customer vocabulary inside strings', () => {
    const { t: tt } = createTranslator(tiny(), { dev: true });
    expect(tt('greet.vocab')).toBe('Open Kunde invoices');
  });

  it('prefers the active language and falls back to English', () => {
    const { t: tt, missing } = createTranslator(tiny(), { dev: true });
    expect(tt('both.keys')).toBe('Deutscher Text');
    expect(tt('only.english')).toBe('Only in English');
    expect(missing()).toEqual([]);
  });

  it('in development returns the key in brackets and records it as missing', () => {
    const { t: tt, missing } = createTranslator(tiny(), { dev: true });
    expect(tt('does.not.exist')).toBe('[does.not.exist]');
    tt('does.not.exist');
    expect(missing()).toEqual(['does.not.exist']);
  });

  it('outside development returns the key without brackets, and still records it', () => {
    const { t: tt, missing } = createTranslator(tiny(), { dev: false });
    expect(tt('does.not.exist')).toBe('does.not.exist');
    expect(missing()).toEqual(['does.not.exist']);
  });

  it('leaves a placeholder with no value as it is and never throws', () => {
    const { t: tt } = createTranslator(tiny(), { dev: true });
    expect(tt('greet.hello')).toBe('Hallo {name}');
    expect(tt('greet.hello', { other: 1 })).toBe('Hallo {name}');
    expect(() => tt('')).not.toThrow();
  });

  it('resolves params and vocabulary from own properties only', () => {
    const profile = tiny();
    profile.strings.en['inherit.param'] = 'A {constructor} B {toString} C {__proto__}';
    profile.strings.en['inherit.vocab'] = 'D {vocab.constructor} E {vocab.hasOwnProperty}';
    const { t: tt } = createTranslator(profile, { dev: true });
    expect(tt('inherit.param', { other: 1 })).toBe('A {constructor} B {toString} C {__proto__}');
    expect(tt('inherit.vocab')).toBe('D {vocab.constructor} E {vocab.hasOwnProperty}');
  });

  it('records unfilled placeholders in development, like missing keys, and not outside it', () => {
    const dev = createTranslator(tiny(), { dev: true });
    dev.t('greet.hello');
    dev.t('greet.count', { n: 1 });
    expect(dev.missing().join('\n')).toMatch(/greet\.hello.*\{name\}/);
    expect(dev.missing().join('\n')).toMatch(/greet\.count.*\{total\}/);
    dev.t('greet.hello', { name: 'Anna' });
    dev.clear();
    dev.t('greet.hello', { name: 'Anna' });
    expect(dev.missing()).toEqual([]);

    const prod = createTranslator(tiny(), { dev: false });
    prod.t('greet.hello');
    expect(prod.missing()).toEqual([]);
  });

  it('leaves an unknown vocabulary word as it is', () => {
    const profile = tiny();
    profile.strings.en['greet.vocab'] = 'Open {vocab.nothing}';
    const { t: tt } = createTranslator(profile, { dev: true });
    expect(tt('greet.vocab')).toBe('Open {vocab.nothing}');
  });

  it('works through the active profile and exports the missing keys', () => {
    const profile = loadProfile('example-saas');
    setActiveProfile(profile);
    expect(t('role.finance_lead.name')).toBe(profile.strings.en['role.finance_lead.name']);
    t('no.such.key');
    expect(getMissingKeys()).toContain('no.such.key');
  });

  it('every key the source uses resolves in every real profile (and the check can fail)', () => {
    const used = usedKeys(sourceFiles(join(process.cwd(), 'src')).map((f) => readFileSync(f, 'utf8')).join('\n'));
    for (const id of listProfileIds()) {
      const profile = loadProfile(id);
      expect(missingFrom(profile, used), id).toEqual([]);
      expect(missingFrom(profile, ['onboarding.step0.title']), id).toEqual([]);
    }
    // The same check, fed a key no profile has, reports it: it would catch a missing key.
    expect(missingFrom(loadProfile('nordlicht'), ["t('no.such.key.anywhere')"].flatMap((s) => usedKeys(s)))).toEqual(['no.such.key.anywhere']);
    expect(usedKeys("x = t('a.b') + t(\"c.d\", { n: 1 }) + format('not.a.key')")).toEqual(['a.b', 'c.d']);
  });

  it('every string in the real profiles resolves through the active profile without a missing key', () => {
    for (const id of listProfileIds()) {
      clearMissingKeys();
      const profile = loadProfile(id);
      setActiveProfile(profile);
      for (const key of Object.keys(profile.strings.en)) t(key, { n: 1, count: 1 });
      expect(getMissingKeys().filter((k) => !k.includes('{')), id).toEqual([]);
    }
  });

  it('strings in the real profiles use only vocabulary words the profile defines', () => {
    for (const id of ['nordlicht', 'example-saas']) {
      const profile = loadProfile(id);
      for (const [key, value] of Object.entries(profile.strings.en)) {
        for (const match of value.matchAll(/\{vocab\.(\w+)\}/g)) {
          expect(profile.vocabulary[match[1]], `${id} ${key} uses vocab.${match[1]}`).toBeTruthy();
        }
      }
    }
  });
});

describe('brand', () => {
  it.each(['nordlicht', 'example-saas'])('applying %s sets the three brand variables on the root', (id) => {
    const profile = loadProfile(id);
    const root = document.createElement('div');
    applyBrand(profile, root);
    expect(root.style.getPropertyValue('--ds-brand')).toBe(profile.brand.accent);
    expect(root.style.getPropertyValue('--ds-brand-light')).toBe(profile.brand.accentLight);
    expect(root.style.getPropertyValue('--ds-brand-dark')).toBe(profile.brand.accentDark);
  });

  it('defaults to the document root', () => {
    const profile = loadProfile('example-saas');
    applyBrand(profile);
    expect(document.documentElement.style.getPropertyValue('--ds-brand')).toBe(profile.brand.accent);
  });

  it('the two profiles have different accents', () => {
    expect(loadProfile('nordlicht').brand.accent).not.toBe(loadProfile('example-saas').brand.accent);
  });

  it("Nordlicht keeps the design system's current brand values", () => {
    const { brand } = loadProfile('nordlicht');
    expect(brand.accent.toLowerCase()).toBe('#c8a84e');
    expect(brand.accentLight.toLowerCase()).toBe('#d4b85e');
    expect(brand.accentDark.toLowerCase()).toBe('#b8962e');
  });
});

describe('role permissions', () => {
  it('returns the permissions the profile defines', () => {
    const profile = loadProfile('nordlicht');
    expect(getPermissions(profile, 'finance_lead')).toMatchObject({ canDecide: true, canSignOff: true, view: 'full' });
    expect(getPermissions(profile, 'tax_advisor')).toMatchObject({
      canDecide: false,
      canSeeBankDetails: false,
      canSeeContactDetails: false,
      view: 'books',
    });
    expect(getPermissions(profile, 'owner').view).toBe('overview');
  });

  it('gives a role the profile does not define the most restrictive permissions', () => {
    const profile = loadProfile('example-saas'); // has no owner
    expect(getPermissions(profile, 'owner')).toEqual(RESTRICTED_PERMISSIONS);
    expect(getPermissions(profile, 'something_new')).toEqual(RESTRICTED_PERMISSIONS);
    expect(RESTRICTED_PERMISSIONS).toEqual({
      canDecide: false,
      canSignOff: false,
      canSeeBankDetails: false,
      canSeeContactDetails: false,
      view: 'overview',
    });
  });
});

describe('a second profile changes words, colours and roles with no code change', () => {
  it('differs from Nordlicht in vocabulary, accent, roles and copy', () => {
    const a = loadProfile('nordlicht');
    const b = loadProfile('example-saas');
    expect(a.vocabulary.customer).not.toBe(b.vocabulary.customer);
    expect(a.brand.accent).not.toBe(b.brand.accent);
    expect(Object.keys(a.roles)).not.toEqual(Object.keys(b.roles));
    setActiveProfile(a);
    const first = t('role.finance_lead.name');
    setActiveProfile(b);
    expect(t('role.finance_lead.name')).not.toBe(first);
  });
});
