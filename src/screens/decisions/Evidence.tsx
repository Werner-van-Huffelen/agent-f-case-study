import { useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Button, Disclosure, MaskedValue, Table, TableFooter } from '../../components';
import type { TableColumn } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { maskDetail, referencedInvoices, referencedPartners, referencedTransactions } from '../../domain';
import type { MaskKind } from '../../domain';
import type { DecisionGroup } from '../../domain';
import { toCents } from '../../data/money';
import type { Invoice, Partner, BankTransaction } from '../../data/types';
import { useProfile, useT } from '../../profile';
import { formatDate } from '../lineage/shared';
import { Figure, UnknownFigure } from './Figure';
import { invoiceTarget, transactionTarget } from './model';
import { useNavigator } from '../../app/Navigation';
import { useDecisionText } from './text';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-decisions__fact">
      <dt className="ds-decisions__fact-label">{label}</dt>
      <dd className="ds-decisions__fact-value">{children}</dd>
    </div>
  );
}

/** A bank or contact detail: hidden until the finance lead asks for it (F12). */
export function Masked({ kind, value, name }: { kind: MaskKind; value: string; name: string }) {
  const t = useT();
  return <MaskedValue value={value} masked={maskDetail(kind, value)} showLabel={t('decisions.mask.show')} hideLabel={t('decisions.mask.hide')} name={name} />;
}

function PartnerBlock({ partner }: { partner: Partner }) {
  const t = useT();
  const { canSeeBankDetails, canSeeContactDetails } = usePermissions();
  const unknown = <span className="ds-decisions__muted">{t('decisions.unknown')}</span>;
  return (
    <section className="ds-decisions__record" aria-label={partner.name}>
      <h3 className="ds-decisions__record-title">{partner.name}</h3>
      <dl className="ds-decisions__facts">
        <Row label={t('decisions.evidence.partner.id')}>{partner.id}</Row>
        <Row label={t('decisions.evidence.partner.country')}>{partner.country ?? unknown}</Row>
        <Row label={t('decisions.evidence.partner.vatId')}>{partner.vat_id || unknown}</Row>
        {partner.city && <Row label={t('decisions.evidence.partner.city')}>{partner.city}</Row>}
        {canSeeBankDetails && <Row label={t('decisions.evidence.partner.iban')}>{partner.iban ? <Masked kind="iban" value={partner.iban} name={t('decisions.evidence.partner.iban')} /> : unknown}</Row>}
        {canSeeContactDetails && <Row label={t('decisions.evidence.partner.email')}>{partner.email ? <Masked kind="email" value={partner.email} name={t('decisions.evidence.partner.email')} /> : unknown}</Row>}
        {canSeeContactDetails && <Row label={t('decisions.evidence.partner.contact')}>{partner.contact_person ? <Masked kind="contact" value={partner.contact_person} name={t('decisions.evidence.partner.contact')} /> : unknown}</Row>}
        <Row label={t('decisions.evidence.source')}>{t('decisions.evidence.sourceRow', { file: partner.source.file, row: partner.source.row, load: partner.source.load })}</Row>
      </dl>
    </section>
  );
}

function InvoiceBlock({ invoice, decisionId }: { invoice: Invoice; decisionId: string }) {
  const t = useT();
  const { locale } = useProfile();
  const text = useDecisionText();
  const label = t('decisions.evidence.invoice', { id: invoice.id });
  const target = invoiceTarget(invoice.id);
  const depends = [decisionId, ...invoice.decision_ids];
  const who = invoice.classification.decided_by;
  return (
    <section className="ds-decisions__record" aria-label={label}>
      <h3 className="ds-decisions__record-title">{label}</h3>
      <dl className="ds-decisions__facts">
        <Row label={t('decisions.evidence.partner')}>{invoice.partner_name}</Row>
        <Row label={t('decisions.evidence.date')}>{formatDate(invoice.date, locale)}</Row>
        <Row label={t('decisions.evidence.description')}>{invoice.description}</Row>
        <Row label={t('decisions.evidence.net')}>
          <Figure cents={toCents(invoice.original.net.amount)} currency={invoice.original.net.currency} label={label} target={target} dependsOn={depends} />
        </Row>
        <Row label={t('decisions.evidence.vat')}>
          <Figure cents={toCents(invoice.original.vat.amount)} currency={invoice.original.vat.currency} label={label} target={target} dependsOn={depends} />
        </Row>
        <Row label={t('decisions.evidence.gross')}>
          <Figure cents={toCents(invoice.original.gross.amount)} currency={invoice.original.gross.currency} label={label} target={target} dependsOn={depends} />
        </Row>
        <Row label={t('decisions.evidence.bookedTo')}>
          {text.account(invoice.classification.account)}
          <span className="ds-decisions__muted"> · {t(`decisions.evidence.decidedBy.${who}`)} · {text.percent(invoice.classification.confidence)}</span>
        </Row>
        <Row label={t('decisions.evidence.source')}>{t('decisions.evidence.sourceRow', { file: invoice.source.file, row: invoice.source.row, load: invoice.source.load })}</Row>
      </dl>
    </section>
  );
}

