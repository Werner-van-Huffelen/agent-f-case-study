import { useMemo } from 'react';
import { Alert, Badge, Button } from '../../components';
import { ScreenHeader, useAppData, useNavigator, useProfile, useT } from '../../app';
import { wordsLocale } from '../../profile';
import { DataList } from '../books/shared/DataList';
import type { ListColumn } from '../books/shared/DataList';
import { useRangeChips } from '../books/shared/Chips';
import type { Chip } from '../books/shared/Chips';
import { Money, useCount, useOpenQuestions } from '../books/shared/parts';
import { selectionTarget } from '../books/shared/selection';
import { useFilter } from '../books/shared/store';
import { VAT_DIRECTIONS, hasVatFilters, lineFilter, vatFilter, vatLines, vatTotals } from './filter';
import type { VatDirection, VatLine } from './filter';

const DIRECTION_LABELS: Record<VatDirection, string> = { output: 'books.vat.direction.output', input: 'books.vat.direction.input' };

/**
 * VAT (F6): output VAT and input VAT by month and rate, added up from the postings. A line whose invoices sit
 * behind a tax question that is still open is provisional, and the screen links to that question.
 */
export function VatScreen() {
  const t = useT();
  const profile = useProfile();

  const { books } = useAppData();
  const questions = useOpenQuestions();
  const { go } = useNavigator();
  const count = useCount();
  const [filter, set] = useFilter(vatFilter);
  const rangeChips = useRangeChips(filter, set);
  const base = books.baseCurrency;

  const month = useMemo(() => {
    const format = new Intl.DateTimeFormat(wordsLocale(profile), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return (period: string) => {
      const date = new Date(`${period}-01`);
      return Number.isNaN(date.getTime()) ? period : format.format(date);
    };
  }, [profile]);

  const items = useMemo(() => vatLines(books, filter, questions.taxInvoiceIds), [books, filter, questions.taxInvoiceIds]);
  const totals = vatTotals(items);

  const columns: ListColumn<VatLine>[] = [
    { key: 'period', label: t('books.vat.col.period'), cell: (line) => <span className="ds-list__primary">{month(line.period)}</span> },
    {
      key: 'direction',
      label: t('books.vat.col.direction'),
      cell: (line) => (
        <Badge size="sm" color={line.direction === 'output' ? 'blue-light' : 'gray'}>
          {t(DIRECTION_LABELS[line.direction])}
        </Badge>
      ),
    },
    { key: 'rate', label: t('books.vat.col.rate'), cell: (line) => t('books.vat.rate', { rate: line.rate }) },
    { key: 'invoices', label: t('books.vat.col.invoices'), align: 'right', cell: (line) => count(line.invoices) },
    {
      key: 'vat',
      label: t('books.vat.col.vat'),
      align: 'right',
      cell: (line) => (
        <Money
          cents={line.vat}
          currency={base}
          target={selectionTarget('vat', lineFilter(filter, line))}
          label={t('books.vat.vat.label', { period: month(line.period), rate: line.rate })}
          provisional={line.provisional}
        />
      ),
    },
  ];

  const rates = filter.rates ?? [];
  const chips: Chip[] = [...rates.map((rate) => ({ key: `rate:${rate}`, label: t('books.vat.rate', { rate }), remove: () => set({ rates: rates.filter((other) => other !== rate) }) })), ...rangeChips];
  const direction = filter.direction ?? 'all';
  const review = questions.firstTaxGroupId;

  return (
    <>
      <ScreenHeader noSearch title={t('shell.nav.vat')} titleId="ds-vat-title" subtitle={t('books.vat.lead')} />
      <section aria-labelledby="ds-vat-title">
        <DataList
          notice={
            review === null ? null : (
              <Alert
                variant="warning"
                title={t('books.vat.provisional.title')}
                action={
                  <Button hierarchy="secondary" size="sm" onClick={() => go('decisions', { groupId: review })}>
                    {t('books.vat.provisional.action')}
                  </Button>
                }
              >
                {t('books.vat.provisional.description')}
              </Alert>
            )
          }
          columns={columns}
          items={items}
          rowKey={(line) => line.key}
          segments={{
            label: t('books.vat.filter.label'),
            value: direction,
            onChange: (key) => set({ direction: key === 'all' ? undefined : (key as VatDirection) }),
            items: [{ key: 'all', label: t('books.vat.filter.all') }, ...VAT_DIRECTIONS.map((d) => ({ key: d, label: t(DIRECTION_LABELS[d]) }))],
          }}
          chips={chips}
          filtered={hasVatFilters(filter)}
          onClear={() => set(() => ({}))}
          resetKey={JSON.stringify(filter)}
          count={t('books.vat.count', { count: count(items.length) })}
          sums={
            <>
              {filter.direction !== 'input' && (
                <span className="ds-list__total">
                  <span className="ds-list__total-label">{t('books.vat.total.output')}</span>
                  <Money cents={totals.output} currency={base} target={selectionTarget('vat', filter, 'output')} label={t('books.vat.total.output')} provisional={items.some((line) => line.direction === 'output' && line.provisional)} />
                </span>
              )}
              {filter.direction !== 'output' && (
                <span className="ds-list__total">
                  <span className="ds-list__total-label">{t('books.vat.total.input')}</span>
                  <Money cents={totals.input} currency={base} target={selectionTarget('vat', filter, 'input')} label={t('books.vat.total.input')} provisional={items.some((line) => line.direction === 'input' && line.provisional)} />
                </span>
              )}
            </>
          }
          empty={{ title: t('books.vat.empty.title'), description: t('books.vat.empty.description') }}
        />
      </section>
    </>
  );
}
