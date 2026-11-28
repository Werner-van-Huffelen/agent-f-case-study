import { AddedRecords } from './shared/Added';
import { useEffect, useMemo } from 'react';
import { Badge, Button } from '../../components';
import type { BadgeColor } from '../../components';
import { toCents } from '../../data/money';
import type { Invoice } from '../../data/types';
import { ScreenHeader, nextStep, stepOfView, stepsFor, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useT, viewOfStep } from '../../app';
import { DataList } from './shared/DataList';
import type { ListColumn } from './shared/DataList';
import { useRangeChips } from './shared/Chips';
import { LoadNotice } from './shared/LoadNotice';
import { Money, useCount, useDate, useOpenQuestions, useOpenLineage } from './shared/parts';
import { selectionTarget } from './shared/selection';
import { useFilter } from './shared/store';
import { applyInvoiceFilter, clearedInvoiceFilter, hasInvoiceFilters, invoiceFilter, isWholeTotal } from './filter';
import { INVOICE_KINDS, INVOICE_STATUS_FILTERS, TOTAL_OF_KIND, kindOf, sortInvoices, statusOf, totalsOf } from './model';
import type { InvoiceKind, InvoiceStatus } from './model';

const STEP = stepOfView('books');

const KIND_LABELS: Record<InvoiceKind | 'all', string> = {
  all: 'books.invoices.kind.all',
  sales: 'books.invoices.kind.sales',
  credit: 'books.invoices.kind.credit',
  supplier: 'books.invoices.kind.supplier',
};
const KIND_COUNTS: Record<InvoiceKind, string> = {
  sales: 'books.invoices.count.sales',
  credit: 'books.invoices.count.credit',
  supplier: 'books.invoices.count.supplier',
};
const KIND_TOTALS: Record<InvoiceKind, string> = {
  sales: 'books.invoices.total.sales',
  credit: 'books.invoices.total.credit',
  supplier: 'books.invoices.total.supplier',
};
const STATUS_FILTER_LABELS = {
  all: 'books.invoices.filter.all',
  open: 'books.invoices.filter.open',
  noPayment: 'books.invoices.filter.noPayment',
  paid: 'books.invoices.filter.paid',
} as const;
const STATUS_LABELS: Record<InvoiceStatus, { key: string; color: BadgeColor }> = {
  paid: { key: 'books.invoices.status.paid', color: 'success' },
  overpaid: { key: 'books.invoices.status.overpaid', color: 'warning' },
  partly: { key: 'books.invoices.status.partly', color: 'gray' },
  open: { key: 'books.invoices.status.open', color: 'gray' },
  noPayment: { key: 'books.invoices.status.noPayment', color: 'warning' },
};

/**
 * Invoices (F6, and step 4 of the onboarding): sales invoices, credit notes and supplier invoices, each
 * with what is still open. It starts on the open sales invoices, so the total under the table is the
 * open receivables of the home screen, and opening it goes down to the rows.
 */
