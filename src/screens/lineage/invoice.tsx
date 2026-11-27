import { Alert, Badge, Table } from '../../components';
import type { TableRow } from '../../components';
import { toCents } from '../../data/money';
import type { Invoice } from '../../data/types';
import { invoiceLineage } from '../../domain';
import type { InvoiceLineage, LineageTarget, LineageTotalId } from '../../domain';
import { Masked, Money, Row, Rows, Section, describeLoad, formatDate } from './shared';
import type { LineageView, ViewContext } from './shared';

type Posting = InvoiceLineage['postings'][number];

/** The open total an invoice counts towards, if it is open in the base currency. */
function openTotalOf(invoice: Invoice, base: string): LineageTotalId | null {
  if (toCents(invoice.payment.open.amount) <= 0 || invoice.payment.open.currency !== base) return null;
  if (invoice.direction === 'payable') return 'openPayables';
  return invoice.type === 'credit_note' ? 'openCreditNotes' : 'openReceivables';
}

const TOTAL_CRUMB: Record<string, string> = {
  openReceivables: 'lineage.breadcrumb.open-receivables',
  openCreditNotes: 'lineage.breadcrumb.open-credit-notes',
  openPayables: 'lineage.breadcrumb.open-payables',
};

export function invoiceView(ctx: ViewContext, id: string): LineageView | null {
  const { t, books, open } = ctx;
  const invoice = books.invoiceById.get(id);
  const lineage = invoiceLineage(books, id);
  if (!invoice || !lineage) return null;

  const total = openTotalOf(invoice, books.baseCurrency);
  const totalTarget: LineageTarget | null = total ? { kind: 'total', id: total } : null;
  const partner = invoice.partner_name || t('lineage.breadcrumb.unknown-partner');
  const crumbs = [
    ...(total && totalTarget
      ? [
          { key: 'total', label: t(TOTAL_CRUMB[total]), onClick: () => open(totalTarget) },
          { key: 'partner', label: partner, onClick: () => open(totalTarget) },
        ]
      : []),
    { key: 'invoice', label: invoice.id, onClick: () => undefined },
    { key: 'source', label: t('lineage.breadcrumb.source', { row: lineage.source.row, file: lineage.source.file }) },
  ];
  // A step before the last needs a click; the invoice itself is where we already are.
  crumbs[crumbs.length - 2].onClick = () => open({ kind: 'invoice', id });

  return {
    title: t('lineage.title.invoice', { id }),
    crumbs,
    tabs: [
      { key: 'where', label: t('lineage.tab.where') },
      { key: 'postings', label: t('lineage.tab.postings') },
      { key: 'versions', label: t('lineage.tab.versions') },
      { key: 'decided', label: t('lineage.tab.decided') },
    ],
    render: (tab, setTab) => {
      if (tab === 'postings') return <Postings ctx={ctx} lineage={lineage} />;
      if (tab === 'versions') return <Versions ctx={ctx} lineage={lineage} />;
      if (tab === 'decided') return <Decided ctx={ctx} lineage={lineage} />;
      return <Where ctx={ctx} lineage={lineage} onPostings={() => setTab('postings')} />;
    },
  };
}

