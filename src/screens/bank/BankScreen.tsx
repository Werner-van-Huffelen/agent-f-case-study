import { useEffect, useMemo, useState } from 'react';
import { Badge, Button } from '../../components';
import type { BadgeColor } from '../../components';
import { sumCents, toCents } from '../../data/money';
import type { BankTransaction, MatchKind } from '../../data/types';
import { ScreenHeader, useApp, useAppData, usePermissions, useT } from '../../app';
import { MatchView } from '../review/MatchView';
import { DataList } from '../books/shared/DataList';
import type { ListColumn } from '../books/shared/DataList';
import { useRangeChips } from '../books/shared/Chips';
import { BankSource } from './BankSource';
import './bank.css';
import { Money, useCount, useDate, useOpenLineage, useOpenQuestions } from '../books/shared/parts';
import { selectionTarget } from '../books/shared/selection';
import { useFilter } from '../books/shared/store';
import { BANK_STATUS_FILTERS, applyBankFilter, bankFilter, clearedBankFilter, hasBankFilters, isMatched, sortTransactions } from './filter';

const STATUS_FILTER_LABELS = { all: 'books.bank.filter.all', matched: 'books.bank.filter.matched', unmatched: 'books.bank.filter.unmatched' } as const;
const MATCH_LABELS: Record<MatchKind, { key: string; color: BadgeColor }> = {
  full: { key: 'books.bank.status.full', color: 'success' },
  partial: { key: 'books.bank.status.partial', color: 'gray' },
  combined: { key: 'books.bank.status.combined', color: 'success' },
  overpayment: { key: 'books.bank.status.overpayment', color: 'warning' },
  bank_fee: { key: 'books.bank.status.bank_fee', color: 'gray' },
};
/** How many invoices a row lists before it says "and n more". */
const LISTED = 2;

/**
 * Bank (F6): every payment, whether the engine matched it, and to which invoices. The counterparty and the
 * reference are bank details (F12): masked until asked for, and not in the page at all for a role without them.
 */
