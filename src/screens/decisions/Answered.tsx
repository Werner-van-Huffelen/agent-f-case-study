import { useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Button, Icon, Table } from '../../components';
import type { TableColumn } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { candidateRecords, decisionEffect, referencedInvoices, referencedTransactions } from '../../domain';
import type { DecisionGroup } from '../../domain';
import { toCents } from '../../data/money';
import { useProfile, useT } from '../../profile';
import { formatDate } from '../lineage/shared';
import { Effect } from './Effect';
import { Figure } from './Figure';
import { combineEffects, invoiceTarget, transactionTarget } from './model';
import type { Cluster } from './model';
import { useDecisionText } from './text';

const show = (value: unknown) => value as ReactNode;

/**
 * What one question is about, in one line: for a payment its amount and date (and who paid, masked, for
 * a role that may see bank details); for an invoice its number and partner; otherwise the partner.
 * `withLineage` makes the amount open its lineage; it is left off where the line sits inside a button.
 */
export function Subject({ decisionId, withLineage = false }: { decisionId: string; withLineage?: boolean }) {
  const t = useT();
  const { locale } = useProfile();
  const { books } = useAppData();
  const { canSeeBankDetails } = usePermissions();
  const decision = books.decisionById.get(decisionId);
  if (!decision) return null;
  const transaction = referencedTransactions(books, decision)[0];
  const invoice = referencedInvoices(books, decision)[0];
  if (transaction) {
    return (
      <span className="ds-decisions__subject">
        <Figure
          cents={toCents(transaction.amount.amount)}
          currency={transaction.amount.currency}
          label={t('decisions.evidence.payment', { id: transaction.id })}
          target={withLineage ? transactionTarget(transaction.id) : undefined}
        />
        <span className="ds-decisions__muted">{formatDate(transaction.booking_date, locale)}</span>
        {/* Readable for whoever may see bank details: matching a payment starts with who sent it (decision 160). */}
        {canSeeBankDetails && transaction.counterparty_name && <span className="ds-decisions__muted">{transaction.counterparty_name}</span>}
      </span>
    );
  }
  if (invoice) {
    return (
      <span className="ds-decisions__subject">
        <span className="ds-decisions__cell-main">{invoice.id}</span>
        <span className="ds-decisions__muted">{invoice.partner_name}</span>
      </span>
    );
  }
  const partner = books.partnerById.get(decision.references.find((r) => r.partner)?.partner ?? '');
  return <span className="ds-decisions__cell-main">{partner?.name ?? decision.title}</span>;
}

/** The progress line and one line per answer: its subject and result, a small Undo, the details on demand (Q14). */
export function AnsweredList({ group, clusters, editable, onUndo }: { group: DecisionGroup; clusters: Cluster[]; editable: boolean; onUndo: (ids: string[]) => void }) {
  const t = useT();
  const { state } = useApp();
  const done = group.decisionIds.filter((id) => id in state.decisions).length;
  return (
    <section className="ds-decisions__answered-list" aria-label={t('decisions.answered.label', { group: '' }).trim()}>
      <h2 className="ds-decisions__heading">{t('decisions.answered.progress', { done, total: group.count })}</h2>
      <ul className="ds-decisions__done-rows">
        {clusters.map((cluster) => (
          <AnsweredRow key={`${cluster.option}:${cluster.by}:${cluster.at}:${cluster.value ?? ''}:${cluster.ids[0]}`} cluster={cluster} editable={editable} onUndo={onUndo} />
        ))}
      </ul>
    </section>
  );
}

export function AnsweredRow({ cluster, editable, onUndo }: { cluster: Cluster; editable: boolean; onUndo: (ids: string[]) => void }) {
  const t = useT();
  const text = useDecisionText();
  const { books } = useAppData();
  const [open, setOpen] = useState(false);
  const first = cluster.ids[0];
  const batch = cluster.ids.length > 1;
  const option = text.optionLabel(first, cluster.option);
  const result = cluster.value ? t('decisions.answered.result', { option, value: cluster.value }) : option;
  const decision = books.decisionById.get(first)!;
  const noun = referencedTransactions(books, decision).length > 0 ? 'payments' : referencedInvoices(books, decision).length > 0 ? 'invoices' : 'records';
  const summary = batch ? t(`decisions.answered.batch.${noun}`, { count: cluster.ids.length, option }) : result;
  const effect = combineEffects(cluster.ids.map((id) => decisionEffect(books, id, cluster.option, cluster.value ? { recordId: cluster.value } : {})));
  const what = batch ? summary : `${first}: ${result}`;

  return (
    <li className="ds-decisions__done-row">
      <div className="ds-decisions__done-line">
        {!batch && <Subject decisionId={first} />}
        <button type="button" className="ds-decisions__done-toggle" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
          <span>{batch ? summary : result}</span>
        </button>
        {editable && (
          <Button hierarchy="link-color" size="sm" aria-label={t('decisions.undo.of', { what })} onClick={() => onUndo(cluster.ids)}>
            {t('decisions.undo')}
          </Button>
        )}
      </div>
      {open && (
        <div className="ds-decisions__done-details">
          <p className="ds-decisions__text">
            {t('decisions.answered.line', { option: result, role: text.roleName(cluster.by), when: text.when(cluster.at) })}
          </p>
          <Effect effect={effect} headingLevel={3} titleKey="decisions.effect.titleDone" />
        </div>
      )}
    </li>
  );
}

/** The records an answer can point at, best fit first, to pick one (the open invoice a payment settles, the credit note a refund belongs to). */
export function RecordPicker({ decisionId, option, value, onPick }: { decisionId: string; option: string; value: string | null; onPick: (recordId: string) => void }) {
  const t = useT();
  const { locale } = useProfile();
  const { books } = useAppData();
  const candidates = candidateRecords(books, decisionId, option);
  const columns: TableColumn[] = [
    { key: 'record', label: t('decisions.pick.record'), render: show },
    { key: 'open', label: t('decisions.pick.open'), align: 'right', render: show },
    { key: 'fit', label: t('decisions.pick.fit'), render: show },
    { key: 'choose', label: '', render: show },
  ];
  if (candidates.length === 0) return <p className="ds-decisions__text">{t('decisions.pick.none')}</p>;
  const rows = candidates.map((candidate, index) => {
    const invoice = books.invoiceById.get(candidate.recordId)!;
    return {
      key: candidate.recordId,
      record: (
        <span className="ds-decisions__cell">
          <span className="ds-decisions__cell-main">{invoice.id}</span>
          <span className="ds-decisions__muted">{[invoice.partner_name, formatDate(invoice.date, locale)].join(' · ')}</span>
        </span>
      ),
      open: <Figure cents={toCents(invoice.payment.open.amount)} currency={invoice.payment.open.currency} label={invoice.id} target={invoiceTarget(invoice.id)} align="end" />,
      fit: (
        <Badge size="sm" color={candidate.exactAmount ? 'success' : 'gray'}>
          {t(`decisions.pick.fit.${candidate.fit}`)}
        </Badge>
      ),
      choose: (
        <Button hierarchy={value === candidate.recordId ? 'primary' : 'secondary'} size="sm" data-autofocus={index === 0 ? '' : undefined} aria-pressed={value === candidate.recordId} onClick={() => onPick(candidate.recordId)}>
          {t(value === candidate.recordId ? 'decisions.pick.chosen' : 'decisions.pick.choose')}
          <span className="ds-decisions__sr"> {invoice.id}</span>
        </Button>
      ),
    };
  });
  return <Table columns={columns} rows={rows} size="sm" />;
}
