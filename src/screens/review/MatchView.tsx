import { useState } from 'react';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { Badge, Button, ButtonGroup, Icon, InputField, Modal } from '../../components';
import { formatMoney, toCents } from '../../data/money';
import type { BankTransaction, Invoice } from '../../data/types';
import { likelyPartners, referencedTransactions } from '../../domain';
import { useProfile, useT } from '../../profile';
import './match.css';

type Kind = 'receipts' | 'refunds';
const TYPE: Record<Kind, string> = { receipts: 'unmatched_receipt', refunds: 'unexplained_refund' };
const PICK: Record<Kind, string> = { receipts: 'assign_invoice', refunds: 'pick_credit_note' };
const RECORD: Record<Kind, 'invoice' | 'credit_note'> = { receipts: 'invoice', refunds: 'credit_note' };

interface Payment {
  decisionId: string;
  groupId: string;
  transaction: BankTransaction;
  /** The likely partner by a loose name match, or null. */
  partnerId: string | null;
}

/**
 * Matching side by side (decision 165): the payments the engine couldn't place, beside the open records
 * they could settle. None of them fits by exact amount and partner (that is why they are questions), so
 * the view helps a person place the ones they recognise quickly and leave the rest open in one go: the
 * payments grouped by the customer their name loosely matches, the likely customer's open records first
 * with the difference to the payment, a search over every open record, and one button for the rest.
 * Each answer is recorded as in the review and can be undone until sign-off.
 */
