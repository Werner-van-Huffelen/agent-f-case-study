import { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { applyBrand } from './brand';
import { listProfileIds, loadProfile } from './load';
import { createTranslator, setActiveProfile } from './translate';
import type { Translator } from './translate';
import type { Language, Profile } from './types';

/** Set when the customer asked for in the address (`?customer=<id>`) isn't set up and the default is shown instead. */
export interface ProfileNotice {
  requestedId: string;
}

interface ProfileContextValue {
  profile: Profile;
  t: Translator['t'];
  notice: ProfileNotice | null;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

/** The customer id in a query string (`?customer=example-saas`), or null. */
export function customerFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get('customer');
  return id && id.trim() !== '' ? id.trim() : null;
}

interface ProfileProviderProps {
  /** The query string to read `customer` from. Defaults to the page's. */
  search?: string;
  /** The customer to show when none is asked for, or when the one asked for doesn't exist. */
  defaultCustomer: string;
  children: ReactNode;
}

/**
 * Loads the active customer's profile, sets its brand colours on the page and makes `t()`, the
 * profile and its roles available to everything below. `?customer=<id>` switches customer.
 */
export function ProfileProvider({ search, defaultCustomer, children }: ProfileProviderProps) {
  const query = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  const value = useMemo<ProfileContextValue>(() => {
    const asked = customerFromSearch(query);
    const known = asked !== null && listProfileIds().includes(asked);
    const profile = loadProfile(known ? asked : defaultCustomer);
    setActiveProfile(profile);
    const translator = createTranslator(profile);
    return { profile, t: translator.t, notice: asked !== null && !known ? { requestedId: asked } : null };
  }, [query, defaultCustomer]);

  useLayoutEffect(() => {
    applyBrand(value.profile);
    document.documentElement.lang = value.profile.language;
  }, [value.profile]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

/**
 * Re-provides the profile with another UI language (the one the person picked, decision 146). Money and
 * dates keep the company's locale; only the words change.
 */
export function ProfileLanguage({ language, children }: { language: Language | null; children: ReactNode }) {
  const parent = useProfileContext();
  const value = useMemo<ProfileContextValue>(() => {
    if (language === null || language === parent.profile.language) return parent;
    const profile = { ...parent.profile, language };
    setActiveProfile(profile);
    return { ...parent, profile, t: createTranslator(profile).t };
  }, [parent, language]);

  // An effect, not a layout effect: it runs after the outer provider's layout effect, which sets the profile's own language.
  useEffect(() => {
    document.documentElement.lang = value.profile.language;
  }, [value.profile.language]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

function useProfileContext(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile, useT and the like need a ProfileProvider above them.');
  return value;
}

export function useProfile(): Profile {
  return useProfileContext().profile;
}

/** `t(key, params)` for the active customer and language. Never throws; a missing key shows as [key] in development. */
export function useT(): Translator['t'] {
  return useProfileContext().t;
}

export function useProfileNotice(): ProfileNotice | null {
  return useProfileContext().notice;
}
