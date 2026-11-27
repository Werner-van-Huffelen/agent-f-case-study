import { useMemo } from 'react';
import { useProfile, wordsLocale } from '../../profile';

/** A country's name in the customer's language, from its code. */
export function useCountryName() {
  const profile = useProfile();
  return useMemo(() => {
    const names = new Intl.DisplayNames([wordsLocale(profile)], { type: 'region' });
    return (code: string | null) => {
      if (!code) return '';
      try {
        return names.of(code) ?? code;
      } catch {
        return code;
      }
    };
  }, [profile]);
}