function TransactionBlock({ transaction, decisionId }: { transaction: BankTransaction; decisionId: string }) {
  const t = useT();
  const { locale } = useProfile();
  const { canSeeBankDetails } = usePermissions();
  const label = t('decisions.evidence.payment', { id: transaction.id });
  const depends = [decisionId, ...(transaction.decision_ids ?? [])];
  return (
    <section className="ds-decisions__record" aria-label={label}>
      <h3 className="ds-decisions__record-title">{label}</h3>
      <dl className="ds-decisions__facts">
        <Row label={t('decisions.evidence.date')}>{formatDate(transaction.booking_date, locale)}</Row>
        {canSeeBankDetails && <Row label={t('decisions.evidence.counterparty')}>{transaction.counterparty_name}</Row>}
        {canSeeBankDetails && <Row label={t('decisions.evidence.reference')}>{transaction.reference}</Row>}
        <Row label={t('decisions.evidence.amount')}>
          <Figure cents={toCents(transaction.amount.amount)} currency={transaction.amount.currency} label={label} target={transactionTarget(transaction.id)} dependsOn={depends} />
        </Row>
        {canSeeBankDetails && <Row label={t('decisions.evidence.partner.iban')}>{transaction.counterparty_iban ? <Masked kind="iban" value={transaction.counterparty_iban} name={t('decisions.evidence.partner.iban')} /> : <span className="ds-decisions__muted">{t('decisions.unknown')}</span>}</Row>}
        <Row label={t('decisions.evidence.matched')}>
          {transaction.match && transaction.match.invoices.length > 0 ? transaction.match.invoices.join(', ') : <span className="ds-decisions__muted">{t('decisions.evidence.matched.none')}</span>}
        </Row>
        <Row label={t('decisions.evidence.source')}>{t('decisions.evidence.sourceRow', { file: transaction.source.file, row: transaction.source.id, load: transaction.source.load })}</Row>
      </dl>
    </section>
  );
}

/** What one question is about: the partners, invoices and payments it points at, each with its source row. */
export function EvidenceBlocks({ decisionId }: { decisionId: string }) {
  const t = useT();
  const { books } = useAppData();
  const decision = books.decisionById.get(decisionId);
  if (!decision) return null;
  const partners = referencedPartners(books, decision).map((id) => books.partnerById.get(id)!);
  const invoices = referencedInvoices(books, decision);
  const transactions = referencedTransactions(books, decision);
  return (
    <div className="ds-decisions__evidence">
      <div className="ds-decisions__records">
        {partners.map((partner) => (
          <PartnerBlock key={partner.id} partner={partner} />
        ))}
        {transactions.map((transaction) => (
          <TransactionBlock key={transaction.id} transaction={transaction} decisionId={decisionId} />
        ))}
        {invoices.map((invoice) => (
          <InvoiceBlock key={invoice.id} invoice={invoice} decisionId={decisionId} />
        ))}
      </div>
      {partners.length + transactions.length + invoices.length === 0 && <p className="ds-decisions__muted">{t('decisions.evidence.none')}</p>}
    </div>
  );
}

const PAGE_SIZES = [10, 25, 50];

/** A table cell that already is what it should show. */
const show = (value: unknown) => value as ReactNode;

interface AppliesProps {
  group: DecisionGroup;
  /** Whether a row can be taken out of the batch or changed. */
  editable: boolean;
  onApart: (decisionId: string) => void;
  onChange: (decisionId: string) => void;
  /** The question being answered now, marked in the list of a group answered one by one. */
  now?: string;
}

