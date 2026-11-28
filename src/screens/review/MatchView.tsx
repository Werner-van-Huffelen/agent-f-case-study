import { useState } from 'react';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { Badge, Button, ButtonGroup, Icon, InputField, Modal, Tag } from '../../components';
import { LABEL_COLOR } from '../decisions/model';
import { formatMoney, toCents } from '../../data/money';
import type { BankTransaction, Invoice } from '../../data/types';
import { referencedTransactions, senderMatch } from '../../domain';
import type { SenderMatch } from '../../domain';
import { useProfile, useT } from '../../profile';
import './match.css';

type Kind = 'receipts' | 'refunds';
const TYPE: Record<Kind, string> = { receipts: 'unmatched_receipt', refunds: 'unexplained_refund' };
const PICK: Record<Kind, string> = { receipts: 'assign_invoice', refunds: 'pick_credit_note' };
const RECORD: Record<Kind, 'invoice' | 'credit_note'> = { receipts: 'invoice', refunds: 'credit_note' };

/** The heading for senders that fit more than one company. */
const SEVERAL = '?several';

interface Payment {
  decisionId: string;
  groupId: string;
  transaction: BankTransaction;
  /** The partner the sender can only be (exact name, or the one company once the legal form is set aside), or null. */
  partnerId: string | null;
  /** Who sent it, by the shared rule (decision 174). */
  sender: SenderMatch;
}

/**
 * Matching side by side (decision 165): the payments the engine couldn't place, beside the open records
 * they could settle. None of them fits by exact amount and partner (that is why they are questions), so
 * the view helps a person place the ones they recognise quickly and leave the rest open in one go: the
 * payments grouped by the customer their name loosely matches, the likely customer's open records first
 * with the difference to the payment, a search over every open record, and one button for the rest.
 * Each answer is recorded as in the review and can be undone until sign-off.
 */
