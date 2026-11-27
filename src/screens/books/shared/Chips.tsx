import type { ReactNode } from 'react';
import { Amount, Tag } from '../../../components';
import { useAppData } from '../../../app';
import { useProfile, useT } from '../../../profile';
import { useDate } from './parts';
import type { RangeFilter } from './store';

export interface Chip {
  key: string;
  label: ReactNode;
  remove: () => void;
}

/** The filters that are on and have no control of their own, each one removable. */
export function FilterChips({ chips }: { chips: Chip[] }) {
  const t = useT();
  if (chips.length === 0) return null;
  return (
    <ul className="ds-list__chips" aria-label={t('books.chips.label')}>
      {chips.map((chip) => (
        <li key={chip.key}>
          <Tag size="sm" action="x-close" onClose={chip.remove}>
            {chip.label}
          </Tag>
        </li>
      ))}
    </ul>
  );
}

type Patch<F> = (patch: Partial<F>) => void;

/**
 * Chips for the parts of a filter every list shares: partners, an amount range and a date range.
 * Only what is set shows, so a screen that uses part of it gets part of it.
 */
export function useRangeChips<F extends RangeFilter & { partnerIds?: string[] }>(filter: F, set: Patch<F>): Chip[] {
  const t = useT();
  const date = useDate();
  const { locale } = useProfile();
  const { books } = useAppData();
  const currency = books.baseCurrency;
  const chips: Chip[] = [];

  for (const id of filter.partnerIds ?? []) {
    const rest = (filter.partnerIds ?? []).filter((other) => other !== id);
    chips.push({
      key: `partner:${id}`,
      label: books.partnerById.get(id)?.name ?? id,
      remove: () => set({ partnerIds: rest.length > 0 ? rest : undefined } as Partial<F>),
    });
  }
  const money = (cents: number) => <Amount cents={cents} currency={currency} locale={locale} align="start" />;
  if (filter.amountMin !== undefined)
    chips.push({
      key: 'amountMin',
      label: (
        <>
          {t('books.chips.amountMin')} {money(filter.amountMin)}
        </>
      ),
      remove: () => set({ amountMin: undefined } as Partial<F>),
    });
  if (filter.amountMax !== undefined)
    chips.push({
      key: 'amountMax',
      label: (
        <>
          {t('books.chips.amountMax')} {money(filter.amountMax)}
        </>
      ),
      remove: () => set({ amountMax: undefined } as Partial<F>),
    });
  if (filter.dateFrom !== undefined) chips.push({ key: 'dateFrom', label: t('books.chips.dateFrom', { date: date(filter.dateFrom) }), remove: () => set({ dateFrom: undefined } as Partial<F>) });
  if (filter.dateTo !== undefined) chips.push({ key: 'dateTo', label: t('books.chips.dateTo', { date: date(filter.dateTo) }), remove: () => set({ dateTo: undefined } as Partial<F>) });
  return chips;
}