/** "Applies to N invoices": every question of the group with what it is about, its amount and its answer. */
export function AppliesTable({ group, editable, onApart, onChange, now }: AppliesProps) {
  const t = useT();
  const { locale } = useProfile();
  const { books, findings } = useAppData();
  const { state } = useApp();
  const { openPanel } = useNavigator();
  const text = useDecisionText();
  const mislabelled = findings.find((finding) => finding.kind === 'currencyMislabelled');
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [page, setPage] = useState(1);

  const first = books.decisionById.get(group.decisionIds[0]);
  const byAccount = first !== undefined && first.options.every((option) => books.accountById.has(option.id));
  const noun = referencedTransactions(books, first!).length > 0 ? 'payments' : referencedInvoices(books, first!).length > 0 ? 'invoices' : 'records';
  // A group answered one by one lists what is still open, with the current one marked; the answers are in the list above.
  const oneByOne = !group.canApplyToAll && group.count > 1;
  const ordered = group.questions.map((question) => question.decisionId).filter((id) => !oneByOne || !(id in state.decisions));
  const heading = oneByOne ? t(`decisions.open.${noun}`, { count: ordered.length }) : t(`decisions.applies.${noun}${group.count === 1 ? '.one' : ''}`, { count: group.count });
  const lastPage = Math.max(1, Math.ceil(ordered.length / pageSize));
  const current = Math.min(page, lastPage);
  const from = (current - 1) * pageSize;
  const shown = ordered.slice(from, from + pageSize);

  const columns: TableColumn[] = [
    { key: 'what', label: t('decisions.table.question'), render: show },
    { key: 'amount', label: t('decisions.table.amount'), align: 'right', render: show },
    ...(byAccount ? [{ key: 'account', label: t('decisions.table.account'), render: show }] : []),
    { key: 'answer', label: t('decisions.table.answer'), render: show },
  ];

  const rows = shown.map((id) => {
    const decision = books.decisionById.get(id)!;
    const invoice = referencedInvoices(books, decision)[0];
    const transaction = referencedTransactions(books, decision)[0];
    const partners = referencedPartners(books, decision).map((p) => books.partnerById.get(p)!.name);
    // A question about a payment is about that payment, even when it points at an invoice too.
    const record = noun === 'payments' ? transaction : invoice;
    const name = record?.id ?? partners.join(', ');
    const aside = (noun === 'payments' ? transaction?.counterparty_name : invoice?.partner_name) ?? '';
    const date = formatDate((noun === 'payments' ? transaction?.booking_date : invoice?.date) ?? null, locale);
    const money = decision.amount_affected;
    // The engine labels some amounts in the base currency although the invoices are in another one (F5).
    const wrongLabel = mislabelled?.decisionIds.includes(id) ?? false;
    const realCurrency = wrongLabel ? (referencedInvoices(books, decision)[0]?.original.gross.currency ?? null) : null;
    const target = noun === 'payments' && transaction ? transactionTarget(transaction.id) : invoice ? invoiceTarget(invoice.id) : undefined;
    const answer = state.decisions[id];
    return {
      key: id,
      what: (
        <span className="ds-decisions__cell">
          <span className="ds-decisions__cell-main">{name}</span>
          <span className="ds-decisions__muted">{[aside, date].filter(Boolean).join(' · ')}</span>
        </span>
      ),
      amount: money && wrongLabel && mislabelled ? (
        <span className="ds-decisions__cell">
          <Figure
            cents={toCents(money.amount)}
            currency={realCurrency ?? money.currency}
            label={name}
            target={target}
            provisionalLabel={t('decisions.amount.mislabelled', { labelled: money.currency, actual: realCurrency ?? '' })}
            align="end"
          />
          <Button hierarchy="link-color" size="sm" onClick={() => openPanel({ type: 'lineage', target: { kind: 'finding', id: mislabelled.id } })}>
            {t('decisions.amount.mislabelled.link')}
          </Button>
        </span>
      ) : money ? (
        <Figure cents={toCents(money.amount)} currency={money.currency} label={name} target={target} dependsOn={[id]} align="end" />
      ) : (
        <UnknownFigure currency={books.baseCurrency} locale={locale} reason={t('decisions.amount.unknown')} />
      ),
      account: (
        <span className="ds-decisions__cell">
          <span className="ds-decisions__cell-main">{invoice ? text.account(invoice.classification.account) : ''}</span>
          <span className="ds-decisions__muted">
            {decision.suggested_option ? t('decisions.table.suggestedLine', { account: text.account(decision.suggested_option) }) : t('decisions.table.noSuggestion')}
          </span>
        </span>
      ),
      answer: oneByOne ? (
        id === now ? (
          <Badge size="sm" color="blue-light">
            {t('decisions.table.now')}
          </Badge>
        ) : null
      ) : (
        <span className="ds-decisions__answer">
          {answer ? (
            <span className="ds-decisions__cell">
              <span className="ds-decisions__cell-main">{text.optionLabel(id, answer.option)}</span>
              <span className="ds-decisions__muted">{t('decisions.table.by', { role: text.roleName(answer.by), when: text.day(answer.at) })}</span>
            </span>
          ) : (
            <Badge size="sm" color="gray">
              {t('decisions.table.open')}
            </Badge>
          )}
          {editable && answer && (
            <Button hierarchy="link-color" size="sm" onClick={() => onChange(id)}>
              {t('decisions.change')}
            </Button>
          )}
          {editable && !answer && group.canApplyToAll && (
            <Button hierarchy="link-color" size="sm" onClick={() => onApart(id)}>
              {t('decisions.apart')}
            </Button>
          )}
        </span>
      ),
    };
  });

  return (
    <Disclosure label={oneByOne ? heading : t(`decisions.applies.show.${noun}`, { count: group.count })}>
      <section className="ds-decisions__section" aria-label={heading}>
        <h2 className="ds-decisions__heading">{heading}</h2>
        <Table columns={columns} rows={rows} size="sm" />
        {ordered.length > PAGE_SIZES[0] && (
          <TableFooter
            total={ordered.length}
            page={current}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZES}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            pageSizeLabel={(size) => t('decisions.table.perPage', { count: size })}
            pageSizeAriaLabel={t('decisions.table.perPage.label')}
            rangeLabel={t('decisions.table.range', { from: from + 1, to: from + shown.length, total: ordered.length })}
            ariaLabel={t('decisions.table.pages')}
            previousLabel={t('decisions.table.previous')}
            nextLabel={t('decisions.table.next')}
            pageLabel={(n) => t('decisions.table.page', { page: n })}
          />
        )}
      </section>
    </Disclosure>
  );
}
