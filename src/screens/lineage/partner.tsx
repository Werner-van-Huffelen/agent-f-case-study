import { EmptyState } from '../../components';
import type { PartnerTarget } from '../../app/Navigation';
import { Lines } from './receivables';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';
import { partnerOpen } from './rows';

/** Where a partner's open amount comes from: its open invoices, which add up to the figure. */
export function partnerView(ctx: ViewContext, target: PartnerTarget): LineageView | null {
  const { t, books } = ctx;
  const partner = books.partnerById.get(target.id);
  if (!partner) return null;
  return {
    title: t('books.lineage.partner.title', { name: partner.name }),
    crumbs: [{ key: 'partner', label: partner.name }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <Partner ctx={ctx} target={target} />,
  };
}

function Partner({ ctx, target }: { ctx: ViewContext; target: PartnerTarget }) {
  const { t, books } = ctx;
  const open = partnerOpen(books, target);
  if (!open) return null;
  const customer = books.partnerById.get(target.id)?.type === 'customer';
  return (
    <>
      <Section>
        <Rows>
          <Row label={t('books.lineage.partner.count')}>{open.invoices.length}</Row>
          <Row label={t(customer ? 'books.lineage.partner.total.customer' : 'books.lineage.partner.total.supplier')}>
            <Money value={open.total} />
          </Row>
        </Rows>
      </Section>
      <Section title={t('books.lineage.partner.invoices')}>
        {open.invoices.length === 0 ? (
          <EmptyState title={t('books.lineage.partner.empty.title')} description={t('books.lineage.partner.empty.description')} />
        ) : (
          <Lines ctx={ctx} items={open.invoices} labelKey="books.lineage.partner.invoice.label" />
        )}
        {open.otherCurrency > 0 && <p className="ds-lineage__note">{t('books.lineage.partner.other', { count: open.otherCurrency })}</p>}
      </Section>
      {open.creditNotes.length > 0 && (
        <Section title={t('books.lineage.partner.creditNotes')} intro={t('books.lineage.partner.creditNotes.intro')}>
          <Lines ctx={ctx} items={open.creditNotes} labelKey="books.lineage.partner.creditNote.label" />
        </Section>
      )}
    </>
  );
}