export function MatchView({ onClose }: { onClose: () => void }) {
  const t = useT();
  const profile = useProfile();
  const { books, groups } = useAppData();
  const { state, actions } = useApp();
  const [kind, setKind] = useState<Kind>('receipts');
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [confirmBulk, setConfirmBulk] = useState(false);
  const money = (cents: number, currency = books.baseCurrency) => formatMoney(cents, currency, profile.locale);
  const date = (iso: string) => new Intl.DateTimeFormat(profile.locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

  const paymentsOf = (k: Kind): Payment[] =>
    groups
      .filter((g) => g.decisionType === TYPE[k])
      .flatMap((g) =>
        g.decisionIds.map((id) => {
          const transaction = referencedTransactions(books, books.decisionById.get(id)!)[0];
          return { decisionId: id, groupId: g.id, transaction, partnerId: likelyPartners(books, transaction.counterparty_name)[0] ?? null };
        }),
      )
      .filter((p) => p.transaction !== undefined);
  const payments = paymentsOf(kind);
  const counts = { receipts: paymentsOf('receipts').length, refunds: paymentsOf('refunds').length };

  // Records already used by an answer here are not offered again.
  const used = new Set(Object.values(state.decisions).map((d) => d.value).filter((v): v is string => typeof v === 'string'));
  const openRecords = books.invoices.filter((i) => i.type === RECORD[kind] && toCents(i.payment.open.amount) > 0 && !used.has(i.id) && (kind === 'refunds' || i.direction === 'receivable'));

  const answerOf = (id: string) => state.decisions[id];
  const open = payments.filter((p) => !answerOf(p.decisionId));
  const matched = payments.filter((p) => answerOf(p.decisionId)?.option === PICK[kind]).length;
  const leftOpen = payments.filter((p) => answerOf(p.decisionId)?.option === 'leave_open').length;

  // The payments under the customer their name loosely matches; the rest under "No customer found".
  const byPartner = new Map<string, Payment[]>();
  for (const p of payments) {
    const key = p.partnerId ?? '';
    byPartner.set(key, [...(byPartner.get(key) ?? []), p]);
  }
  const sections = [...byPartner.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : (books.partnerById.get(a)?.name ?? '').localeCompare(books.partnerById.get(b)?.name ?? '')));
  // Selection and "next" follow the list as shown.
  const ordered = sections.flatMap(([, list]) => list);
  const current = ordered.find((p) => p.decisionId === selected) ?? ordered.find((p) => !answerOf(p.decisionId)) ?? ordered[0];

  const amountOf = (p: Payment) => Math.abs(toCents(p.transaction.amount.amount));
  const diff = (record: Invoice, p: Payment) => toCents(record.payment.open.amount) - amountOf(p);
  const q = query.trim().toLocaleLowerCase();
  const candidates = current
    ? q
      ? openRecords.filter((r) => r.id.toLocaleLowerCase().includes(q) || r.partner_name.toLocaleLowerCase().includes(q)).slice(0, 8)
      : [
          ...openRecords.filter((r) => current.partnerId !== null && r.partner_id === current.partnerId).sort((a, b) => Math.abs(diff(a, current)) - Math.abs(diff(b, current))),
          ...openRecords.filter((r) => r.partner_id !== current.partnerId).sort((a, b) => Math.abs(diff(a, current)) - Math.abs(diff(b, current))).slice(0, 4),
        ]
    : [];

  const nextOpen = (after: string) => {
    const from = ordered.findIndex((p) => p.decisionId === after);
    const rest = [...ordered.slice(from + 1), ...ordered.slice(0, from)];
    return rest.find((p) => !answerOf(p.decisionId))?.decisionId ?? null;
  };
  const match = (p: Payment, record: Invoice) => {
    actions.decide([p.decisionId], PICK[kind], p.groupId, record.id);
    setQuery('');
    setSelected(nextOpen(p.decisionId));
  };
  const leaveOpen = (p: Payment) => {
    actions.decide([p.decisionId], 'leave_open', p.groupId);
    setSelected(nextOpen(p.decisionId));
  };
  const leaveRest = () => {
    const byGroup = new Map<string, string[]>();
    for (const p of open) byGroup.set(p.groupId, [...(byGroup.get(p.groupId) ?? []), p.decisionId]);
    for (const [groupId, ids] of byGroup) actions.decide(ids, 'leave_open', groupId);
    setConfirmBulk(false);
  };

  const status = (p: Payment) => {
    const a = answerOf(p.decisionId);
    if (!a) return null;
    if (a.option === 'leave_open') return <Badge size="sm" color="gray">{t('match.status.open')}</Badge>;
    return <Badge size="sm" color="success" icon="icon-leading" iconElement={<Icon name="check" size={12} />}>{t('match.status.matched', { record: a.value ?? '' })}</Badge>;
  };

  return (
    <div className="ds-match" role="region" aria-labelledby="ds-match-title">
      <div className="ds-match__head">
        <div className="ds-match__intro">
          <h2 id="ds-match-title" className="ds-match__title">{t('match.title')}</h2>
          <p className="ds-match__lead">{t(`match.lead.${kind}`, { count: payments.length })}</p>
        </div>
        <ButtonGroup
          items={[
            { key: 'receipts', label: t('match.tab.receipts', { count: counts.receipts }) },
            { key: 'refunds', label: t('match.tab.refunds', { count: counts.refunds }) },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k as Kind);
            setSelected(null);
            setQuery('');
          }}
        />
      </div>

      <div className="ds-match__body">
        <div className="ds-match__list" role="listbox" aria-label={t('match.list.label')}>
          {sections.map(([partnerId, list]) => (
            <div key={partnerId || 'none'} className="ds-match__section">
              <p className="ds-match__section-title">
                {partnerId ? books.partnerById.get(partnerId)?.name : t('match.list.noPartner')}
                <span className="ds-match__muted"> · {list.length}</span>
              </p>
              {list.map((p) => (
                <button
                  key={p.decisionId}
                  type="button"
                  role="option"
                  aria-selected={p === current}
                  className={['ds-match__payment', p === current ? 'ds-match__payment--on' : '', answerOf(p.decisionId) ? 'ds-match__payment--done' : ''].filter(Boolean).join(' ')}
                  onClick={() => setSelected(p.decisionId)}
                >
                  <span className="ds-match__payment-top">
                    <span className="ds-match__amount">{money(amountOf(p), p.transaction.currency)}</span>
                    <span className="ds-match__muted">{date(p.transaction.booking_date)}</span>
                  </span>
                  <span className="ds-match__payment-name">{p.transaction.counterparty_name}</span>
                  {status(p)}
                </button>
              ))}
            </div>
          ))}
        </div>

        {current && (
          <div className="ds-match__detail">
            <div className="ds-match__payment-card">
              <p className="ds-match__eyebrow">{t(`match.payment.${kind}`)}</p>
              <p className="ds-match__big">{money(amountOf(current), current.transaction.currency)}</p>
              <dl className="ds-match__facts">
                <div><dt>{t('match.payment.from')}</dt><dd>{current.transaction.counterparty_name}</dd></div>
                <div><dt>{t('match.payment.date')}</dt><dd>{date(current.transaction.booking_date)}</dd></div>
                <div><dt>{t('match.payment.reference')}</dt><dd>{current.transaction.reference || '–'}</dd></div>
              </dl>
              {answerOf(current.decisionId) && (
                <p className="ds-match__answered">
                  {status(current)}
                  <Button hierarchy="link-gray" size="sm" onClick={() => actions.undo([current.decisionId])}>{t('match.undo')}</Button>
                </p>
              )}
            </div>

            {!answerOf(current.decisionId) && (
              <>
                <div className="ds-match__candidates-head">
                  <p className="ds-match__section-title">
                    {current.partnerId && !q ? t(`match.candidates.partner.${kind}`, { partner: books.partnerById.get(current.partnerId)?.name ?? '' }) : t(`match.candidates.all.${kind}`)}
                  </p>
                  <InputField size="sm" placeholder={t('match.search')} aria-label={t('match.search')} value={query} onChange={(e) => setQuery(e.target.value)} iconLeading={<Icon name="search-md" size={16} />} />
                </div>
                {current.partnerId === null && !q && <p className="ds-match__muted">{t('match.candidates.noPartner')}</p>}
                <ul className="ds-match__candidates">
                  {candidates.map((record) => {
                    const d = diff(record, current);
                    return (
                      <li key={record.id} className="ds-match__candidate">
                        <span className="ds-match__candidate-text">
                          <span className="ds-match__strong">{record.id}</span>
                          <span className="ds-match__muted">{record.partner_name} · {date(record.date)}</span>
                        </span>
                        <span className="ds-match__candidate-amount">
                          <span className="ds-match__strong">{money(toCents(record.payment.open.amount), record.payment.open.currency)}</span>
                          <span className={d === 0 ? 'ds-match__diff ds-match__diff--exact' : 'ds-match__diff'}>
                            {d === 0 ? t('match.diff.exact') : t('match.diff', { amount: `${d > 0 ? '+' : '−'}${money(Math.abs(d), record.payment.open.currency)}` })}
                          </span>
                        </span>
                        <Button hierarchy="secondary" size="sm" onClick={() => match(current, record)} aria-label={t('match.match.label', { record: record.id })}>
                          {t('match.match')}
                        </Button>
                      </li>
                    );
                  })}
                  {candidates.length === 0 && <li className="ds-match__muted">{t('match.candidates.none')}</li>}
                </ul>
                {kind === 'receipts' && (
                  <Button hierarchy="link-gray" size="sm" onClick={() => leaveOpen(current)}>{t('match.leaveOne')}</Button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="ds-match__foot">
        <p className="ds-match__progress">
          <span><span className="ds-match__strong">{matched}</span> {t('match.progress.matched')}</span>
          {kind === 'receipts' && <span><span className="ds-match__strong">{leftOpen}</span> {t('match.progress.open')}</span>}
          <span><span className="ds-match__strong">{open.length}</span> {t('match.progress.todo')}</span>
        </p>
        <div className="ds-match__foot-actions">
          {kind === 'receipts' && open.length > 0 && (
            <Button hierarchy="secondary" onClick={() => setConfirmBulk(true)}>{t('match.bulk', { count: open.length })}</Button>
          )}
          {kind === 'refunds' && open.length > 0 && <span className="ds-match__muted">{t('match.refunds.rest')}</span>}
          <Button hierarchy="primary" onClick={onClose}>{t('match.done')}</Button>
        </div>
      </div>

      <Modal
        open={confirmBulk}
        title={t('match.bulk.title', { count: open.length })}
        description={t('match.bulk.body')}
        confirmLabel={t('match.bulk.confirm', { count: open.length })}
        cancelLabel={t('company.cancel')}
        onCancel={() => setConfirmBulk(false)}
        onConfirm={leaveRest}
      />
    </div>
  );
}
