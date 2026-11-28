import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { EmptyState } from '../../components';
import type { SelectionTarget } from '../../app/Navigation';
import type { RangeFilter } from '../books/shared/store';
import { useOpenQuestions } from '../books/shared/parts';
import { Money, Row, Rows, Section, formatDate } from './shared';
import type { LineageView, ViewContext } from './shared';
import { selectionRows } from './rows';

/** A list this long is cut: the panel shows the first rows and says how many more there are. */
export const SELECTION_LIMIT = 100;

const TITLES = {
  invoices: 'books.lineage.selection.title.invoices',
  bank: 'books.lineage.selection.title.bank',
  accounts: 'books.lineage.selection.title.accounts',
  customers: 'books.lineage.selection.title.customers',
  suppliers: 'books.lineage.selection.title.suppliers',
  vat: 'books.lineage.selection.title.vat',
  records: 'books.lineage.selection.title.records',
} as const;
const KIND_WORDS = { all: 'books.invoices.kind.all', sales: 'books.invoices.kind.sales', credit: 'books.invoices.kind.credit', supplier: 'books.invoices.kind.supplier' } as const;
const INVOICE_STATUS_WORDS = { all: 'books.invoices.filter.all', open: 'books.invoices.filter.open', noPayment: 'books.invoices.filter.noPayment', paid: 'books.invoices.filter.paid' } as const;
const BANK_STATUS_WORDS = { all: 'books.bank.filter.all', matched: 'books.bank.filter.matched', unmatched: 'books.bank.filter.unmatched' } as const;
const PARTNER_STATUS_WORDS = { all: 'books.partners.filter.all', open: 'books.partners.filter.open', question: 'books.partners.filter.question' } as const;
const ACCOUNT_TYPE_WORDS = { asset: 'books.accounts.type.asset', liability: 'books.accounts.type.liability', revenue: 'books.accounts.type.revenue', expense: 'books.accounts.type.expense' } as const;
const DIRECTION_WORDS = { output: 'books.vat.direction.output', input: 'books.vat.direction.input' } as const;

export function selectionView(ctx: ViewContext, target: SelectionTarget): LineageView {
  const { t } = ctx;
  return {
    title: target.title ?? t(TITLES[target.screen]),
    crumbs: [{ key: 'selection', label: t('books.lineage.selection.crumb') }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <Selection ctx={ctx} target={target} />,
  };
}

/** The filters a selection had, as the pieces of one line: the words, and amounts as amounts. */
/** A country's name in the customer's language; the code itself when the browser doesn't know it. */
function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function filterPieces(ctx: ViewContext, target: SelectionTarget): ReactNode[] {
  const { t, books, locale } = ctx;
  const pieces: ReactNode[] = [];
  const f = target.filter as RangeFilter & { partnerIds?: string[]; text?: string; status?: string; kind?: string; types?: string[]; countries?: string[]; direction?: string; rates?: number[]; accountIds?: string[] };
  if (target.screen === 'invoices' && f.kind) pieces.push(t(KIND_WORDS[f.kind as keyof typeof KIND_WORDS]));
  if (target.screen === 'invoices' && f.status && f.status !== 'all') pieces.push(t(INVOICE_STATUS_WORDS[f.status as keyof typeof INVOICE_STATUS_WORDS]));
  if (target.screen === 'bank' && f.status && f.status !== 'all') pieces.push(t(BANK_STATUS_WORDS[f.status as keyof typeof BANK_STATUS_WORDS]));
  if ((target.screen === 'customers' || target.screen === 'suppliers') && f.status && f.status !== 'all') pieces.push(t(PARTNER_STATUS_WORDS[f.status as keyof typeof PARTNER_STATUS_WORDS]));
  for (const type of f.types ?? []) pieces.push(t(ACCOUNT_TYPE_WORDS[type as keyof typeof ACCOUNT_TYPE_WORDS]));
  if (f.direction) pieces.push(t(DIRECTION_WORDS[f.direction as keyof typeof DIRECTION_WORDS]));
  for (const rate of f.rates ?? []) pieces.push(t('books.vat.rate', { rate }));
  for (const country of f.countries ?? []) pieces.push(countryName(country, ctx.wordsLocale));
  if ((f.text ?? '').trim() !== '') pieces.push(t('books.lineage.selection.text', { text: (f.text ?? '').trim() }));
  for (const id of f.partnerIds ?? []) pieces.push(books.partnerById.get(id)?.name ?? id);
  for (const id of f.accountIds ?? []) pieces.push(`${id} ${books.accountById.get(id)?.name ?? ''}`.trim());
  const money = (cents: number) => <Money value={{ cents, currency: books.baseCurrency }} />;
  if (f.amountMin !== undefined) pieces.push(<>{t('books.chips.amountMin')} {money(f.amountMin)}</>);
  if (f.amountMax !== undefined) pieces.push(<>{t('books.chips.amountMax')} {money(f.amountMax)}</>);
  if (f.dateFrom !== undefined) pieces.push(t('books.chips.dateFrom', { date: formatDate(f.dateFrom, locale) ?? f.dateFrom }));
  if (f.dateTo !== undefined) pieces.push(t('books.chips.dateTo', { date: formatDate(f.dateTo, locale) ?? f.dateTo }));
  return pieces;
}

function Selection({ ctx, target }: { ctx: ViewContext; target: SelectionTarget }) {
  const { t, books } = ctx;
  const questions = useOpenQuestions();
  const { rows, total } = selectionRows(books, target, { groupOfPartner: questions.groupOfPartner, seeBankDetails: ctx.see.bank, locale: ctx.locale });
  const shown = rows.slice(0, SELECTION_LIMIT);
  const pieces = filterPieces(ctx, target);

  return (
    <>
      <Section>
        <Rows>
          <Row label={t('books.lineage.selection.count')}>{rows.length}</Row>
          <Row label={t('books.lineage.selection.total')}>
            <Money value={total} />
          </Row>
        </Rows>
        {/* Exactly these records has no filter to report (decision 188). */}
        {target.screen !== 'records' && <p className="ds-lineage__note">
          {t('books.lineage.selection.filters')}{' '}
          {pieces.length === 0
            ? t('books.lineage.selection.nofilters')
            : pieces.map((piece, index) => (
                <Fragment key={index}>
                  {index > 0 && ' · '}
                  {piece}
                </Fragment>
              ))}
        </p>}
      </Section>
      <Section title={t('books.lineage.selection.rows')}>
        {rows.length === 0 ? (
          <EmptyState title={t('books.lineage.selection.empty.title')} description={t('books.lineage.selection.empty.description')} />
        ) : (
          <ul className="ds-lineage__list">
            {shown.map((row) => (
              <li key={row.key} className="ds-lineage__item">
                <span>{row.sub ? `${row.label} · ${row.sub}` : row.label}</span>
                <Money value={row.money} label={t('books.lineage.selection.row.label', { id: row.label })} open={row.target} />
              </li>
            ))}
          </ul>
        )}
        {rows.length > shown.length && <p className="ds-lineage__note">{t('books.lineage.selection.more', { shown: shown.length, count: rows.length })}</p>}
        {rows.some((row) => !row.inTotal) && <p className="ds-lineage__note">{t('books.lineage.selection.other', { count: rows.filter((row) => !row.inTotal).length })}</p>}
      </Section>
    </>
  );
}
