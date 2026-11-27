import { Alert, Badge, EmptyState } from '../../components';
import { transactionLineage } from '../../domain';
import type { TransactionLineage } from '../../domain';
import { Masked, Money, Row, Rows, Section, describeLoad, formatDate } from './shared';
import type { LineageView, ViewContext } from './shared';

/** Where a bank transaction came from: its statement row and load, and what the engine matched it to. */
export function transactionView(ctx: ViewContext, id: string): LineageView | null {
  const { t } = ctx;
  const lineage = transactionLineage(ctx.books, id);
  if (!lineage) return null;
  return {
    title: t('lineage.title.transaction', { id }),
    crumbs: [
      { key: 'transaction', label: id },
      { key: 'source', label: t('lineage.breadcrumb.bank-source', { id: lineage.source.id, file: lineage.source.file }) },
    ],
    tabs: [
      { key: 'where', label: t('lineage.tab.where') },
      { key: 'match', label: t('lineage.tab.match') },
    ],
    render: (tab) => (tab === 'match' ? <Match ctx={ctx} lineage={lineage} /> : <Where ctx={ctx} lineage={lineage} />),
  };
}

function Where({ ctx, lineage }: { ctx: ViewContext; lineage: TransactionLineage }) {
  const { t, locale, see } = ctx;
  const { source } = lineage;
  return (
    <>
      <Section>
        <Rows>
          <Row label={t('lineage.transaction.id')}>{lineage.transactionId}</Row>
          <Row label={t('lineage.transaction.date')}>{formatDate(lineage.bookingDate, locale) ?? t('lineage.unknown')}</Row>
          <Row label={t('lineage.transaction.value-date')}>{formatDate(lineage.valueDate, locale) ?? t('lineage.unknown')}</Row>
          {see.bank && <Row label={t('lineage.transaction.counterparty')}>{lineage.counterpartyName || t('lineage.unknown')}</Row>}
          {see.bank && <Row label={t('lineage.invoice.iban')}>{lineage.counterpartyIban ? <Masked t={t} kind="iban" value={lineage.counterpartyIban} name={t('lineage.invoice.iban')} /> : t('lineage.unknown')}</Row>}
          {see.bank && <Row label={t('lineage.transaction.reference')}>{lineage.reference || t('lineage.unknown')}</Row>}
          <Row label={t('lineage.transaction.amount')}>
            <Money value={lineage.amount} />
          </Row>
        </Rows>
      </Section>
      <Section>
        <Rows>
          <Row label={t('lineage.transaction.source')}>{t('lineage.transaction.source.value', { id: source.id, file: source.file })}</Row>
          <Row label={t('lineage.invoice.load')}>{describeLoad(t, locale, source)}</Row>
        </Rows>
        {source.loadStatus === 'failed' && (
          <Alert variant="warning" title={t('lineage.invoice.load.failed.title')}>
            {t('lineage.invoice.load.failed')}
          </Alert>
        )}
      </Section>
    </>
  );
}

function Match({ ctx, lineage }: { ctx: ViewContext; lineage: TransactionLineage }) {
  const { t, locale, see } = ctx;
  const { match } = lineage;
  if (!match) {
    return (
      <Section>
        <EmptyState title={t('lineage.transaction.match.none.title')} description={t('lineage.transaction.match.none.description')} />
        {lineage.decisionIds.length > 0 && (
          <Rows>
            <Row label={t('lineage.invoice.decisions')}>{t('lineage.invoice.decisions.value', { count: lineage.decisionIds.length })}</Row>
          </Rows>
        )}
      </Section>
    );
  }
  const confidence = new Intl.NumberFormat(locale, { style: 'percent' }).format(match.confidence);
  const accountText = match.account
    ? see.accounting
      ? `${match.account} ${match.accountName ?? ''}`.trim()
      : (match.accountName ?? t('lineage.unknown'))
    : null;
  return (
    <>
      <Section>
        <Rows>
          <Row label={t('lineage.transaction.match.kind')}>{t(`lineage.transaction.kind.${match.kind}`)}</Row>
          <Row label={t('lineage.decided.by')}>{t(`lineage.decided.by.${match.decidedBy}`)}</Row>
          <Row label={t('lineage.decided.confidence')}>
            {confidence}{' '}
            <Badge color={match.confidence < 0.8 ? 'warning' : 'success'} size="sm">
              {match.confidence < 0.8 ? t('lineage.decided.review') : t('lineage.decided.review.no')}
            </Badge>
          </Row>
          {accountText && <Row label={t('lineage.transaction.match.account')}>{accountText}</Row>}
          {lineage.decisionIds.length > 0 && (
            <Row label={t('lineage.invoice.decisions')}>{t('lineage.invoice.decisions.value', { count: lineage.decisionIds.length })}</Row>
          )}
        </Rows>
      </Section>
      {match.invoices.length > 0 && (
        <Section title={t('lineage.transaction.match.invoices')}>
          <ul className="ds-lineage__list">
            {match.invoices.map((invoice) => (
              <li key={invoice.id} className="ds-lineage__item">
                <span>{invoice.partnerName ? `${invoice.id} · ${invoice.partnerName}` : invoice.id}</span>
                {invoice.gross ? (
                  <Money value={invoice.gross} label={t('lineage.transaction.match.invoice.label', { id: invoice.id })} open={{ kind: 'invoice', id: invoice.id }} />
                ) : (
                  <span className="ds-lineage__note">{t('lineage.transaction.match.invoice.unknown')}</span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
