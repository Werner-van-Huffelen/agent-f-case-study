import { useMemo } from 'react';
import { Badge } from '../../components';
import type { BadgeColor } from '../../components';
import { sumCents } from '../../data/money';
import { ScreenHeader, useAppData, usePermissions, useT } from '../../app';
import { DataList } from '../books/shared/DataList';
import type { ListColumn } from '../books/shared/DataList';
import { useRangeChips } from '../books/shared/Chips';
import type { Chip } from '../books/shared/Chips';
import { Money, useCount, useOpenQuestions, useOpenLineage } from '../books/shared/parts';
import { selectionTarget } from '../books/shared/selection';
import { useFilter } from '../books/shared/store';
import { ACCOUNT_TYPES, accountFilter, accountRows, applyAccountFilter, hasAccountFilters, isWholeBooks } from './filter';
import type { AccountRow, AccountType } from './filter';

const TYPE_LABELS: Record<AccountType, string> = {
  asset: 'books.accounts.type.asset',
  liability: 'books.accounts.type.liability',
  revenue: 'books.accounts.type.revenue',
  expense: 'books.accounts.type.expense',
};
const TYPE_COLORS: Record<AccountType, BadgeColor> = { asset: 'blue-light', liability: 'orange', revenue: 'success', expense: 'gray' };

/**
 * Accounts (F6): the chart of accounts with the balances the postings add up to. The two sides under the
 * table are the books' debits and credits, and they are equal. The tax advisor reads number first, the finance lead name first (F11).
 */
export function AccountsScreen() {
  const t = useT();
  const openRow = useOpenLineage();
  const { books } = useAppData();
  const permissions = usePermissions();
  const questions = useOpenQuestions();
  const count = useCount();
  const [filter, set] = useFilter(accountFilter);
  const rangeChips = useRangeChips(filter, set);
  const base = books.baseCurrency;
  const accountFirst = permissions.view === 'books';

  const all = useMemo(() => accountRows(books, filter), [books, filter]);
  const items = useMemo(() => applyAccountFilter(all, filter), [all, filter]);

  // Accounts that an invoice with a question still open posts to: their balances may still move.
  const provisional = useMemo(() => {
    const accounts = new Set<string>();
    for (const id of questions.invoiceIds) for (const posting of books.invoiceById.get(id)?.postings ?? []) accounts.add(posting.account);
    return accounts;
  }, [books, questions.invoiceIds]);

  const amount = (row: AccountRow, side: 'debit' | 'credit' | 'balance') => (
    <Money
      cents={row[side]}
      currency={base}
      target={{ kind: 'account', id: row.account }}
      label={t(`books.accounts.${side}.label`, { account: row.account })}
      provisional={provisional.has(row.account)}
    />
  );
  const numberCell: ListColumn<AccountRow> = { key: 'number', label: t('books.accounts.col.number'), cell: (row) => <span className="ds-list__primary">{row.account}</span> };
  const nameCell: ListColumn<AccountRow> = {
    key: 'name',
    label: t('books.accounts.col.name'),
    cell: (row) => (accountFirst ? row.name : <span className="ds-list__cell"><span className="ds-list__primary">{row.name}</span><span className="ds-list__secondary">{row.account}</span></span>),
  };
  const columns: ListColumn<AccountRow>[] = [
    ...(accountFirst ? [numberCell, nameCell] : [nameCell]),
    {
      key: 'type',
      label: t('books.accounts.col.type'),
      cell: (row) => (
        <Badge size="sm" color={TYPE_COLORS[row.type]}>
          {t(TYPE_LABELS[row.type])}
        </Badge>
      ),
    },
    { key: 'debit', label: t('books.accounts.col.debit'), align: 'right', cell: (row) => amount(row, 'debit') },
    { key: 'credit', label: t('books.accounts.col.credit'), align: 'right', cell: (row) => amount(row, 'credit') },
    { key: 'balance', label: t('books.accounts.col.balance'), align: 'right', cell: (row) => amount(row, 'balance') },
  ];

  const types = filter.types ?? [];
  const chips: Chip[] = [
    ...(types.length > 1 ? types.map((type) => ({ key: `type:${type}`, label: t(TYPE_LABELS[type]), remove: () => set({ types: types.filter((other) => other !== type) }) })) : []),
    ...(filter.accountIds ?? []).map((id) => ({
      key: `account:${id}`,
      label: `${id} ${books.accountById.get(id)?.name ?? ''}`.trim(),
      remove: () => set({ accountIds: (filter.accountIds ?? []).filter((other) => other !== id) }),
    })),
    ...rangeChips,
  ];

  const debits = sumCents(items.map((row) => row.debit));
  const credits = sumCents(items.map((row) => row.credit));
  const whole = isWholeBooks(filter);

  return (
    <>
      <ScreenHeader noSearch title={t('shell.nav.accounts')} titleId="ds-accounts-title" subtitle={t('books.accounts.lead')} />
      <section aria-labelledby="ds-accounts-title">
        <DataList
          columns={columns}
          items={items}
          rowKey={(row) => row.account}
          // A click on the row opens where it came from (decision 240).
          onRowClick={(row) => openRow({ kind: 'account', id: row.account })}
          segments={{
            label: t('books.accounts.filter.label'),
            value: types.length === 1 ? types[0] : 'all',
            onChange: (key) => set({ types: key === 'all' ? undefined : [key as AccountType] }),
            items: [{ key: 'all', label: t('books.accounts.filter.all') }, ...ACCOUNT_TYPES.map((type) => ({ key: type, label: t(TYPE_LABELS[type]) }))],
          }}
          search={{ label: t('books.accounts.search'), value: filter.text ?? '', onChange: (text) => set({ text: text === '' ? undefined : text }) }}
          chips={chips}
          filtered={hasAccountFilters(filter)}
          onClear={() => set(() => ({}))}
          resetKey={JSON.stringify(filter)}
          count={t('books.accounts.count', { count: count(items.length) })}
          sums={
            <>
              <span className="ds-list__total">
                <span className="ds-list__total-label">{t('books.accounts.total.debit')}</span>
                <Money cents={debits} currency={base} target={whole ? { kind: 'total', id: 'balanceDebits' } : selectionTarget('accounts', filter, 'debit')} label={t('books.accounts.total.debit')} />
              </span>
              <span className="ds-list__total">
                <span className="ds-list__total-label">{t('books.accounts.total.credit')}</span>
                <Money cents={credits} currency={base} target={whole ? { kind: 'total', id: 'balanceCredits' } : selectionTarget('accounts', filter, 'credit')} label={t('books.accounts.total.credit')} />
              </span>
            </>
          }
          note={whole && debits !== credits ? t('books.accounts.unbalanced') : undefined}
          empty={{ title: t('books.accounts.empty.title'), description: t('books.accounts.empty.description') }}
        />
      </section>
    </>
  );
}
