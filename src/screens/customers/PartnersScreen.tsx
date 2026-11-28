import { useMemo } from 'react';
import { Badge, Button } from '../../components';
import type { BadgeColor } from '../../components';
import { ScreenHeader, useAppData, useNavigator, useOpenCounts, usePermissions, useProfile, useT } from '../../app';
import { wordsLocale } from '../../profile';
import type { Partner } from '../../data/types';
import { AddedRecords } from '../books/shared/Added';
import { DataList } from '../books/shared/DataList';
import type { ListColumn } from '../books/shared/DataList';
import { useRangeChips } from '../books/shared/Chips';
import type { Chip } from '../books/shared/Chips';
import { Masked, Money, useCount, useOpenQuestions } from '../books/shared/parts';
import { selectionTarget } from '../books/shared/selection';
import { useFilter } from '../books/shared/store';
import type { FilterStore } from '../books/shared/store';
import { PARTNER_STATUS_FILTERS, applyPartnerFilter, clearedPartnerFilter, hasPartnerFilters, isWholePartnerTotal, partnerRows } from './filter';
import type { PartnerFilter, PartnerRow, VatIdStatus } from './filter';

const VAT_LABELS: Record<VatIdStatus, { key: string; color: BadgeColor }> = {
  recorded: { key: 'books.partners.vat.recorded', color: 'gray' },
  looksWrong: { key: 'books.partners.vat.looksWrong', color: 'warning' },
  missing: { key: 'books.partners.vat.missing', color: 'warning' },
};
const STATUS_FILTER_LABELS = { all: 'books.partners.filter.all', open: 'books.partners.filter.open', question: 'books.partners.filter.question' } as const;

/** What differs between the two lists: the words, and which total the open amount adds up to. */
interface Kind {
  type: Partner['type'];
  title: string;
  words: { lead: string; search: string; count: string; total: string; empty: string; emptyText: string; amountLabel: string };
  total: 'openReceivables' | 'openPayables';
}

export const CUSTOMERS: Kind = {
  type: 'customer',
  title: 'shell.nav.customers',
  words: {
    lead: 'books.customers.lead',
    search: 'books.customers.search',
    count: 'books.customers.count',
    total: 'books.customers.total',
    empty: 'books.customers.empty.title',
    emptyText: 'books.customers.empty.description',
    amountLabel: 'books.customers.amount.label',
  },
  total: 'openReceivables',
};
export const SUPPLIERS: Kind = {
  type: 'supplier',
  title: 'shell.nav.suppliers',
  words: {
    lead: 'books.suppliers.lead',
    search: 'books.suppliers.search',
    count: 'books.suppliers.count',
    total: 'books.suppliers.total',
    empty: 'books.suppliers.empty.title',
    emptyText: 'books.suppliers.empty.description',
    amountLabel: 'books.suppliers.amount.label',
  },
  total: 'openPayables',
};

/**
 * Customers and Suppliers (F6): each partner with what is open, the number of invoices, the country and the
 * state of the VAT id. E-mail and IBAN are masked (F12) and left out for roles that may not see them. A partner
 * with a question still open links to its group in the review.
 */
