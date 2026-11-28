import { useEffect, useState } from 'react';
import { Button, InputField } from '../../components';
import { useNavigator } from '../../app/Navigation';
import { useProfile, useT } from '../../profile';
import { formatMoney } from '../../data/money';
import { parseCents } from '../handover/BeforeHandover';
import { accountFilter } from '../accounts/filter';
import { bankFilter } from '../bank/filter';
import { invoiceFilter } from '../books/filter';
import { customerFilter } from '../customers/filter';
import { supplierFilter } from '../suppliers/filter';
import { vatFilter } from '../vat/filter';
import { useFilter } from '../books/shared/store';
import type { FilterStore, RangeFilter } from '../books/shared/store';

const STORES: Partial<Record<string, FilterStore<RangeFilter>>> = {
  books: invoiceFilter as unknown as FilterStore<RangeFilter>,
  bank: bankFilter as unknown as FilterStore<RangeFilter>,
  accounts: accountFilter as unknown as FilterStore<RangeFilter>,
  customers: customerFilter as unknown as FilterStore<RangeFilter>,
  suppliers: supplierFilter as unknown as FilterStore<RangeFilter>,
  vat: vatFilter as unknown as FilterStore<RangeFilter>,
};

/**
 * Filters, the usual way (decision 248): amount from and to, date from and to, set straight on the list the
 * panel opened on, next to typing a sentence. Shown on the list screens only.
 */
export function FilterControls() {
  const { view } = useNavigator();
  const store = STORES[view];
  return store ? <Controls key={view} store={store} /> : null;
}

function Controls({ store }: { store: FilterStore<RangeFilter> }) {
  const t = useT();
  const profile = useProfile();
  const [filter, set] = useFilter(store);
  const plain = (cents: number | undefined) => (cents === undefined ? '' : formatMoney(cents, 'EUR', profile.locale).replace(/\s?€|€\s?/, ''));
  const [min, setMin] = useState(plain(filter.amountMin));
  const [max, setMax] = useState(plain(filter.amountMax));
  // A filter set elsewhere (a chip removed, a sentence) shows here too.
  useEffect(() => setMin(plain(filter.amountMin)), [filter.amountMin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMax(plain(filter.amountMax)), [filter.amountMax]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (text: string, key: 'amountMin' | 'amountMax') => {
    const cents = text.trim() === '' ? undefined : parseCents(text);
    if (cents === null) return;
    set({ [key]: cents } as Partial<RangeFilter>);
  };
  const any = filter.amountMin !== undefined || filter.amountMax !== undefined || filter.dateFrom !== undefined || filter.dateTo !== undefined;
  return (
    <section className="ds-search__filters" aria-labelledby="ds-search-filters">
      <h3 id="ds-search-filters" className="ds-search__filters-title">{t('views.filters.title')}</h3>
      <div className="ds-search__filters-grid">
        <InputField size="sm" label={t('views.filters.amountMin')} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} onBlur={() => commit(min, 'amountMin')} onKeyDown={(e) => e.key === 'Enter' && commit(min, 'amountMin')} placeholder="0,00" />
        <InputField size="sm" label={t('views.filters.amountMax')} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} onBlur={() => commit(max, 'amountMax')} onKeyDown={(e) => e.key === 'Enter' && commit(max, 'amountMax')} placeholder="0,00" />
        <InputField size="sm" label={t('views.filters.dateFrom')} htmlType="date" value={filter.dateFrom ?? ''} onChange={(e) => set({ dateFrom: e.target.value || undefined })} />
        <InputField size="sm" label={t('views.filters.dateTo')} htmlType="date" value={filter.dateTo ?? ''} onChange={(e) => set({ dateTo: e.target.value || undefined })} />
      </div>
      {any && (
        <Button hierarchy="link-gray" size="sm" onClick={() => set({ amountMin: undefined, amountMax: undefined, dateFrom: undefined, dateTo: undefined })}>
          {t('views.filters.clear')}
        </Button>
      )}
    </section>
  );
}
