import { Alert, EmptyState } from '../../components';
import { openCreditNotesLineage, openPayablesLineage } from '../../domain';
import { Lines } from './receivables';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';

type Kind = 'creditNotes' | 'payables';

/** Where the open credit notes or the open payables come from: the records behind the figure, by customer or supplier. */
export function openItemsView(ctx: ViewContext, kind: Kind): LineageView {
  const { t } = ctx;
  const crumb = kind === 'creditNotes' ? 'lineage.breadcrumb.open-credit-notes' : 'lineage.breadcrumb.open-payables';
  return {
    title: t(kind === 'creditNotes' ? 'lineage.title.open-credit-notes' : 'lineage.title.open-payables'),
    crumbs: [{ key: 'total', label: t(crumb) }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <OpenItems ctx={ctx} kind={kind} />,
  };
}

function OpenItems({ ctx, kind }: { ctx: ViewContext; kind: Kind }) {
  const { t, books } = ctx;
  const credit = kind === 'creditNotes';
  const lineage = credit ? openCreditNotesLineage(books) : openPayablesLineage(books);
  const base = books.baseCurrency;
  const nameOf = (partnerId: string) =>
    books.partnerById.get(partnerId)?.name ?? t(credit ? 'lineage.breadcrumb.unknown-partner' : 'lineage.breadcrumb.unknown-supplier');

  return (
    <>
      <Section>
        <Rows>
          <Row label={t(credit ? 'lineage.credit-notes.total' : 'lineage.payables.total')}>
            <Money value={lineage.total} />
          </Row>
          {lineage.reported && (
            <Row label={t('lineage.payables.reported')}>
              <Money value={lineage.reported} />
            </Row>
          )}
        </Rows>
        {lineage.matchesReported === true && <p className="ds-lineage__note">{t('lineage.payables.matches')}</p>}
        {lineage.matchesReported === false && (
          <Alert variant="warning" title={t('lineage.payables.mismatch.title')}>
            {t('lineage.payables.mismatch.description')}
          </Alert>
        )}
        {credit && <p className="ds-lineage__note">{t('lineage.credit-notes.intro')}</p>}
      </Section>

      <Section title={t(credit ? 'lineage.credit-notes.by-partner' : 'lineage.payables.by-partner')}>
        {lineage.byPartner.length === 0 ? (
          <EmptyState
            title={t(credit ? 'lineage.credit-notes.empty.title' : 'lineage.payables.empty.title')}
            description={t(credit ? 'lineage.credit-notes.empty.description' : 'lineage.payables.empty.description', { currency: base })}
          />
        ) : (
          lineage.byPartner.map((partner) => (
            <div key={partner.partnerId} className="ds-lineage__group">
              <div className="ds-lineage__group-head">
                <span className="ds-lineage__group-title">{nameOf(partner.partnerId)}</span>
                <span className="ds-lineage__note">{t('lineage.receivables.partner.count', { count: partner.invoices.length })}</span>
                <Money value={partner.subtotal} />
              </div>
              <Lines ctx={ctx} items={partner.invoices} labelKey={credit ? 'lineage.receivables.credit-note.label' : 'lineage.payables.invoice.label'} />
            </div>
          ))
        )}
      </Section>

      {lineage.otherCurrenciesLeftOut.length > 0 && (
        <Section title={t('lineage.receivables.other')} intro={t('lineage.receivables.other.intro', { base })}>
          <Rows>
            {lineage.otherCurrenciesLeftOut.map((other) => (
              <Row
                key={other.currency}
                label={t(credit ? 'lineage.receivables.other.credit-notes' : 'lineage.receivables.other.invoices', { count: other.count, currency: other.currency })}
              >
                <Money value={other.total} />
              </Row>
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}