export function PartnersScreen({ kind, store }: { kind: Kind; store: FilterStore<PartnerFilter> }) {
  const t = useT();
  const profile = useProfile();

  const { books } = useAppData();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const questions = useOpenQuestions();
  const { go } = useNavigator();
  const count = useCount();
  const [filter, set] = useFilter(store);
  const rangeChips = useRangeChips(filter, set);
  const base = books.baseCurrency;

  const countryName = useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames(wordsLocale(profile), { type: 'region' });
    } catch {
      names = null;
    }
    return (code: string) => {
      try {
        return names?.of(code) ?? code;
      } catch {
        return code;
      }
    };
  }, [profile]);

  const all = useMemo(() => partnerRows(books, kind.type, questions.groupOfPartner, filter), [books, kind.type, questions.groupOfPartner, filter]);
  const items = useMemo(() => applyPartnerFilter(all, filter), [all, filter]);

  const columns: ListColumn<PartnerRow>[] = [
    {
      key: 'name',
      label: t('books.partners.col.name'),
      cell: (row) => (
        <span className="ds-list__cell">
          <span className="ds-list__primary">{row.name}</span>
          <span className="ds-list__secondary">{row.id}</span>
        </span>
      ),
    },
    { key: 'country', label: t('books.partners.col.country'), cell: (row) => (row.country === null ? <span className="ds-list__unknown">{t('books.unknown')}</span> : countryName(row.country)) },
    {
      key: 'vat',
      label: t('books.partners.col.vat'),
      cell: (row) => {
        const status = VAT_LABELS[row.vatId];
        return (
          <Badge size="sm" color={status.color}>
            {t(status.key)}
          </Badge>
        );
      },
    },
    ...(permissions.canSeeContactDetails ? [{ key: 'email', label: t('books.partners.col.email'), cell: (row: PartnerRow) => <Masked kind="email" value={row.email} name={t('books.partners.email.name')} /> }] : []),
    ...(permissions.canSeeBankDetails ? [{ key: 'iban', label: t('books.partners.col.iban'), cell: (row: PartnerRow) => <Masked kind="iban" value={row.iban} name={t('books.partners.iban.name')} /> }] : []),
    { key: 'invoices', label: t('books.partners.col.invoices'), align: 'right', cell: (row) => count(row.invoices) },
    {
      key: 'open',
      label: t('books.partners.col.open'),
      align: 'right',
      cell: (row) => <Money cents={row.open} currency={base} target={{ kind: 'partner', id: row.id, dateFrom: filter.dateFrom, dateTo: filter.dateTo }} label={t(kind.words.amountLabel, { id: row.id })} provisional={kind.type === 'customer' && row.groupId !== null} />,
    },
    {
      key: 'question',
      label: t('books.partners.col.question'),
      cell: (row) =>
        row.groupId === null ? null : (
          <Button hierarchy="link-color" size="sm" aria-label={t('books.partners.question.label', { id: row.id })} onClick={() => go('decisions', { groupId: row.groupId })}>
            {t('books.partners.question')}
          </Button>
        ),
    },
  ];

  const countries = filter.countries ?? [];
  const chips: Chip[] = [
    ...countries.map((code) => ({ key: `country:${code}`, label: countryName(code), remove: () => set({ countries: countries.filter((other) => other !== code) }) })),
    ...rangeChips,
  ];
  const status = filter.status ?? 'all';
  const total = items.reduce((sum, row) => sum + row.open, 0);

  return (
    <>
      <ScreenHeader title={t(kind.title)} titleId={`ds-partners-title-${kind.type}`} subtitle={t(kind.words.lead)} />
      <section aria-labelledby={`ds-partners-title-${kind.type}`}>
        <DataList
          columns={columns}
          items={items}
          rowKey={(row) => row.id}
          segments={{
            label: t('books.partners.filter.label'),
            value: status,
            onChange: (key) => set({ status: key as typeof status }),
            items: PARTNER_STATUS_FILTERS.map((s) => ({ key: s, label: t(STATUS_FILTER_LABELS[s]) })),
          }}
          search={{ label: t(kind.words.search), value: filter.text ?? '', onChange: (text) => set({ text: text === '' ? undefined : text }) }}
          chips={chips}
          filtered={hasPartnerFilters(filter)}
          onClear={() => set(clearedPartnerFilter)}
          resetKey={JSON.stringify(filter)}
          count={t(kind.words.count, { count: count(items.length) })}
          sums={
            <span className="ds-list__total">
              <span className="ds-list__total-label">{t(kind.words.total)}</span>
              <Money
                cents={total}
                currency={base}
                target={isWholePartnerTotal(filter) ? { kind: 'total', id: kind.total } : selectionTarget(kind.type === 'customer' ? 'customers' : 'suppliers', filter)}
                label={t(kind.words.total)}
                provisional={kind.type === 'customer' && openCounts.total > 0}
              />
            </span>
          }
          empty={{ title: t(kind.words.empty), description: t(kind.words.emptyText) }}
        />
        <AddedRecords kind={kind.type} />
      </section>
    </>
  );
}
