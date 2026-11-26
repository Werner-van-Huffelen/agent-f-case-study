import { Alert, Table } from '../../components';
import type { TableRow } from '../../components';
import { balanceLineage } from '../../domain';
import type { BalanceAccountLine } from '../../domain';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';

/** Where the books balance comes from: both sides added up from the postings, and what each account adds to them. */
export function balanceView(ctx: ViewContext, side: 'debits' | 'credits'): LineageView {
  const { t } = ctx;
  return {
    title: t(side === 'debits' ? 'lineage.title.balance.debits' : 'lineage.title.balance.credits'),
    crumbs: [{ key: 'balance', label: t('lineage.breadcrumb.balance') }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <Balance ctx={ctx} />,
  };
}

function Balance({ ctx }: { ctx: ViewContext }) {
  const { t, books, see } = ctx;
  const lineage = balanceLineage(books);

  const account = (row: TableRow) => row.a as BalanceAccountLine;
  const nameOf = (a: BalanceAccountLine) => a.name ?? t('lineage.postings.unknown-account', { account: a.account });
  const columns = [
    {
      key: 'account',
      label: t('lineage.balance.column.account'),
      render: (_: unknown, row: TableRow) => (see.accounting ? `${account(row).account} ${nameOf(account(row))}` : nameOf(account(row))),
    },
    {
      key: 'debit',
      label: t('lineage.postings.column.debit'),
      align: 'right' as const,
      render: (_: unknown, row: TableRow) => (
        <Money
          value={account(row).debits}
          label={t('lineage.balance.account.label', { account: nameOf(account(row)), side: t('lineage.postings.side.debit') })}
          open={{ kind: 'account', id: account(row).account }}
        />
      ),
    },
    {
      key: 'credit',
      label: t('lineage.postings.column.credit'),
      align: 'right' as const,
      render: (_: unknown, row: TableRow) => (
        <Money
          value={account(row).credits}
          label={t('lineage.balance.account.label', { account: nameOf(account(row)), side: t('lineage.postings.side.credit') })}
          open={{ kind: 'account', id: account(row).account }}
        />
      ),
    },
  ];
  const rows = lineage.accounts.map((a) => ({ key: a.account, a }));

  return (
    <>
      <Section>
        <Rows>
          <Row label={t('lineage.account.debits')}>
            <Money value={lineage.debits} />
          </Row>
          <Row label={t('lineage.account.credits')}>
            <Money value={lineage.credits} />
          </Row>
          <Row label={t('lineage.balance.difference')}>
            <Money value={lineage.difference} />
          </Row>
          <Row label={t('lineage.balance.reported.debits')}>
            <Money value={lineage.reportedDebits} />
          </Row>
          <Row label={t('lineage.balance.reported.credits')}>
            <Money value={lineage.reportedCredits} />
          </Row>
        </Rows>
        {lineage.matchesReported && lineage.balanced ? (
          <p className="ds-lineage__note">{t('lineage.balance.matches', { count: lineage.postingCount })}</p>
        ) : (
          <Alert variant="warning" title={t(lineage.balanced ? 'lineage.balance.mismatch.title' : 'lineage.balance.off.title')}>
            {t(lineage.balanced ? 'lineage.balance.mismatch.description' : 'lineage.balance.off.description')}
          </Alert>
        )}
      </Section>
      <Section title={t('lineage.balance.by-account')} intro={t('lineage.balance.by-account.intro')}>
        <Table columns={columns} rows={rows} size="sm" />
      </Section>
    </>
  );
}
