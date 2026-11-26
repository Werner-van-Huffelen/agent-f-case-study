import { LANGUAGES, ROLE_VIEWS } from './types';
import type { Profile } from './types';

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

/** Returns every problem found, as readable sentences. An empty list means the profile is valid. */
export function validateProfile(raw: unknown): string[] {
  const problems: string[] = [];
  if (!isObject(raw)) return ['The profile must be a JSON object.'];

  if (!isText(raw.id)) problems.push('id is required (for example "acme-gmbh").');
  else if (!/^[a-z0-9][a-z0-9-]*$/.test(raw.id)) problems.push('id may only use lower-case letters, digits and hyphens.');
  if (raw.displayName !== undefined && !isText(raw.displayName)) problems.push('displayName, if given, must be text.');
  if (!isText(raw.locale)) problems.push('locale is required (for example "de-DE").');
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

  // priorities: present, with the three parts
  if (!isObject(raw.priorities)) problems.push('priorities is required, with tierOrder, taxRiskOrder and sortWithinTier.');
  else {
    for (const key of ['tierOrder', 'taxRiskOrder']) {
      const value = raw.priorities[key];
      if (!Array.isArray(value) || value.length === 0 || !value.every(isText)) {
        problems.push(`priorities.${key} must be a list of names, most urgent first.`);
      }
    }
    if (!isText(raw.priorities.sortWithinTier)) problems.push('priorities.sortWithinTier is required (for example "moneyAtStake").');
  }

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
