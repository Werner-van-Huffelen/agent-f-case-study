import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Button, Disclosure, EmptyState, FigureCard, Icon, Modal, ProgressBar, Timeline } from '../../components';
import type { TimelineStep } from '../../components/Timeline/Timeline.types';
import { toCents } from '../../data/money';
import type { View } from '../../app';
import { ScreenHeader, stepOfView, stepsFor, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useProfile, useT } from '../../app';
import { invoiceFilter } from '../books';
import type { InvoiceFilter, InvoiceKind } from '../books';
import { Findings } from '../home/Findings';
import { CompanyDetailsForm, Confetti } from '../company/CompanyDetails';
import '../home/home.css';
import { buildSteps } from './steps';
import { recordRows, urgencyCounts } from './overview';
import type { RecordRow } from './overview';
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
  const { view, go, openPanel } = useNavigator();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const [thanks, setThanks] = useState(false);
  const [showFindings, setShowFindings] = useState(false);
  const { summary } = books;
  const locale = profile.locale;

  const steps = useMemo(
    () => buildSteps({ summary, t, locale, full: permissions.view === 'books', has: (key) => Object.prototype.hasOwnProperty.call(profile.strings.en, key) }),
    [summary, t, locale, permissions.view, profile],
  );
  const total = steps.length;

  // How many steps have been shown to the end. The first visit starts at 0; every other visit at the end.
  // As home the replay never plays by itself: the onboarding plays the loads (decision 146); "How it got here" can replay them.
  const [shown, setShown] = useState(() => (view === 'home' || state.completed.includes(STEP) || readSeen(profile.id) || prefersReducedMotion() ? total : 0));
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
  // Live: only what is still open, so home moves as the review goes (decision 157).
  // Questions waiting for a customer's reply aren't yours to answer now, so home counts like the review does (decision 169).
  const urgency = urgencyCounts(groups, { ...state.decisions, ...state.waiting });
  // The first group with a question still open, so Start review never lands on what is already answered.
  const first = groups.find((g) => g.decisionIds.some((id) => !(id in state.decisions))) ?? groups[0];
  const nf = new Intl.NumberFormat(locale);
  const start = () => {
    // The overview answers step 2 (what happened), so starting on the questions completes both.
    actions.completeStep(STEP);
    actions.completeStep(STEP + 1);
    go('decisions', { groupId: first.id });
  };
  const startWithDoNow = permissions.canDecide && first !== undefined && urgency.doNow > 0;

  const openLineage = (side: 'debits' | 'credits') => openPanel({ type: 'lineage', target: { kind: 'total', id: side === 'debits' ? 'balanceDebits' : 'balanceCredits' } });
  const { invoiceExport, rows } = recordRows(books, state.decisions);
  const openRecords = (row: RecordRow) => {
    // "1,280 sales invoices" lands on exactly those.
    const filter: Partial<Record<RecordRow['key'], InvoiceFilter>> = {
      salesInvoices: { kind: 'sales', status: 'all' },
      creditNotes: { kind: 'credit', status: 'all' },
      supplierInvoices: { kind: 'supplier', status: 'all' },
    };
    const view: Record<RecordRow['key'], View> = {
      salesInvoices: 'books', creditNotes: 'books', supplierInvoices: 'books', customers: 'customers', suppliers: 'suppliers', bank: 'bank', accounts: 'accounts',
    };
    const f = filter[row.key];
    if (f) invoiceFilter.set(() => f);
    go(view[row.key]);
  };
  const groupsOfRecords: { key: string; rows: RecordRow[]; head?: ReactNode }[] = [
    { key: 'invoices', rows: rows.slice(0, 3) },
    { key: 'contacts', rows: rows.slice(3, 5) },
    { key: 'bank', rows: rows.slice(5, 6) },
    { key: 'ledger', rows: rows.slice(6) },
  ];
  const dash = <span className="ds-arrival__none" aria-label={t('arrival.records.none')}>–</span>;
  const number = (value: number | null, tone?: 'warning') =>
    value === null ? dash : <span className={value > 0 && tone ? `ds-arrival__num ds-arrival__num--${tone}` : value === 0 ? 'ds-arrival__num ds-arrival__num--zero' : 'ds-arrival__num'}>{nf.format(value)}</span>;

  const questionsTotal = urgency.doNow + urgency.next + urgency.canWait;
  // An open-items figure is a list of invoices, so it opens that list on Invoices, filtered (decision 135).
  const openList = (kind: InvoiceKind) => () => {
    if (kind === 'sales' && stepsFor(permissions.view).includes(4)) actions.completeStep(4);
    invoiceFilter.set(() => ({ kind, status: 'open' }));
    go('books');
  };

  // Four steps from here to the hand-over (decision 142); someone who can't answer or sign off reads them from the side.
  const who = permissions.canDecide ? '' : '.readonly';
  const nextSteps: { key: string; count: number; onOpen: () => void }[] = [
    { key: 'review', count: questionsTotal, onOpen: startWithDoNow ? start : () => { actions.completeStep(STEP); go('decisions'); } },
    { key: 'findings', count: findings.length, onOpen: () => setShowFindings((open) => !open) },
    { key: 'vat', count: 0, onOpen: () => go('vat') },
    { key: 'handover', count: 0, onOpen: () => go('handover') },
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

  // A made-up first name per role, from the profile's words (decision 141); without one, a plain welcome.
  const nameKey = `arrival.welcome.name.${state.role ?? ''}`;
  const welcome = Object.prototype.hasOwnProperty.call(profile.strings.en, nameKey) ? t('arrival.welcome', { name: t(nameKey) }) : t('arrival.welcome.plain');

  return (
    <>
      <ScreenHeader title={welcome} titleId="ds-arrival-title" subtitle={t('arrival.lead')} noSearch />
      <section className="ds-arrival" aria-labelledby="ds-arrival-title">
        {playing ? (
          <div className="ds-arrival__card">{replay}</div>
        ) : (
          <>
            {balance?.balanced === false && <Alert variant="error" title={t('arrival.outcome.unbalanced.title')}>{t('arrival.outcome.unbalanced')}</Alert>}

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-key">
              <h3 id="ds-arrival-key" className="ds-arrival__section-title">{t('arrival.key.title')}</h3>
              <ul className="ds-arrival__figures ds-arrival__figures--with-company" aria-label={t('arrival.key.label')}>
                <li className="ds-arrival__figure ds-arrival__company">
                  <section className="ds-arrival__company-card" aria-labelledby="ds-arrival-company">
                    <h4 id="ds-arrival-company" className="ds-arrival__company-title">{t('company.title')}</h4>
                    <CompanyDetailsForm onSaved={() => setThanks(true)} />
                  </section>
                </li>
                {(['debits', 'credits'] as const).map((side) => (
                  <li key={side} className="ds-arrival__figure">
                    <FigureCard
                      label={t(`arrival.outcome.${side}`)}
                      icon={<Icon name={side === 'debits' ? 'arrow-down-left' : 'arrow-up-right'} size={20} />}
                      cents={balance ? toCents(balance[`${side}_eur`]) : null}
                      currency="EUR"
                      locale={locale}
                      state={balance ? undefined : 'unknown'}
                      stateLabel={balance ? undefined : t('arrival.outcome.unknown')}
                      status={balance?.balanced ? { label: t('arrival.key.balanced'), color: 'success', icon: <Icon name="check" size={12} /> } : undefined}
                      onOpen={balance ? () => openLineage(side) : undefined}
                    />
                  </li>
                ))}
                <li className="ds-arrival__figure">
                  <FigureCard
                    label={t('home.figure.receivables')}
                    icon={<Icon name="coins-stacked-01" size={20} />}
                    cents={books.openItems.receivables}
                    currency={books.baseCurrency}
                    locale={locale}
                    state={openCounts.total > 0 ? 'provisional' : 'final'}
                    stateLabel={openCounts.total > 0 ? t('home.figure.receivables.provisional') : undefined}
                    onOpen={openList('sales')}
                  />
                </li>
                <li className="ds-arrival__figure">
                  <FigureCard
                    label={t('home.figure.payables')}
                    icon={<Icon name="bank-note-01" size={20} />}
                    cents={books.openItems.payables}
                    currency={books.baseCurrency}
                    locale={locale}
                    onOpen={openList('supplier')}
                  />
                </li>
              </ul>
            </section>

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-next">
              <h3 id="ds-arrival-next" className="ds-arrival__section-title">{t('arrival.next.title')}</h3>
              <ol className="ds-arrival__steps">
                {nextSteps.map((step, index) => {
                  const now = index === 0;
                  return (
                    <li key={step.key} className={now ? 'ds-arrival__step ds-arrival__step--now' : 'ds-arrival__step'}>
                      <span className="ds-arrival__step-number" aria-hidden="true">{index + 1}</span>
                      <span className="ds-arrival__step-text">
                        <span className="ds-arrival__step-title">{t(`arrival.next.${step.key}${who}.title`, { count: nf.format(step.count) })}</span>
                        <span className="ds-arrival__step-line">{t(`arrival.next.${step.key}${who}.line`, { count: nf.format(step.count) })}</span>
                      </span>
                      <Button
                        hierarchy={now && permissions.canDecide ? 'cta' : 'secondary'}
                        size="sm"
                        className="ds-arrival__step-action"
                        aria-expanded={step.key === 'findings' ? showFindings : undefined}
                        onClick={step.onOpen}
                      >
                        {t(`arrival.next.${step.key}${who}.action${step.key === 'findings' && showFindings ? '.hide' : ''}`)}
                      </Button>
                    </li>
                  );
                })}
              </ol>
              {showFindings && (
                <div className="ds-arrival__findings" id="ds-arrival-findings">
                  <Findings />
                </div>
              )}
            </section>

            <section className="ds-arrival__section" aria-labelledby="ds-arrival-kinds">
              <h3 id="ds-arrival-kinds" className="ds-arrival__section-title">{t('arrival.kinds.title')}</h3>
              <div className="ds-arrival__records-wrap">
                <table className="ds-arrival__records">
                  <caption className="ds-arrival__caption">{t('arrival.kinds.label')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('arrival.records.col.record')}</th>
                      <th scope="col" className="ds-arrival__col-num">{t('arrival.records.col.count')}</th>
                      <th scope="col" className="ds-arrival__col-num">{t('arrival.records.col.duplicates')}</th>
                      <th scope="col" className="ds-arrival__col-num">{t('arrival.records.col.corrected')}</th>
                      <th scope="col" className="ds-arrival__col-num">{t('arrival.records.col.questions')}</th>
                      <th scope="col" className="ds-arrival__col-ready">{t('arrival.records.col.ready')}</th>
                    </tr>
                  </thead>
                  {groupsOfRecords.map((group) => (
                    <tbody key={group.key} className="ds-arrival__group">
                      <tr className="ds-arrival__group-head">
                        <th scope="rowgroup" colSpan={group.key === 'invoices' ? 1 : 6}>
                          {t(`arrival.records.group.${group.key}`)}
                          {group.key === 'invoices' && (
                            <span className="ds-arrival__group-meta">
                              {t('arrival.records.export', { rows: nf.format(invoiceExport.rowsRead), replaced: nf.format(invoiceExport.replacedVersions), rejected: nf.format(invoiceExport.rejected) })}
                            </span>
                          )}
                        </th>
                        {group.key === 'invoices' && (
                          <>
                            <td className="ds-arrival__col-num">{number(invoiceExport.rowsRead)}</td>
                            <td className="ds-arrival__col-num">{number(invoiceExport.duplicates, 'warning')}</td>
                            <td colSpan={3} />
                          </>
                        )}
                      </tr>
                      {group.rows.map((row) => {
                        const label = t(`arrival.kinds.${row.key}`);
                        const ready = row.count === 0 ? 100 : Math.floor(((row.count - row.withQuestions) * 100) / row.count); // check-allow: a share of records, not money
                        return (
                          <tr key={row.key}>
                            <th scope="row" className="ds-arrival__record">
                              <span className="ds-arrival__record-name">{label}</span>
                              {row.details.length > 0 && (
                                <span className="ds-arrival__record-details">
                                  {row.details.map((d) => (
                                    <span key={d.key} className={`ds-arrival__detail-chip ds-arrival__detail-chip--${d.key}`}>
                                      {t(`arrival.records.detail.${d.key}`, { count: nf.format(d.count) })}
                                    </span>
                                  ))}
                                </span>
                              )}
                            </th>
                            <td className="ds-arrival__col-num">
                              <Button hierarchy="link-gray" size="sm" aria-label={t('arrival.kinds.open', { kind: label })} onClick={() => openRecords(row)}>
                                {nf.format(row.count)}
                              </Button>
                            </td>
                            <td className="ds-arrival__col-num">{row.duplicates === null && group.key === 'invoices' ? <span className="ds-arrival__none" aria-label={t('arrival.records.inExport')}>–</span> : number(row.duplicates, 'warning')}</td>
                            <td className="ds-arrival__col-num">{number(row.corrected)}</td>
                            <td className="ds-arrival__col-num">{number(row.withQuestions, 'warning')}</td>
                            <td className="ds-arrival__col-ready">
                              <span className="ds-arrival__ready">
                                <progress className="ds-arrival__ready-bar" value={ready} max={100} aria-label={t('arrival.records.ready', { kind: label, percent: ready })} />
                                <span className="ds-arrival__ready-value" aria-hidden="true">{ready}%</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </section>

            <Modal
              open={thanks}
              className="ds-arrival__thanks"
              title={t('company.thanks.title')}
              description={t('company.thanks.body')}
              confirmLabel={t('arrival.next.review.action')}
              cancelLabel={t('company.thanks.close')}
              onCancel={() => setThanks(false)}
              onConfirm={() => {
                setThanks(false);
                start();
              }}
            >
              <Confetti />
              <p className="ds-arrival__thanks-next">
                <span className="ds-arrival__thanks-label">{t('company.thanks.next')}</span> {t('arrival.next.review.title')}
              </p>
            </Modal>

            <Disclosure label={t('arrival.replay.title')}>
              {replay}
            </Disclosure>
          </>
        )}
      </section>
    </>
  );
}
