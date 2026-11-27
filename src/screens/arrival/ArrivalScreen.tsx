import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Amount, Button, Disclosure, EmptyState, FigureCard, ProgressBar, Table, Timeline } from '../../components';
import type { TableColumn, TableRow } from '../../components/Table/Table.types';
import type { TimelineStep } from '../../components/Timeline/Timeline.types';
import { toCents } from '../../data/money';
import type { View } from '../../app';
import { ScreenHeader, nextStep, stepOfView, useApp, useAppData, useNavigator, usePermissions, useProfile, useT, viewOfStep } from '../../app';
import { invoiceFilter } from '../books';
import type { InvoiceFilter } from '../books';
import { buildSteps } from './steps';
import { importFigures, urgencyCounts } from './overview';
import './arrival.css';

/** The whole replay takes about this long, however many loads there are. */
const REPLAY_MS = 9000;
const STEP = stepOfView('arrival');

const prefersReducedMotion = (): boolean => {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const seenKey = (customerId: string) => `agent-f:arrival-seen:${customerId}`;
const readSeen = (customerId: string): boolean => {
  try {
    return window.localStorage.getItem(seenKey(customerId)) === '1';
  } catch {
    return false;
  }
};
const writeSeen = (customerId: string) => {
  try {
    window.localStorage.setItem(seenKey(customerId), '1');
  } catch {
    // Without storage the replay may play again on the next visit; nothing breaks.
  }
};

/**
 * Step 1 (F1): the replay of the migration, driven only by `summary.loads` and `summary.counts`.
 * One row per load plus the balance check, each with what it did and a → result line; the failed load
 * stays in the list. It plays once; reduced motion, Skip and a later visit show the end state.
 */
export function ArrivalScreen() {
  const t = useT();
  const profile = useProfile();
  const { books, groups, findings } = useAppData();
  const { state, actions } = useApp();
  const { go, openPanel } = useNavigator();
  // Opening a figure about the replay opens the details; a new key remounts the disclosure open.
  const [detailsKey, setDetailsKey] = useState(0);
  const permissions = usePermissions();
  const { summary } = books;
  const locale = profile.locale;

  const steps = useMemo(
    () => buildSteps({ summary, t, locale, full: permissions.view === 'books', has: (key) => Object.prototype.hasOwnProperty.call(profile.strings.en, key) }),
    [summary, t, locale, permissions.view, profile],
  );
  const total = steps.length;

  // How many steps have been shown to the end. The first visit starts at 0; every other visit at the end.
  const [shown, setShown] = useState(() => (state.completed.includes(STEP) || readSeen(profile.id) || prefersReducedMotion() ? total : 0));
  useEffect(() => {
    if (total > 0) writeSeen(profile.id);
  }, [profile.id, total]);

  const playing = shown < total;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setShown((n) => n + 1), Math.round(REPLAY_MS / total)); // check-allow: a delay in milliseconds, not money
    return () => clearTimeout(timer);
  }, [playing, shown, total]);

  const timeline: TimelineStep[] = steps.map((step, index) => {
    const status = index < shown ? step.status : index === shown ? 'running' : 'waiting';
    return {
      key: step.key,
      title: step.title,
      status,
      statusLabel: t(`arrival.status.${status}`),
      description: index < shown ? step.result : index === shown ? step.did : undefined,
    };
  });
  const done = timeline.filter((step) => step.status === 'done' || step.status === 'failed').length;

  const carryOn = () => {
    actions.completeStep(STEP);
    const next = nextStep(STEP, permissions.view);
    go(next === null ? 'home' : viewOfStep(next));
  };

  if (permissions.view === 'overview') {
    return (
      <>
        <ScreenHeader title={t('onboarding.step1.title')} titleId="ds-arrival-title" subtitle={t('arrival.lead')} />
        <section className="ds-arrival" aria-labelledby="ds-arrival-title">
          <EmptyState
            title={t('arrival.overview.title')}
            description={t('arrival.overview.description')}
            action={<Button hierarchy="secondary" onClick={() => go('home')}>{t('arrival.overview.action')}</Button>}
          />
        </section>
      </>
    );
  }

  if (total === 0) {
    return (
      <>
        <ScreenHeader title={t('onboarding.step1.title')} titleId="ds-arrival-title" subtitle={t('arrival.lead')} />
        <section className="ds-arrival" aria-labelledby="ds-arrival-title">
          <EmptyState
            title={t('arrival.empty.title')}
            description={t('arrival.empty.description')}
            action={<Button hierarchy="secondary" onClick={() => go('home')}>{t('arrival.empty.action')}</Button>}
          />
        </section>
      </>
    );
  }

  const { balance_check: balance } = summary;
  const figures = importFigures(books);
  const urgency = urgencyCounts(groups);
  const first = groups[0];
  const nf = new Intl.NumberFormat(locale);
  const start = () => {
    // The overview answers step 2 (what happened), so starting on the questions completes both.
    actions.completeStep(STEP);
    actions.completeStep(STEP + 1);
    go('decisions', { groupId: first.id });
  };
  const startWithDoNow = permissions.canDecide && first !== undefined && urgency.doNow > 0;

  const openLineage = (side: 'debits' | 'credits') => openPanel({ type: 'lineage', target: { kind: 'total', id: side === 'debits' ? 'balanceDebits' : 'balanceCredits' } });
  const amount = (side: 'debits' | 'credits') => {
    const value = balance?.[`${side}_eur`];
    return value === undefined ? (
      <Amount cents={null} currency="EUR" locale={locale} state="unknown" stateLabel={t('arrival.outcome.unknown')} align="start" />
    ) : (
      <Amount cents={toCents(value)} currency="EUR" locale={locale} align="start" label={t(`arrival.outcome.${side}.open`)} onOpen={() => openLineage(side)} />
    );
  };

  const kinds: { key: string; label: string; count: number; view: View; note?: string; filter?: InvoiceFilter }[] = [
    { key: 'salesInvoices', label: t('arrival.kinds.salesInvoices'), count: figures.salesInvoices, view: 'books', filter: { kind: 'sales', status: 'all' } },
    { key: 'creditNotes', label: t('arrival.kinds.creditNotes'), count: figures.creditNotes, view: 'books', filter: { kind: 'credit', status: 'all' } },
    { key: 'supplierInvoices', label: t('arrival.kinds.supplierInvoices'), count: figures.supplierInvoices, view: 'books', filter: { kind: 'supplier', status: 'all' } },
    { key: 'customers', label: t('arrival.kinds.customers'), count: figures.customers, view: 'customers' },
    { key: 'suppliers', label: t('arrival.kinds.suppliers'), count: figures.suppliers, view: 'suppliers' },
    { key: 'bank', label: t('arrival.kinds.bank'), count: figures.bankTransactions, view: 'bank', note: t('arrival.kinds.bank.note', { matched: nf.format(figures.bankMatched) }) },
    { key: 'accounts', label: t('arrival.kinds.accounts'), count: figures.accounts, view: 'accounts' },
  ];
  const kindColumns: TableColumn[] = [
    { key: 'label', label: t('arrival.kinds.col.kind') },
    { key: 'count', label: t('arrival.kinds.col.count'), align: 'right', render: (value) => value as ReactNode },
    { key: 'note', label: t('arrival.kinds.col.note') },
  ];
  const kindRows: TableRow[] = kinds.map((kind) => ({
    key: kind.key,
    label: kind.label,
    count: (
      <Button hierarchy="link-gray" size="sm" aria-label={t('arrival.kinds.open', { kind: kind.label })} onClick={() => {
        // The overview says "1,280 sales invoices" and lands on exactly those.
        if (kind.filter) invoiceFilter.set(() => kind.filter!);
        go(kind.view);
      }}>
        {nf.format(kind.count)}
      </Button>
    ),
    note: kind.note ?? '',
  }));

  const openDetails = () => setDetailsKey((n) => n + 1);
  const way: { key: string; label: string; count: number; onOpen: () => void }[] = [
    { key: 'rows', label: t('arrival.way.rows'), count: figures.rowsRead, onOpen: openDetails },
    { key: 'duplicates', label: t('arrival.way.duplicates'), count: figures.duplicatesRemoved, onOpen: openDetails },
    {
      key: 'corrected',
      label: t('arrival.way.corrected'),
      count: figures.invoicesCorrected,
      onOpen: () => (figures.correctedInvoiceId ? openPanel({ type: 'lineage', target: { kind: 'invoice', id: figures.correctedInvoiceId } }) : openDetails()),
    },
    { key: 'rejected', label: t('arrival.way.rejected'), count: figures.rowsRejected, onOpen: openDetails },
  ];

  const topics: { key: string; label: string; count: number; tone: 'error' | 'warning' | 'gray'; onOpen: () => void }[] = [
    { key: 'doNow', label: t('arrival.topics.doNow'), count: urgency.doNow, tone: 'error', onOpen: () => go('decisions') },
    { key: 'next', label: t('arrival.topics.next'), count: urgency.next, tone: 'warning', onOpen: () => go('decisions') },
    { key: 'canWait', label: t('arrival.topics.canWait'), count: urgency.canWait, tone: 'gray', onOpen: () => go('decisions') },
    { key: 'found', label: t('arrival.topics.found'), count: findings.length, tone: 'warning', onOpen: () => go('home') },
  ];

  const replay = (
    <div className="ds-arrival__replay">
      <ProgressBar value={done} max={total} label={t('arrival.progress', { done, total })} ariaLabel={t('arrival.progress.label')} />
      <Timeline steps={timeline} ariaLabel={t('arrival.steps.label')} className="ds-arrival__timeline" />
      {!playing && (
        <Disclosure label={t('arrival.details')}>
          <ul className="ds-arrival__details">
            {steps.map((step) => (
              <li key={step.key} className="ds-arrival__detail">
                <p className="ds-arrival__detail-title">{step.title}</p>
                <p className="ds-arrival__text">{step.did}</p>
                {step.detail && <p className="ds-arrival__text">{step.detail}</p>}
                {step.when && <p className="ds-arrival__text">{t('arrival.details.when', { when: step.when })}</p>}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      <div className="ds-arrival__controls">
        {playing ? (
          <Button hierarchy="secondary" size="sm" onClick={() => setShown(total)}>{t('arrival.skip')}</Button>
        ) : (
          <Button hierarchy="link-gray" size="sm" onClick={() => setShown(0)}>{t('arrival.replay')}</Button>
        )}
      </div>
    </div>
  );

  const action = playing ? undefined : (
    <Button hierarchy="cta" onClick={startWithDoNow ? start : carryOn}>
      {startWithDoNow ? t('arrival.start', { count: urgency.doNow }) : t('arrival.continue')}
    </Button>
  );

  return (
    <>
      <ScreenHeader title={t('onboarding.step1.title')} titleId="ds-arrival-title" subtitle={t('arrival.lead')} actions={action} />
      <section className="ds-arrival" aria-labelledby="ds-arrival-title">
        {playing ? (
          <div className="ds-arrival__card">{replay}</div>
        ) : (
          <>
            {balance?.balanced === false && <Alert variant="error" title={t('arrival.outcome.unbalanced.title')}>{t('arrival.outcome.unbalanced')}</Alert>}

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-topics">
              <h3 id="ds-arrival-topics" className="ds-arrival__section-title">{t('arrival.topics.title')}</h3>
              <ul className="ds-arrival__figures" aria-label={t('arrival.topics.label')}>
                {topics.map((topic) => (
                  <li key={topic.key} className={`ds-arrival__figure ds-arrival__figure--${topic.key}`}>
                    <FigureCard label={topic.label} count={topic.count} tone={topic.tone} onOpen={topic.onOpen} />
                  </li>
                ))}
              </ul>
            </section>

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-kinds">
              <h3 id="ds-arrival-kinds" className="ds-arrival__section-title">{t('arrival.kinds.title')}</h3>
              <Table columns={kindColumns} rows={kindRows} size="sm" />
            </section>

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-way">
              <h3 id="ds-arrival-way" className="ds-arrival__section-title">{t('arrival.way.title')}</h3>
              <ul className="ds-arrival__figures" aria-label={t('arrival.way.label')}>
                {way.map((item) => (
                  <li key={item.key} className="ds-arrival__figure">
                    <FigureCard label={item.label} count={item.count} onOpen={item.onOpen} />
                  </li>
                ))}
              </ul>
              {figures.failedLoads > 0 && <p className="ds-arrival__text">{t('arrival.way.failed')}</p>}
            </section>

            {balance && (
              <div className="ds-arrival__check">
              {balance.balanced && <p className="ds-arrival__text">{t('arrival.outcome.balanced')}</p>}
              <dl className="ds-arrival__balance">
                <div className="ds-arrival__side">
                  <dt>{t('arrival.outcome.debits')}</dt>
                  <dd>{amount('debits')}</dd>
                </div>
                <div className="ds-arrival__side">
                  <dt>{t('arrival.outcome.credits')}</dt>
                  <dd>{amount('credits')}</dd>
                </div>
              </dl>
              </div>
            )}

            <Disclosure key={detailsKey} label={t('arrival.replay.title')} defaultOpen={detailsKey > 0}>
              {replay}
            </Disclosure>
          </>
        )}
      </section>
    </>
  );
}
