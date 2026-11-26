import { LANGUAGES, ROLE_VIEWS } from './types';
import type { Profile } from './types';
import { GROUP_BYS, MONEY_MEASURES, SORT_KEYS, TAX_RISK_BASES, TAX_RISK_KINDS, resolvePriorityRules } from './priorities';

export class ProfileError extends Error {
  readonly problems: string[];
  constructor(source: string, problems: string[]) {
    super(`Invalid profile (${source}):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ProfileError';
    this.problems = problems;
  }
}

const COLOUR = /^(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/;
const PERMISSION_FLAGS = ['canDecide', 'canSignOff', 'canSeeBankDetails', 'canSeeContactDetails'] as const;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

function stringTable(value: unknown, path: string, problems: string[]): Obj | null {
  if (!isObject(value)) {
    problems.push(`${path} must be an object of dotted keys to text`);
    return null;
  }
  for (const [key, text] of Object.entries(value)) {
    if (typeof text !== 'string') problems.push(`${path}.${key} must be text`);
  }
  return value;
}

function usableLocale(locale: string): boolean {
  try {
    const [canonical] = Intl.getCanonicalLocales(locale);
    return Boolean(canonical) && Intl.NumberFormat.supportedLocalesOf(canonical).length > 0 && Boolean(new Intl.NumberFormat(canonical));
  } catch {
    return false;
  }
}

function checkNames(value: unknown, allowed: readonly string[], path: string, what: string, problems: string[]): void {
  if (!Array.isArray(value) || !value.every(isText)) {
    problems.push(`${path} must be a list of ${what} names.`);
    return;
  }
  for (const name of value) if (!allowed.includes(name)) problems.push(`${path} has "${name}", which is not a ${what} (${allowed.join(', ')}).`);
}

function validatePriorities(value: unknown, problems: string[]): void {
  if (!isObject(value)) {
    problems.push('priorities must be an object (can be empty: the default order is used).');
    return;
  }
  const known = ['tiers', 'decisionTypes', 'unknownTypeTier', 'taxRiskOrder', 'sortWithinTier', 'defaultSort', 'taxRiskBasis'];
  for (const key of Object.keys(value)) if (!known.includes(key)) problems.push(`priorities.${key} is not a known setting (${known.join(', ')}).`);

  const rules = resolvePriorityRules({ priorities: value });
  for (const [type, basis] of Object.entries(rules.taxRiskBasis ?? {})) {
    if (!(TAX_RISK_BASES as readonly string[]).includes(basis as string)) problems.push(`priorities.taxRiskBasis.${type} must be one of ${TAX_RISK_BASES.join(', ')}.`);
  }
  const tiers = rules.tiers;
  if (!Array.isArray(tiers) || tiers.length === 0 || !tiers.every(isText)) {
    problems.push('priorities.tiers must be a list of tier names, most urgent first.');
    return;
  }
  if (new Set(tiers).size !== tiers.length) problems.push('priorities.tiers names a tier more than once.');
  const inTiers = (name: unknown) => typeof name === 'string' && tiers.includes(name);

  if (!inTiers(rules.unknownTypeTier)) problems.push(`priorities.unknownTypeTier "${String(rules.unknownTypeTier)}" is not in the tiers (${tiers.join(', ')}).`);
  checkNames(rules.taxRiskOrder, TAX_RISK_KINDS, 'priorities.taxRiskOrder', 'tax risk kind', problems);
  checkNames(rules.defaultSort, SORT_KEYS, 'priorities.defaultSort', 'sort key', problems);

  if (!isObject(rules.sortWithinTier)) problems.push('priorities.sortWithinTier must be an object of tier name to sort keys.');
  else {
    for (const [tier, keys] of Object.entries(rules.sortWithinTier)) {
      if (!inTiers(tier)) problems.push(`priorities.sortWithinTier.${tier} is not in the tiers (${tiers.join(', ')}).`);
      checkNames(keys, SORT_KEYS, `priorities.sortWithinTier.${tier}`, 'sort key', problems);
    }
  }

  if (!isObject(rules.decisionTypes)) problems.push('priorities.decisionTypes must be an object of decision type to rule.');
  else {
    for (const [type, rule] of Object.entries(rules.decisionTypes)) {
      const at = `priorities.decisionTypes.${type}`;
      if (!isObject(rule)) {
        problems.push(`${at} must be an object.`);
        continue;
      }
      if (!inTiers(rule.tier)) problems.push(`${at}.tier "${String(rule.tier)}" is not in the tiers (${tiers.join(', ')}).`);
      if (!GROUP_BYS.includes(rule.groupBy as never)) problems.push(`${at}.groupBy must be one of: ${GROUP_BYS.join(', ')}.`);
      if (!MONEY_MEASURES.includes(rule.moneyAtStake as never)) problems.push(`${at}.moneyAtStake must be one of: ${MONEY_MEASURES.join(', ')}.`);
      if (typeof rule.batchable !== 'boolean') problems.push(`${at}.batchable must be true or false.`);
    }
  }
}

/** Returns every problem found, as readable sentences. An empty list means the profile is valid. */
export function validateProfile(raw: unknown): string[] {
  const problems: string[] = [];
  if (!isObject(raw)) return ['The profile must be a JSON object.'];

  if (!isText(raw.id)) problems.push('id is required (for example "acme-gmbh").');
  else if (!/^[a-z0-9][a-z0-9-]*$/.test(raw.id)) problems.push('id may only use lower-case letters, digits and hyphens.');
  if (raw.displayName !== undefined && !isText(raw.displayName)) problems.push('displayName, if given, must be text.');
  if (!isText(raw.locale)) problems.push('locale is required (for example "de-DE").');
  else if (!usableLocale(raw.locale)) problems.push(`locale "${raw.locale}" is not a locale code the browser can format with (use a hyphen, for example "de-DE", not "de_DE").`);
  if (!LANGUAGES.includes(raw.language as never)) problems.push(`language must be one of: ${LANGUAGES.join(', ')}.`);
  if (!isText(raw.chartOfAccounts)) problems.push('chartOfAccounts is required (for example "SKR04").');

  // brand
  if (!isObject(raw.brand)) problems.push('brand is required, with accent, accentLight and accentDark.');
  else {
    for (const key of ['accent', 'accentLight', 'accentDark']) {
      const value = raw.brand[key];
      if (typeof value !== 'string' || !COLOUR.test(value)) {
        problems.push(`brand.${key} must be a colour like "#c8a84e" or "rgb(200, 168, 78)".`);
      }
    }
  }

  // strings first, because roles refer to them
  let english: Obj | null = null;
  if (!isObject(raw.strings)) problems.push('strings is required, with at least strings.en.');
  else {
    if (raw.strings.en === undefined) problems.push('strings.en is required: English is the fallback language.');
    for (const [language, table] of Object.entries(raw.strings)) {
      if (!LANGUAGES.includes(language as never)) problems.push(`strings.${language} is not a supported language (${LANGUAGES.join(', ')}).`);
      const checked = stringTable(table, `strings.${language}`, problems);
      if (language === 'en') english = checked;
    }
  }

  // roles
  if (!isObject(raw.roles) || Object.keys(raw.roles).length === 0) {
    problems.push('roles is required: at least one role, keyed by the role ids in the engine output (for example finance_lead).');
  } else {
    for (const [id, role] of Object.entries(raw.roles)) {
      const at = `roles.${id}`;
      if (!isObject(role)) {
        problems.push(`${at} must be an object.`);
        continue;
      }
      for (const key of ['nameKey', 'descriptionKey']) {
        const value = role[key];
        if (!isText(value)) problems.push(`${at}.${key} is required (a key in strings.en).`);
        else if (english && typeof english[value] !== 'string') problems.push(`${at}.${key} points to "${value}", which is not in strings.en.`);
      }
      if (!isObject(role.permissions)) {
        problems.push(`${at}.permissions is required.`);
        continue;
      }
      for (const flag of PERMISSION_FLAGS) {
        if (typeof role.permissions[flag] !== 'boolean') problems.push(`${at}.permissions.${flag} must be true or false.`);
      }
      if (!ROLE_VIEWS.includes(role.permissions.view as never)) {
        problems.push(`${at}.permissions.view must be one of: ${ROLE_VIEWS.join(', ')}.`);
      }
    }
  }

  // priorities: the domain's rules, partly overridden
  validatePriorities(raw.priorities, problems);

  // vocabulary
  if (!isObject(raw.vocabulary)) problems.push('vocabulary is required (can be an empty object).');
  else {
    for (const [word, value] of Object.entries(raw.vocabulary)) {
      if (!isText(value)) problems.push(`vocabulary.${word} must be text.`);
    }
  }

  return problems;
}

/** Validates and returns the profile typed, or throws a ProfileError that lists every problem. */
export function parseProfile(raw: unknown, source: string): Profile {
  const problems = validateProfile(raw);
  if (problems.length) throw new ProfileError(source, problems);
  return raw as Profile;
}