export function BooksScreen() {
  const t = useT();
  const openRow = useOpenLineage();
  const { books } = useAppData();
  const { state, actions } = useApp();
  const { go } = useNavigator();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const questions = useOpenQuestions();
  const count = useCount();
  const date = useDate();
  const [filter, set] = useFilter(invoiceFilter);
  const chips = useRangeChips(filter, set);
  const base = books.baseCurrency;
  const onboarding = stepsFor(permissions.view).includes(STEP);

  useEffect(() => {
    if (onboarding) actions.reachStep(STEP);
  }, [actions, onboarding]);

  const kindCounts = useMemo(() => {
    const counts: Record<InvoiceKind, number> = { sales: 0, credit: 0, supplier: 0 };
    for (const invoice of books.invoices) counts[kindOf(invoice)] += 1;
    return counts;
  }, [books.invoices]);

  const items = useMemo(() => sortInvoices(applyInvoiceFilter(books.invoices, filter)), [books.invoices, filter]);

  const columns: ListColumn<Invoice>[] = [
    {
      key: 'number',
      label: t('books.invoices.col.number'),
      cell: (invoice) => (
        <span className="ds-list__cell">
          <span className="ds-list__primary">{invoice.id}</span>
          <span className="ds-list__secondary">{date(invoice.date)}</span>
        </span>
      ),
    },
    { key: 'partner', label: t('books.invoices.col.partner'), cell: (invoice) => invoice.partner_name },
    {
      key: 'status',
      label: t('books.invoices.col.status'),
      cell: (invoice) => {
        const status = STATUS_LABELS[statusOf(invoice)];
        return (
          <Badge size="sm" color={status.color}>
            {t(status.key)}
          </Badge>
        );
      },
    },
    {
      key: 'gross',
      label: t('books.invoices.col.gross'),
      align: 'right',
      cell: (invoice) => (
        <Money
          cents={toCents(invoice.original.gross.amount)}
          currency={invoice.original.gross.currency}
          target={{ kind: 'invoice', id: invoice.id }}
          label={t('books.invoices.gross.label', { id: invoice.id })}
          provisional={questions.invoiceIds.has(invoice.id)}
        />
      ),
    },
    {
      key: 'open',
      label: t('books.invoices.col.open'),
      align: 'right',
      cell: (invoice) => (
        <Money
          cents={toCents(invoice.payment.open.amount)}
          currency={invoice.payment.open.currency}
          target={{ kind: 'invoice', id: invoice.id }}
          label={t('books.invoices.open.label', { id: invoice.id })}
          provisional={questions.invoiceIds.has(invoice.id)}
        />
      ),
    },
  ];

  // One total per kind on view, so a list of every kind never adds receivables to payables.
  const shownKinds = INVOICE_KINDS.map((kind) => ({ kind, rows: items.filter((invoice) => kindOf(invoice) === kind) })).filter((group) => group.rows.length > 0);
  const single = shownKinds.length === 1;
  const otherCurrency = shownKinds.reduce((sum, group) => sum + totalsOf(group.rows, base).otherCurrency, 0);
  const sums = shownKinds.map((group) => (
    <span key={group.kind} className="ds-list__total">
      <span className="ds-list__total-label">{t(KIND_TOTALS[group.kind])}</span>
      <Money
        cents={totalsOf(group.rows, base).open}
        currency={base}
        target={single && isWholeTotal(filter) ? { kind: 'total', id: TOTAL_OF_KIND[group.kind] } : selectionTarget('invoices', { ...filter, kind: group.kind })}
        label={t(KIND_TOTALS[group.kind])}
        provisional={group.kind === 'sales' && openCounts.total > 0}
      />
    </span>
  ));

  const kind = filter.kind ?? 'all';
  const status = filter.status ?? 'all';
  const next = nextStep(STEP, permissions.view);
  const action =
    onboarding && state.completed.includes(STEP) ? (
      <Button hierarchy="cta" onClick={() => go(next === null ? 'home' : viewOfStep(next))}>
        {t('books.invoices.next')}
      </Button>
    ) : undefined;

  return (
    <>
      <ScreenHeader noSearch title={t('shell.nav.books')} titleId="ds-books-title" subtitle={t('books.invoices.lead')} actions={action} />
      <section aria-labelledby="ds-books-title">
        <DataList
          notice={<LoadNotice kinds={['initial_export', 'delta_export']} />}
          columns={columns}
          items={items}
          rowKey={(invoice) => invoice.id}
          // A click on the row opens where it came from (decision 240).
          onRowClick={(invoice) => openRow({ kind: 'invoice', id: invoice.id })}
          tabs={{
            label: t('books.invoices.kind.label'),
            value: kind,
            onChange: (key) => set({ kind: key === 'all' ? undefined : (key as InvoiceKind) }),
            items: [
              { key: 'all', label: t(KIND_LABELS.all), count: books.invoices.length },
              ...INVOICE_KINDS.map((k) => ({ key: k, label: t(KIND_LABELS[k]), count: kindCounts[k] })),
            ],
          }}
          segments={{
            label: t('books.invoices.filter.label'),
            value: status,
            onChange: (key) => set({ status: key as typeof status }),
            items: INVOICE_STATUS_FILTERS.map((s) => ({ key: s, label: t(STATUS_FILTER_LABELS[s]) })),
          }}
          search={{ label: t('books.invoices.search'), value: filter.text ?? '', onChange: (text) => set({ text: text === '' ? undefined : text }) }}
          chips={chips}
          filtered={hasInvoiceFilters(filter)}
          onClear={() => set(clearedInvoiceFilter)}
          resetKey={JSON.stringify(filter)}
          count={single ? t(KIND_COUNTS[shownKinds[0].kind], { count: count(items.length) }) : t('books.invoices.count.all', { count: count(items.length) })}
          sums={sums}
          note={otherCurrency > 0 ? t('books.invoices.othercurrency', { count: count(otherCurrency) }) : undefined}
          empty={{ title: t('books.invoices.empty.title'), description: t('books.invoices.empty.description') }}
        />
        <AddedRecords kind="invoice" />
      </section>
    </>
  );
}
