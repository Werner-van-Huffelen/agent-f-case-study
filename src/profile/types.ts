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
 * The decision-ordering rules. The names of the tiers and risk kinds match the ones in
 * `src/domain/priority.ts`; the profile only holds the data. Wiring comes later.
 */
export interface Priorities {
  /** Tiers from most to least urgent, for example `tax`, `bookings`, `payments`, `housekeeping`, `safe`. */
  tierOrder: string[];
  /** Tax risk kinds from most to least urgent, for example `zeroRatedNoVatId`. */
  taxRiskOrder: string[];
  /** How groups are sorted inside the other tiers, for example `moneyAtStake`. */
  sortWithinTier: string;
}

export type StringTable = Record<string, string>;

export interface Profile {
  id: string;
  /** Falls back to the company name in the engine output. */
  displayName?: string;
  /** For number, date and currency formatting, for example `de-DE`. */
  locale: string;
  language: Language;
  chartOfAccounts: string;
  brand: Brand;
  /** Keyed by the role ids in the engine output's users. */
  roles: Record<string, RoleDefinition>;
  priorities: Priorities;
  /** Per language. English is required and is the fallback. */
  strings: { en: StringTable } & Partial<Record<Language, StringTable>>;
  /** The customer's own words, usable in strings as `{vocab.customer}`. */
  vocabulary: Record<string, string>;
}
