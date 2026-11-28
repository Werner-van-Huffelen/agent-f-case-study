import type { Profile } from '../profile';
import type { View } from './views';

/** The string key of each screen's title; the existing onboarding and sidebar keys are reused. */
export const VIEW_TITLE_KEYS: Record<View, string> = {
  welcome: 'onboarding.step0.title',
  arrival: 'onboarding.step1.title',
  home: 'sidebar.section.home',
  decisions: 'sidebar.section.decisions',
  books: 'shell.nav.books',
  handover: 'shell.nav.handover',
  bank: 'shell.nav.bank',
  accounts: 'shell.nav.accounts',
  customers: 'shell.nav.customers',
  suppliers: 'shell.nav.suppliers',
  vat: 'shell.nav.vat',
  settings: 'settings.title',
};

/** Whether the profile has a string for the key, in its language or in English. */
export function hasString(profile: Profile, key: string): boolean {
  return typeof profile.strings[profile.language]?.[key] === 'string' || typeof profile.strings.en[key] === 'string';
}

/** Initials for an avatar: the first letters of the first two words. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** A role id written out for display when the profile doesn't define the role: `tax_advisor` becomes "Tax advisor". */
export function roleIdToWords(roleId: string): string {
  const words = roleId.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
