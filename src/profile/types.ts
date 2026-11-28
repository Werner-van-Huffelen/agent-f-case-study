import type { PriorityRules } from '../domain/priority';

// The customer profile: everything that differs per customer, read from customers/<id>/profile.json.

export type Language = 'en' | 'de';
export const LANGUAGES: readonly Language[] = ['en', 'de'];

/** What a role sees: everything, the books and lineage (read-only), or the overview only. */
export type RoleView = 'full' | 'books' | 'overview';
export const ROLE_VIEWS: readonly RoleView[] = ['full', 'books', 'overview'];

export interface Permissions {
  canDecide: boolean;
  canSignOff: boolean;
  canSeeBankDetails: boolean;
  canSeeContactDetails: boolean;
  view: RoleView;
}

export interface RoleDefinition {
  /** String keys (in `strings`) for the role's name and its one-line description. */
  nameKey: string;
  descriptionKey: string;
  permissions: Permissions;
}

export interface Brand {
  /** Colours as `#rrggbb` or `rgb(r, g, b)`. They are allowed here, never in `src/`. */
  accent: string;
  accentLight: string;
  accentDark: string;
}

/**
 * The decision-ordering rules: the domain's own type (`src/domain/priority.ts`), with only the parts
 * a customer changes. Anything left out comes from `DEFAULT_PRIORITY_RULES` (see `resolvePriorityRules`).
 */
export type Priorities = Partial<PriorityRules>;

export type StringTable = Record<string, string>;

export interface TeamMember {
  role: string;
  name: string;
  email: string;
}

export interface Profile {
  id: string;
  /** Falls back to the company name in the engine output. */
  displayName?: string;
  /** For number, date and currency formatting, for example `de-DE`. */
  locale: string;
  language: Language;
  chartOfAccounts: string;
  /**
   * The people who use the product, per role (decision 146): made-up names and e-mail addresses for the
   * click-dummy, shown in the company details and editable there. Never the engine's users.
   */
  team?: TeamMember[];
  /**
   * Made-up values for what production would read automatically (decision 204): the bank statement's opening
   * balance, and the company's tax settings from the old system. Shown marked Demo; never the engine's data.
   */
  demo?: {
    bankOpeningBalance?: string;
    taxSettings?: { vatId: string; taxNumber: string; filing: 'monthly' | 'quarterly'; basis: 'invoice' | 'payment' };
  };
  brand: Brand;
  /** Keyed by the role ids in the engine output's users. */
  roles: Record<string, RoleDefinition>;
  priorities: Priorities;
  /** Per language. English is required and is the fallback. */
  strings: { en: StringTable } & Partial<Record<Language, StringTable>>;
  /** The customer's own words, usable in strings as `{vocab.customer}`. */
  vocabulary: Record<string, string>;
  /**
   * The same words in another UI language, with the forms that language needs (decision 154): German
   * has plurals (`customers`), cases (`customer.gen`, `customer.acc`) and compounds (`supplier.compound`),
   * so its strings name the form they need. A word missing here falls back to `vocabulary`.
   */
  vocabularies?: Partial<Record<Language, Record<string, string>>>;
}
