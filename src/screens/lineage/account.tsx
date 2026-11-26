import { useState } from 'react';
import { Button, Table } from '../../components';
import type { TableRow } from '../../components';
import { accountLineage } from '../../domain';
import type { AccountPostingLine, LineageTarget } from '../../domain';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';

const PAGE = 100;

export function accountView(ctx: ViewContext, id: string): LineageView | null {
  const { t, books } = ctx;
  const lineage = accountLineage(books, id);
  if (!lineage) return null;
  const label = ctx.see.accounting ? `${lineage.account} ${lineage.name}` : lineage.name;
  return {
    title: t('lineage.title.account', { account: label }),
    crumbs: [{ key: 'account', label: t('lineage.breadcrumb.account', { account: label }) }],
    tabs: [
      { key: 'where', label: t('lineage.tab.where') },
      { key: 'postings', label: t('lineage.tab.postings') },
    ],
    render: (tab) => (tab === 'postings' ? <AccountPostings ctx={ctx} id={id} /> : <AccountWhere ctx={ctx} id={id} />),
  };
}

function AccountWhere({ ctx, id }: { ctx: ViewContext; id: string }) {
  const { t, books, chart, see } = ctx;
  const lineage = accountLineage(books, id)!;
  return (
    <Section>
      <Rows>
        <Row label={t('lineage.account.name')}>{lineage.name}</Row>
        {see.accounting && <Row label={t('lineage.account.number')}>{lineage.account}</Row>}
        <Row label={t('lineage.account.type')}>{t(`lineage.account.type.${lineage.type}`)}</Row>
        <Row label={t('lineage.account.chart')}>{chart}</Row>
        <Row label={t('lineage.account.count')}>{lineage.postings.length}</Row>
        {see.accounting && (
          <>
            <Row label={t('lineage.account.debits')}>
              <Money value={lineage.debits} />
            </Row>
            <Row label={t('lineage.account.credits')}>
              <Money value={lineage.credits} />
            </Row>
          </>
        )}
        <Row label={t('lineage.account.balance')}>
          <Money value={lineage.balance} />
        </Row>
      </Rows>
    </Section>
  );
}

function AccountPostings({ ctx, id }: { ctx: ViewContext; id: string }) {
  const { t, books, see } = ctx;
  const lineage = accountLineage(books, id)!;
  const [shown, setShown] = useState(PAGE);
  if (lineage.postings.length === 0) return <p className="ds-lineage__note">{t('lineage.account.postings.empty')}</p>;

  const line = (row: TableRow) => row.p as AccountPostingLine;
  const open = (l: AccountPostingLine): LineageTarget => ({ kind: 'invoice', id: l.invoiceId });
  const plain = (l: AccountPostingLine) => ({ cents: l.debit.cents - l.credit.cents, currency: l.debit.currency });
  const columns = [
    {
      key: 'invoice',
      label: t('lineage.account.posting.invoice'),
      render: (_: unknown, row: TableRow) => line(row).invoiceId,
    },
    ...(see.accounting
      ? [
          {
            key: 'debit',
            label: t('lineage.postings.column.debit'),
            align: 'right' as const,
            render: (_: unknown, row: TableRow) =>
              line(row).debit.cents === 0 ? null : <Money value={line(row).debit} label={t('lineage.account.posting.label', { id: line(row).invoiceId, account: id })} open={open(line(row))} />,
          },
          {
            key: 'credit',
            label: t('lineage.postings.column.credit'),
            align: 'right' as const,
            render: (_: unknown, row: TableRow) =>
              line(row).credit.cents === 0 ? null : <Money value={line(row).credit} label={t('lineage.account.posting.label', { id: line(row).invoiceId, account: id })} open={open(line(row))} />,
          },
        ]
      : [
          {
            key: 'amount',
            label: t('lineage.postings.column.amount'),
            align: 'right' as const,
            render: (_: unknown, row: TableRow) => (
              <Money value={plain(line(row))} label={t('lineage.account.posting.label', { id: line(row).invoiceId, account: lineage.name })} open={open(line(row))} />
            ),
          },
        ]),
  ];
  const rows = lineage.postings.slice(0, shown).map((p, i) => ({ key: `${p.invoiceId}-${i}`, p }));
  const rest = lineage.postings.length - shown;

  return (
    <Section intro={t('lineage.account.postings.intro')}>
      <Table columns={columns} rows={rows} size="sm" />
      <p className="ds-lineage__note">{t('lineage.account.posting.shown', { shown: rows.length, total: lineage.postings.length })}</p>
      {rest > 0 && (
        <Button hierarchy="secondary" size="sm" onClick={() => setShown(shown + PAGE)}>
          {t('lineage.account.posting.more', { count: Math.min(PAGE, rest) })}
        </Button>
      )}
    </Section>
  );
}