export function BankScreen() {
  const t = useT();
  const { books, groups } = useAppData();
  const permissions = usePermissions();
  const { state } = useApp();
  // Matching from Bank (decision 241): the payments the engine couldn't place are questions in the review;
  // here they get the same side-by-side matching, opened at one payment or for all of them.
  const [matching, setMatching] = useState<{ decisionId?: string } | null>(null);
  const canMatch = permissions.canDecide && state.signedOff === null;
  useEffect(() => {
    if (!matching) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMatching(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [matching]);
  const questionOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of groups) {
      if (g.decisionType !== 'unmatched_receipt' && g.decisionType !== 'unexplained_refund') continue;
      for (const id of g.decisionIds) {
        const tx = books.decisionById.get(id)?.references.find((r) => r.transaction)?.transaction;
        if (tx) map.set(tx, id);
      }
    }
    return map;
  }, [groups, books]);
  const unmatchedLeft = [...questionOf.values()].filter((id) => !state.decisions[id]).length;
  const questions = useOpenQuestions();
  const open = useOpenLineage();
  const count = useCount();
  const date = useDate();
  const [filter, set] = useFilter(bankFilter);
  const chips = useRangeChips(filter, set);
  const base = books.baseCurrency;
  const see = permissions.canSeeBankDetails;

  const items = useMemo(() => sortTransactions(applyBankFilter(books, filter, see)), [books, filter, see]);

  const columns: ListColumn<BankTransaction>[] = [
    {
      key: 'payment',
      label: t('books.bank.col.payment'),
      cell: (transaction) => (
        <span className="ds-list__cell">
          <span className="ds-list__primary">{transaction.id}</span>
          <span className="ds-list__secondary">{date(transaction.booking_date)}</span>
        </span>
      ),
    },
    ...(see
      ? [
          // Shown as they are (decision 239): a role that may see bank details sees who paid and the reference; the rest get neither column.
          { key: 'counterparty', label: t('books.bank.col.counterparty'), cell: (transaction: BankTransaction) => <span className="ds-list__primary">{transaction.counterparty_name}</span> },
          { key: 'reference', label: t('books.bank.col.reference'), cell: (transaction: BankTransaction) => <span className="ds-list__secondary">{transaction.reference}</span> },
        ]
      : []),
    {
      key: 'invoices',
      label: t('books.bank.col.invoices'),
      cell: (transaction) => {
        const ids = transaction.match?.invoices ?? [];
        const question = questionOf.get(transaction.id);
        const answer = question ? state.decisions[question] : undefined;
        // Matched here or in the review: the record picked, marked as yours.
        if (ids.length === 0 && answer?.value) {
          return (
            <span className="ds-list__links">
              <Button hierarchy="link-gray" size="sm" aria-label={t('books.bank.invoice.open', { id: answer.value })} onClick={() => open({ kind: 'invoice', id: answer.value! })}>
                {answer.value}
              </Button>
              <Badge size="sm" color="success">{t('books.bank.match.yours')}</Badge>
            </span>
          );
        }
        if (ids.length === 0) {
          return question && canMatch && !answer ? (
            <Button hierarchy="secondary" size="sm" onClick={() => setMatching({ decisionId: question })}>{t('books.bank.match.find')}</Button>
          ) : (
            <span className="ds-list__unknown">{t(answer ? 'books.bank.match.left' : 'books.bank.invoices.none')}</span>
          );
        }
        return (
          <span className="ds-list__links">
            {ids.slice(0, LISTED).map((id) => (
              <Button key={id} hierarchy="link-gray" size="sm" aria-label={t('books.bank.invoice.open', { id })} onClick={() => open({ kind: 'invoice', id })}>
                {id}
              </Button>
            ))}
            {ids.length > LISTED && <span className="ds-list__secondary">{t('books.bank.invoices.more', { count: ids.length - LISTED })}</span>}
          </span>
        );
      },
    },
    {
      key: 'status',
      label: t('books.bank.col.status'),
      cell: (transaction) => {
        const match = transaction.match;
        const label = match ? MATCH_LABELS[match.kind] : { key: 'books.bank.status.none', color: 'warning' as BadgeColor };
        return (
          <Badge size="sm" color={label.color}>
            {t(label.key)}
          </Badge>
        );
      },
    },
    {
      key: 'amount',
      label: t('books.bank.col.amount'),
      align: 'right',
      cell: (transaction) => (
        <Money
          cents={toCents(transaction.amount.amount)}
          currency={transaction.amount.currency}
          target={{ kind: 'transaction', id: transaction.id }}
          label={t('books.bank.amount.label', { id: transaction.id })}
          provisional={questions.transactionIds.has(transaction.id)}
        />
      ),
    },
  ];

  const inBase = items.filter((transaction) => transaction.amount.currency === base);
  const otherCurrency = items.length - inBase.length;
  const status = filter.status ?? 'all';

  return (
    <>
      <ScreenHeader noSearch title={t('shell.nav.bank')} titleId="ds-bank-title" subtitle={t('books.bank.lead')} />
      <section aria-labelledby="ds-bank-title">
        <DataList
          // The load notice is gone (decision 243): in its place, the way to match the payments no invoice fits,
          // whichever view is on, as long as there are some left and the person decides.
          notice={
            <>
              <BankSource />
              {canMatch && unmatchedLeft > 0 && (
                <div className="ds-bank__match-bar">
                  <span>{t('books.bank.match.bar', { count: count(unmatchedLeft) })}</span>
                  <Button hierarchy="primary" size="sm" onClick={() => setMatching({})}>{t('books.bank.match.all')}</Button>
                </div>
              )}
            </>
          }
          columns={columns}
          items={items}
          rowKey={(transaction) => transaction.id}
          // A click on the row opens where it came from (decision 240).
          onRowClick={(transaction) => open({ kind: 'transaction', id: transaction.id })}
          segments={{
            label: t('books.bank.filter.label'),
            value: status,
            onChange: (key) => set({ status: key as typeof status }),
            items: BANK_STATUS_FILTERS.map((s) => ({ key: s, label: t(STATUS_FILTER_LABELS[s]) })),
          }}
          search={{ label: t(see ? 'books.bank.search' : 'books.bank.search.plain'), value: filter.text ?? '', onChange: (text) => set({ text: text === '' ? undefined : text }) }}
          chips={chips}
          filtered={hasBankFilters(filter)}
          onClear={() => set(clearedBankFilter)}
          resetKey={JSON.stringify(filter)}
          count={t('books.bank.count', { count: count(items.length), matched: count(items.filter(isMatched).length) })}
          sums={
            <span className="ds-list__total">
              <span className="ds-list__total-label">{t('books.bank.total')}</span>
              <Money cents={sumCents(inBase.map((transaction) => toCents(transaction.amount.amount)))} currency={base} target={selectionTarget('bank', filter)} label={t('books.bank.total')} />
            </span>
          }
          note={otherCurrency > 0 ? t('books.bank.othercurrency', { count: count(otherCurrency) }) : undefined}
          empty={{ title: t('books.bank.empty.title'), description: t('books.bank.empty.description') }}
        />
      </section>
      {matching && (
        <div className="ds-bank__match" role="dialog" aria-modal="true" aria-label={t('books.bank.match.title')}>
          <div className="ds-bank__match-frame">
            <MatchView decisionId={matching.decisionId} doneLabel={t('books.bank.match.done')} onClose={() => setMatching(null)} />
          </div>
        </div>
      )}
    </>
  );
}