export function MatchView({ onClose, kind: fixedKind, embedded = false, decisionId: startAt, doneLabel }: {
  onClose: () => void;
  /** The close button's words where the view isn't in the review ("Back to Bank"). */
  doneLabel?: string;
  /** Open at this payment's question (from Bank, decision 241): its kind, and the payment selected. */
  decisionId?: string;
  /** One kind only, without the tabs: in the conversation, payments first, then refunds (decision 166). */
  kind?: Kind;
  /** Inside the review's conversation: no fixed height, and the way on is "Continue the review". */
  embedded?: boolean;
}) {
  const t = useT();
  const profile = useProfile();
  const { books, groups } = useAppData();
  const { state, actions } = useApp();
  const startKind: Kind | undefined = startAt === undefined ? undefined : groups.find((g) => g.decisionIds.includes(startAt))?.decisionType === TYPE.refunds ? 'refunds' : 'receipts';
  const [chosenKind, setKind] = useState<Kind>(fixedKind ?? startKind ?? 'receipts');
  const kind = fixedKind ?? chosenKind;
  const [selected, setSelected] = useState<string | null>(startAt ?? null);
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
          const sender = senderMatch(books, transaction?.counterparty_name ?? '');
          const partnerId = sender.kind === 'exact' || sender.kind === 'likely' ? sender.partnerIds[0] : null;
          return { decisionId: id, groupId: g.id, transaction, partnerId, sender };
        }),
      )
      .filter((p) => p.transaction !== undefined);
  const payments = paymentsOf(kind);
  // The tags every question has (decision 186): the most urgent label among these payments, and the category.
  const kindGroups = groups.filter((g) => g.decisionType === TYPE[kind]);
  const labels = kindGroups.flatMap((g) => g.questions.map((q) => q.label));
  const urgency = (['doNow', 'next', 'canWait'] as const).find((l) => labels.includes(l)) ?? null;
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
  // A sender that fits several companies gets its own heading, never one of them (decision 174).
  for (const p of payments) {
    const key = p.partnerId ?? (p.sender.kind === 'several' ? SEVERAL : '');
    byPartner.set(key, [...(byPartner.get(key) ?? []), p]);
  }
  const rankOf = (key: string) => (key === '' ? 2 : key === SEVERAL ? 1 : 0);
  const sections = [...byPartner.entries()].sort(([a], [b]) => rankOf(a) - rankOf(b) || (books.partnerById.get(a)?.name ?? '').localeCompare(books.partnerById.get(b)?.name ?? ''));
  // Selection and "next" follow the list as shown.
  const ordered = sections.flatMap(([, list]) => list);
  const current = ordered.find((p) => p.decisionId === selected) ?? ordered.find((p) => !answerOf(p.decisionId)) ?? ordered[0];

  const amountOf = (p: Payment) => Math.abs(toCents(p.transaction.amount.amount));
  const diff = (record: Invoice, p: Payment) => toCents(record.payment.open.amount) - amountOf(p);
  const q = query.trim().toLocaleLowerCase();
  const byCloseness = (list: Invoice[], p: Payment) => [...list].sort((a, b) => Math.abs(diff(a, p)) - Math.abs(diff(b, p)));
  // Two honest lists: the likely customer's own open records, then the closest amounts from anyone.
  // For a sender that fits several companies, the open records of each of them, side by side, none recommended.
  const candidateIds = current ? (current.partnerId !== null ? current.sender.partnerIds : current.sender.kind === 'several' ? current.sender.partnerIds : []) : [];
  const fromPartner = current && candidateIds.length > 0 && !q ? byCloseness(openRecords.filter((r) => candidateIds.includes(r.partner_id)), current) : [];
  // Recommended (decision 171): only the likely customer's record within 3% of the payment, the size of a
  // bank fee or an early-payment discount. Anything further off is listed, never recommended.
  const recommended = current && current.partnerId !== null && fromPartner[0] && Math.abs(diff(fromPartner[0], current)) <= Math.round(amountOf(current) * 0.03) ? fromPartner[0].id : null; // check-allow: a share of the payment, not money maths
  const percent = (record: Invoice, p: Payment) => Math.round((Math.abs(diff(record, p)) * 100) / amountOf(p)); // check-allow: a share for the reason, not money maths
  const closest = current && !q ? byCloseness(openRecords.filter((r) => !candidateIds.includes(r.partner_id)), current).slice(0, 4) : [];
  const orNames = (names: string[]) => new Intl.ListFormat(profile.locale, { type: 'disjunction' }).format(names);
  const found = current && q ? openRecords.filter((r) => r.id.toLocaleLowerCase().includes(q) || r.partner_name.toLocaleLowerCase().includes(q)).slice(0, 8) : [];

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

  const CandidateList = ({ title, records, empty }: { title: string; records: Invoice[]; empty: string }) => (
    <section className="ds-match__group" aria-label={title}>
      <p className="ds-match__section-title">{title}</p>
      {records.length === 0 ? (
        <p className="ds-match__muted">{empty}</p>
      ) : (
        <ul className="ds-match__candidates">
          {records.map((record) => {
            const d = current ? diff(record, current) : 0;
            return (
              <li key={record.id} className={record.id === recommended ? 'ds-match__candidate ds-match__candidate--recommended' : 'ds-match__candidate'}>
                <span className="ds-match__candidate-text">
                  <span className="ds-match__candidate-id">
                    <span className="ds-match__strong">{record.id}</span>
                    {record.id === recommended && <Badge size="sm" color="success" icon="icon-leading" iconElement={<Icon name="stars-01" size={12} />}>{t('match.recommended')}</Badge>}
                  </span>
                  <span className="ds-match__muted">{record.partner_name} · {date(record.date)}</span>
                  {record.id === recommended && current && (
                    <span className="ds-match__reason">
                      {d === 0 ? t('match.recommended.exact') : t(d > 0 ? 'match.recommended.less' : 'match.recommended.more', { percent: Math.max(1, percent(record, current)) })}
                    </span>
                  )}
                </span>
                <span className="ds-match__candidate-amount">
                  <span className="ds-match__strong">{money(toCents(record.payment.open.amount), record.payment.open.currency)}</span>
                  <span className={d === 0 ? 'ds-match__diff ds-match__diff--exact' : 'ds-match__diff'}>
                    {d === 0 ? t('match.diff.exact') : t('match.diff', { amount: `${d > 0 ? '+' : '−'}${money(Math.abs(d), record.payment.open.currency)}` })}
                  </span>
                </span>
                {current && (
                  <Button hierarchy={record.id === recommended ? 'primary' : 'secondary'} size="sm" onClick={() => match(current, record)} aria-label={t('match.match.label', { record: record.id })}>
                    {t('match.match')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className={embedded ? 'ds-match ds-match--embedded' : 'ds-match'} role="region" aria-labelledby={`ds-match-title-${kind}`}>
      <div className="ds-match__head">
        <div className="ds-match__intro">
          {urgency && kindGroups[0] && (
            <div className="ds-match__tags">
              <Badge size="sm" color={LABEL_COLOR[urgency]}>{t(`urgency.label.${urgency}`)}</Badge>
              <Tag size="sm" className={`ds-tier ds-tier--${kindGroups[0].tier}`}>{t(`shell.tier.${kindGroups[0].tier}`)}</Tag>
            </div>
          )}
          <h2 id={`ds-match-title-${kind}`} className="ds-match__title">{t(fixedKind ? `match.title.${kind}` : 'match.title')}</h2>
          <p className="ds-match__lead">{t(`match.lead.${kind}`, { count: payments.length })}</p>
        </div>
        {!fixedKind && <ButtonGroup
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
        />}
      </div>

      <div className="ds-match__body">
        <div className="ds-match__list" role="listbox" aria-label={t('match.list.label')}>
          {sections.map(([partnerId, list]) => (
            <div key={partnerId || 'none'} className="ds-match__section">
              <p className="ds-match__section-title">
                {partnerId === SEVERAL ? t('match.list.several') : partnerId ? books.partnerById.get(partnerId)?.name : t('match.list.noPartner')}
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
                <div><dt>{t(kind === 'refunds' ? 'match.payment.to' : 'match.payment.from')}</dt><dd>{current.transaction.counterparty_name}</dd></div>
                {current.sender.kind !== 'exact' && (
                  <div className="ds-match__sender"><dt>{t('match.payment.who')}</dt><dd>{t(`review.card.sender.${current.sender.kind}`, { name: orNames(current.sender.names) })}</dd></div>
                )}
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
                  <InputField size="sm" placeholder={t('match.search')} aria-label={t('match.search')} value={query} onChange={(e) => setQuery(e.target.value)} iconLeading={<Icon name="search-md" size={16} />} />
                </div>
                {q ? (
                  <CandidateList title={t(`match.candidates.all.${kind}`)} records={found} empty={t('match.candidates.none')} />
                ) : (
                  <>
                    {candidateIds.length > 0 && (
                      <CandidateList
                        title={t(`match.candidates.partner.${kind}`, { partner: orNames(current.sender.names) })}
                        records={fromPartner}
                        empty={t(`match.candidates.partnerNone.${kind}`)}
                      />
                    )}
                    {candidateIds.length === 0 && <p className="ds-match__muted">{t('match.candidates.noPartner')}</p>}
                    <CandidateList title={t('match.candidates.closest')} records={closest} empty={t('match.candidates.none')} />
                  </>
                )}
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
          <Button hierarchy={embedded ? 'cta' : 'primary'} onClick={onClose}>{embedded ? t(open.length === 0 ? 'match.continue' : 'match.continue.later') : (doneLabel ?? t('match.done'))}</Button>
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
