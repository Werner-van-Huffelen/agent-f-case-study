import { Alert, EmptyState } from '../../components';
import { openReceivablesLineage } from '../../domain';
import type { OpenItemLine } from '../../domain';
import { Fragment } from 'react';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';

export function receivablesView(ctx: ViewContext): LineageView {
  const { t } = ctx;
  return {
    title: t('lineage.title.open-receivables'),
    crumbs: [{ key: 'total', label: t('lineage.breadcrumb.open-receivables') }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <Receivables ctx={ctx} />,
  };
}

export function Lines({ ctx, items, labelKey }: { ctx: ViewContext; items: OpenItemLine[]; labelKey: string }) {
  return (
    <ul className="ds-lineage__list">
      {items.map((line) => (
        <li key={line.id} className="ds-lineage__item">
          <span>{line.id}</span>
          <Money value={line.open} label={ctx.t(labelKey, { id: line.id })} open={{ kind: 'invoice', id: line.id }} />
        </li>
      ))}
    </ul>
  );
}

function Receivables({ ctx }: { ctx: ViewContext }) {
  const { t, books } = ctx;
  const lineage = openReceivablesLineage(books);
  const base = books.baseCurrency;
  const nameOf = (partnerId: string) => books.partnerById.get(partnerId)?.name ?? t('lineage.breadcrumb.unknown-partner');

  return (
    <>
      <Section>
        <Rows>
          <Row label={t('lineage.receivables.total')}>
            <Money value={lineage.total} />
          </Row>
          <Row label={t('lineage.receivables.reported')}>
            <Money value={lineage.reported} />
          </Row>
        </Rows>
        {lineage.matchesReported ? (
          <p className="ds-lineage__note">{t('lineage.receivables.matches')}</p>
        ) : (
          <Alert variant="warning" title={t('lineage.receivables.mismatch.title')}>
            {t('lineage.receivables.mismatch.description')}
          </Alert>
        )}
      </Section>

      <Section title={t('lineage.receivables.by-partner')}>
        {lineage.byPartner.length === 0 ? (
          <EmptyState title={t('lineage.receivables.empty.title')} description={t('lineage.receivables.empty.description', { currency: base })} />
        ) : (
          lineage.byPartner.map((partner) => (
            <div key={partner.partnerId} className="ds-lineage__group">
              <div className="ds-lineage__group-head">
                <span className="ds-lineage__group-title">{nameOf(partner.partnerId)}</span>
                <span className="ds-lineage__note">{t('lineage.receivables.partner.count', { count: partner.invoices.length })}</span>
                <Money value={partner.subtotal} />
              </div>
              <Lines ctx={ctx} items={partner.invoices} labelKey="lineage.receivables.invoice.label" />
            </div>
          ))
        )}
      </Section>

      <Section title={t('lineage.receivables.credit-notes')} intro={t('lineage.receivables.credit-notes.intro')}>
        {lineage.creditNotesLeftOut.items.length === 0 ? (
          <p className="ds-lineage__note">{t('lineage.receivables.credit-notes.none')}</p>
        ) : (
          <>
            <Lines ctx={ctx} items={lineage.creditNotesLeftOut.items} labelKey="lineage.receivables.credit-note.label" />
            <Rows>
              <Row label={t('lineage.receivables.credit-notes.total')}>
                <Money value={lineage.creditNotesLeftOut.total} />
              </Row>
              <Row label={t('lineage.receivables.net')}>
                <Money value={lineage.netPosition} />
              </Row>
            </Rows>
          </>
        )}
      </Section>

      {lineage.otherCurrenciesLeftOut.length > 0 && (
        <Section title={t('lineage.receivables.other')} intro={t('lineage.receivables.other.intro', { base })}>
          <Rows>
            {lineage.otherCurrenciesLeftOut.map((other) => (
              <Fragment key={other.currency}>
                <Row label={t('lineage.receivables.other.invoices', { count: other.count, currency: other.currency })}>
                  <Money value={other.total} />
                </Row>
                {other.creditNotes.count > 0 && (
                  <Row label={t('lineage.receivables.other.credit-notes', { count: other.creditNotes.count, currency: other.currency })}>
                    <Money value={other.creditNotes.total} />
                  </Row>
                )}
              </Fragment>
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}
