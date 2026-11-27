import { useMemo } from 'react';
import { useProfile } from '../../profile';

/** A country's name in the customer's language, from its code. */
export function useCountryName() {
  const { locale } = useProfile();
  return useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    return (code: string | null) => {
      if (!code) return '';
      try {
        return names.of(code) ?? code;
      } catch {
        return code;
      }
    };
  }, [locale]);
}