function Where({ ctx, lineage, onPostings }: { ctx: ViewContext; lineage: InvoiceLineage; onPostings: () => void }) {
  const { t, books, locale, see } = ctx;
  const invoice = books.invoiceById.get(lineage.invoiceId)!;
  const partner = books.partnerById.get(invoice.partner_id);
  const { source } = lineage;
  const loadText = describeLoad(t, locale, source);
  const gross = { cents: toCents(invoice.booked.gross.amount), currency: invoice.booked.gross.currency };
  const stillOpen = { cents: toCents(invoice.payment.open.amount), currency: invoice.payment.open.currency };
  const payments = lineage.transactionIds.map((id) => books.transactionById.get(id)).filter((x) => x !== undefined);

  return (
    <>
      <Section>
        <Rows>
          <Row label={invoice.type === 'credit_note' ? t('lineage.invoice.type.credit_note') : t('lineage.invoice.id')}>
            {invoice.id}
            {invoice.description ? ` · ${invoice.description}` : ''}
          </Row>
          <Row label={t('lineage.invoice.partner')}>{invoice.partner_name || t('lineage.unknown')}</Row>
          {see.contact && partner && (
            <>
              <Row label={t('lineage.invoice.contact')}>{partner.contact_person ? <Masked t={t} kind="contact" value={partner.contact_person} name={t('lineage.invoice.contact')} /> : t('lineage.unknown')}</Row>
              <Row label={t('lineage.invoice.email')}>{partner.email ? <Masked t={t} kind="email" value={partner.email} name={t('lineage.invoice.email')} /> : t('lineage.unknown')}</Row>
            </>
          )}
          {see.bank && partner && <Row label={t('lineage.invoice.iban')}>{partner.iban ? <Masked t={t} kind="iban" value={partner.iban} name={t('lineage.invoice.iban')} /> : t('lineage.unknown')}</Row>}
          <Row label={t('lineage.invoice.gross')}>
            <Money value={gross} label={t('lineage.invoice.gross.label', { id: invoice.id })} onOpen={onPostings} />
          </Row>
          <Row label={t('lineage.invoice.open')}>
            <Money value={stillOpen} />
          </Row>
        </Rows>
      </Section>
      <Section>
        <Rows>
          <Row label={t('lineage.invoice.source')}>{t('lineage.invoice.source.value', { row: source.row, file: source.file })}</Row>
          <Row label={t('lineage.invoice.load')}>{loadText}</Row>
        </Rows>
        {source.loadStatus === 'failed' && <Alert variant="warning" title={t('lineage.invoice.load.failed.title')}>{t('lineage.invoice.load.failed')}</Alert>}
      </Section>
      <Section>
        <Rows>
          <Row label={t('lineage.invoice.payments')}>
            {payments.length === 0 ? (
              t('lineage.invoice.payments.none')
            ) : (
              <ul className="ds-lineage__list">
                {payments.map((tx) => (
                  <li key={tx.id} className="ds-lineage__item">
                    <span>
                      {see.bank
                        ? t('lineage.invoice.payment.row.bank', { id: tx.id, date: formatDate(tx.booking_date, locale) ?? '', counterparty: tx.counterparty_name })
                        : t('lineage.invoice.payment.row', { id: tx.id, date: formatDate(tx.booking_date, locale) ?? '' })}
                    </span>
                    <Money
                      value={{ cents: toCents(tx.amount.amount), currency: tx.amount.currency }}
                      label={t('lineage.invoice.payment.amount', { id: tx.id })}
                      open={{ kind: 'transaction', id: tx.id }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Row>
          {lineage.decisionIds.length > 0 && (
            <Row label={t('lineage.invoice.decisions')}>{t('lineage.invoice.decisions.value', { count: lineage.decisionIds.length })}</Row>
          )}
        </Rows>
      </Section>
    </>
  );
}

function Postings({ ctx, lineage }: { ctx: ViewContext; lineage: InvoiceLineage }) {
  const { t, see, chart } = ctx;
  if (lineage.postings.length === 0) return <p className="ds-lineage__note">{t('lineage.postings.empty')}</p>;
  const nameOf = (p: Posting) => p.accountName ?? t('lineage.postings.unknown-account', { account: p.account });
  const rows = lineage.postings.map((p, i) => ({ key: `${p.account}-${i}`, p }));
  const posting = (row: TableRow) => row.p as Posting;
  const plainSide = (p: Posting) => (p.debit.cents !== 0 ? 'debit' : 'credit');

  const columns = see.accounting
    ? [
        { key: 'account', label: t('lineage.postings.column.account'), render: (_: unknown, row: TableRow) => posting(row).account },
        {
          key: 'name',
          label: t('lineage.postings.column.name'),
          render: (_: unknown, row: TableRow) => (
            <span>
              {nameOf(posting(row))} <span className="ds-lineage__note">{t(`lineage.postings.role.${posting(row).role}.accounting`)}</span>
            </span>
          ),
        },
        { key: 'debit', label: t('lineage.postings.column.debit'), align: 'right' as const, render: (_: unknown, row: TableRow) => side(ctx, posting(row), 'debit') },
        { key: 'credit', label: t('lineage.postings.column.credit'), align: 'right' as const, render: (_: unknown, row: TableRow) => side(ctx, posting(row), 'credit') },
      ]
    : [
        {
          key: 'what',
          label: t('lineage.postings.column.what'),
          render: (_: unknown, row: TableRow) => (
            <span>
              {nameOf(posting(row))} <span className="ds-lineage__note">{t(`lineage.postings.role.${posting(row).role}`)}</span>
            </span>
          ),
        },
        {
          key: 'amount',
          label: t('lineage.postings.column.amount'),
          align: 'right' as const,
          render: (_: unknown, row: TableRow) => side(ctx, posting(row), plainSide(posting(row))),
        },
      ];

  return (
    <Section intro={see.accounting ? t('lineage.postings.intro.accounting', { chart }) : t('lineage.postings.intro.plain')}>
      <Table columns={columns} rows={rows} size="sm" />
    </Section>
  );
}

function side(ctx: ViewContext, p: Posting, which: 'debit' | 'credit') {
  const { t } = ctx;
  const value = p[which];
  // A posting has money on one side only; the other side stays empty rather than showing a zero.
  if (value.cents === 0 && ctx.see.accounting) return null;
  return (
    <Money
      value={value}
      label={t('lineage.postings.amount.label', { account: p.accountName ?? p.account, side: t(`lineage.postings.side.${which}`) })}
      open={{ kind: 'account', id: p.account }}
    />
  );
}

function Versions({ ctx, lineage }: { ctx: ViewContext; lineage: InvoiceLineage }) {
  const { t } = ctx;
  return (
    <Section intro={lineage.versions.length > 1 ? t('lineage.versions.intro') : t('lineage.versions.only-one')}>
      <ol className="ds-lineage__versions">
        {lineage.versions.map((v, i) => (
          <li key={`${v.load}-${v.row}-${i}`} className={`ds-lineage__version${v.isCurrent ? ' ds-lineage__version--current' : ''}`}>
            <div className="ds-lineage__version-head">
              <span className="ds-lineage__version-title">{t('lineage.versions.row', { row: v.row, file: v.file })}</span>
              {v.isCurrent && (
                <Badge color="success" size="sm">
                  {t('lineage.versions.current')}
                </Badge>
              )}
            </div>
            <Rows>
              <Row label={t('lineage.invoice.load')}>{t('lineage.versions.load', { load: v.load })}</Row>
              <Row label={t('lineage.versions.status')}>{t(`lineage.versions.status.${v.statusInExport}`)}</Row>
              <Row label={t('lineage.versions.gross')}>
                <Money value={v.gross} />
              </Row>
            </Rows>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Decided({ ctx, lineage }: { ctx: ViewContext; lineage: InvoiceLineage }) {
  const { t, locale, see } = ctx;
  const d = lineage.decidedBy;
  const account = ctx.books.accountById.get(d.account);
  const accountText = see.accounting
    ? t('lineage.decided.account.accounting', { account: d.account, name: account?.name ?? '' }).trim()
    : t('lineage.decided.account.plain', { name: account?.name ?? t('lineage.unknown') });
  const confidence = new Intl.NumberFormat(locale, { style: 'percent' }).format(d.confidence);
  return (
    <Section>
      <Rows>
        <Row label={t('lineage.decided.by')}>{t(`lineage.decided.by.${d.by}`)}</Row>
        <Row label={t('lineage.decided.account')}>{accountText}</Row>
        <Row label={t('lineage.decided.confidence')}>
          {confidence}{' '}
          <Badge color={d.needsReview ? 'warning' : 'success'} size="sm">
            {d.needsReview ? t('lineage.decided.review') : t('lineage.decided.review.no')}
          </Badge>
        </Row>
        {d.rule && <Row label={t('lineage.decided.rule')}>{d.rule}</Row>}
        {d.by === 'model' && (
          <Row label={t('lineage.decided.model.input')}>
            <span className="ds-lineage__quote">{d.modelInput ?? t('lineage.unknown')}</span>
          </Row>
        )}
      </Rows>
      {d.by === 'model' && <p className="ds-lineage__note">{t('lineage.decided.model.only')}</p>}
    </Section>
  );
}
