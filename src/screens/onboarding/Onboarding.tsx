import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { stepOfView, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useT } from '../../app';
import type { CompanyDetails } from '../../app/state';
import { Amount, Badge, Button, Icon, ProgressBar, TextareaField, Timeline } from '../../components';
import agentFLogoMark from '../../app/assets/agent-f-mark.png';
import type { TimelineStep } from '../../components/Timeline/Timeline.types';
import { formatMoney, toCents } from '../../data/money';
import { useProfile } from '../../profile';
import { buildSteps } from '../arrival/steps';
import { exportTotals, openCreditNotes, urgencyCounts } from '../arrival/overview';
import { CompanyDetailsForm, Confetti, useCompanyDetails } from '../company/CompanyDetails';
import { roleNameOf } from '../home/roles';
import { titleParams } from '../decisions/model';
import { markReviewIntroDue } from '../review/intro';
import './onboarding.css';

const STEPS = ['welcome', 'records', 'figures', 'company', 'done'] as const;
type Step = (typeof STEPS)[number];
/** The three steps the progress bar counts; welcome and "all set" stand outside it, as in the inspiration. */
const COUNTED: Step[] = ['records', 'figures', 'company'];
/** How long the loads take to play in the records step, however many there are. */
const REPLAY_MS = 4500;
const ARRIVAL = stepOfView('arrival');
const RECORD_ICONS: Record<string, string> = { invoices: 'file-02', customers: 'users-01', suppliers: 'truck-01', transactions: 'bank', accounts: 'list' };

const reducedMotion = (): boolean => {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

/**
 * The onboarding (decisions 146 to 148): a full page over home on the first visit of someone who decides,
 * laid out after the Coursewell sign-up flow Werner shared. Split in two: on the left the logo, a
 * three-part progress bar, the step's title, line and form, the way on as one full-width button and Back
 * under it; on the right, on a soft glow, a mark in a circle and a preview card that follows the step
 * (the key figures, the loads arriving, the balance, the company as it is typed, what is left to review).
 * Finishing or skipping marks it done, so it never comes back on its own.
 */
export function Onboarding() {
  const t = useT();
  const profile = useProfile();
  const { books, groups, company } = useAppData();
  const { state, actions } = useApp();
  const { go } = useNavigator();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const saved = useCompanyDetails();
  const [step, setStep] = useState<Step>('welcome');
  const [off, setOff] = useState(false);
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState<Omit<CompanyDetails, 'savedAt'>>(saved);
  const onDraftChange = useCallback((next: Omit<CompanyDetails, 'savedAt'>) => setDraft(next), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const locale = profile.locale;
  const nf = new Intl.NumberFormat(locale);
  const { summary } = books;
  const index = STEPS.indexOf(step);
  const counted = COUNTED.indexOf(step);

  const loads = useMemo(
    () => buildSteps({ summary, t, locale, full: false, has: (key) => Object.prototype.hasOwnProperty.call(profile.strings.en, key) }),
    [summary, t, locale, profile],
  );
  const [shown, setShown] = useState(() => (reducedMotion() ? loads.length : 0));
  const playing = step === 'records' && shown < loads.length;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setShown((n) => n + 1), Math.round(REPLAY_MS / loads.length)); // check-allow: a delay in milliseconds, not money
    return () => clearTimeout(timer);
  }, [playing, shown, loads.length]);

  // Each step starts at its heading, for keyboard and screen-reader users.
  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [step]);

  const name = profile.team?.find((m) => m.role === state.role)?.name.split(' ')[0];
  const urgency = urgencyCounts(groups);
  const issues = openCounts.total;
  const balance = summary.balance_check;
  const currency = books.baseCurrency;
  const money = (cents: number) => <Amount cents={cents} currency={currency} locale={locale} align="start" />;

  const records: { key: string; count: number }[] = [
    { key: 'invoices', count: books.invoices.length },
    { key: 'customers', count: books.partners.filter((p) => p.type === 'customer').length },
    { key: 'suppliers', count: books.partners.filter((p) => p.type === 'supplier').length },
    { key: 'transactions', count: summary.counts.bank_transactions_loaded },
    { key: 'accounts', count: books.accounts.length },
  ];
  // Each kind of record appears with the load that brought it (decision 157): the invoices, contacts and
  // accounts with the first export, the bank transactions with the bank file that went through. Nothing
  // counts up before its file has arrived, so the numbers never disagree with the loads beside them.
  const loadIndex = (kind: string) => summary.loads.findIndex((l) => l.kind === kind && l.status === 'succeeded');
  const arrivesAt: Record<string, number> = {
    invoices: loadIndex('initial_export'),
    customers: loadIndex('initial_export'),
    suppliers: loadIndex('initial_export'),
    accounts: loadIndex('initial_export'),
    transactions: loadIndex('bank_statement'),
  };
  const countOf = (key: string, n: number): string => {
    const at = arrivesAt[key];
    if (at < 0 || shown > at) return nf.format(n);
    return shown === at ? '…' : '–';
  };
  const { duplicate_rows_removed: duplicates, rows_rejected: rejected } = summary.counts;
  const retried = summary.loads.some((l) => l.retry_of !== undefined);
  const timeline: TimelineStep[] = loads.map((load, i) => {
    const status = i < shown ? load.status : i === shown ? 'running' : 'waiting';
    return { key: load.key, title: load.title, status, statusLabel: t(`arrival.status.${status}`), description: i < shown ? load.result : undefined };
  });

  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]);
  const finish = (to: 'review' | 'home') => {
    actions.completeStep(ARRIVAL);
    actions.completeStep(ARRIVAL + 1);
    actions.finishOnboarding();
    // The review opens with how it works the first time (decision 158).
    markReviewIntroDue();
    const first = groups[0];
    if (to === 'review' && first) go('decisions', { groupId: first.id });
    else go('home');
  };
  const noteIt = () => {
    actions.answerQuickCheck(['figures'], { status: 'corrected', note: note.trim(), by: state.role ?? '' });
    setOff(false);
    setNote('');
    next();
  };

  const primary = (label: string, onClick: () => void, disabled = false) => (
    <Button hierarchy="cta" size="lg" className="ds-ob__primary" disabled={disabled} onClick={onClick}>
      {label}
    </Button>
  );
  // The proof for the key figures (decision 157): the old system's own totals beside what arrived, the date
  // they are from, and the credit notes the old system leaves out of its receivables, before anyone confirms.
  const totals = exportTotals(books);
  const allMatch = totals.every((row) => row.reported === row.loaded);
  const creditNotes = openCreditNotes(books);
  const lastLoad = summary.loads.reduce((latest, l) => (l.finished_at > latest ? l.finished_at : latest), '');
  const asOf = lastLoad ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(lastLoad)) : '';
  // Only a total in another currency names it ("Sales invoices in USD"), so the labels stay on one line (Werner, 28 Nov).
  const totalLabel = (row: (typeof totals)[number]) => {
    const label = t(`onboarding.figures.kind.${row.direction}.${row.type}`);
    return row.currency === books.baseCurrency ? label : t('onboarding.figures.inCurrency', { label, currency: row.currency });
  };
  const inCurrency = (cents: number, code: string) => <Amount cents={cents} currency={code} locale={locale} align="end" />;
  const balancedBadge = balance.balanced ? (
    <Badge size="sm" color="success" icon="icon-leading" iconElement={<Icon name="check" size={12} />}>{t('arrival.key.balanced')}</Badge>
  ) : null;

  // What the person did in the onboarding, for the last step's checklist.
  const checks = ['records', balance.balanced ? 'balanced' : 'figures', state.quickCheck.figures ? 'noted' : null, state.company ? 'company' : null].filter((c): c is string => c !== null);
  // The first question of the review, so the last step shows what comes next.
  const firstGroup = groups[0];
  const firstDecision = firstGroup ? books.decisionById.get(firstGroup.decisionIds[0]) : undefined;
  const suggestedId = firstGroup?.suggestedOption ?? firstDecision?.suggested_option ?? null;
  const suggestion = suggestedId ? firstDecision?.options.find((o) => o.id === suggestedId)?.label : undefined;

  // ---- the left: title, line, form and the way on, per step ----
  const left: Record<Step, { title: string; lead: string; body: ReactNode }> = {
    welcome: {
      title: name ? t('onboarding.welcome.title', { name }) : t('arrival.welcome.plain'),
      lead: t('onboarding.welcome.lead'),
      body: (
        <>
          <div className="ds-ob__company-row">
            <span className="ds-ob__tile" aria-hidden="true">{company.slice(0, 1)}</span>
            <span className="ds-ob__stack">
              <span className="ds-ob__strong">{company}</span>
              <span className="ds-ob__muted">{t('onboarding.welcome.preview', { records: nf.format(records.reduce((n, r) => n + r.count, 0)), loads: summary.loads.length })}</span>
            </span>
          </div>
          {primary(t('onboarding.welcome.start'), next)}
        </>
      ),
    },
    records: {
      title: t('onboarding.records.title'),
      lead: t('onboarding.records.lead'),
      body: (
        <>
          <ul className="ds-ob__rows" aria-label={t('onboarding.records.label')}>
            {records.map((r) => (
              <li key={r.key} className="ds-ob__row">
                <span className="ds-ob__icon" aria-hidden="true"><Icon name={RECORD_ICONS[r.key]} size={18} /></span>
                <span className="ds-ob__row-label">{t(`onboarding.records.${r.key}`)}</span>
                <span className="ds-ob__row-value">{countOf(r.key, r.count)}</span>
              </li>
            ))}
          </ul>
          {!playing && (
            <p className="ds-ob__assurance">
              <Icon name="check" size={14} />
              {t(retried ? 'onboarding.records.safe.retried' : 'onboarding.records.safe', { duplicates: nf.format(duplicates), rejected: nf.format(rejected) })}
            </p>
          )}
          {playing ? (
            <Button hierarchy="secondary" size="lg" className="ds-ob__primary" onClick={() => setShown(loads.length)}>{t('arrival.skip')}</Button>
          ) : (
            primary(t('onboarding.next'), next)
          )}
        </>
      ),
    },
    figures: {
      title: t('onboarding.figures.title'),
      lead: t(allMatch ? 'onboarding.figures.lead.match' : 'onboarding.figures.lead.mismatch'),
      body: (
        <>
          <table className="ds-ob__check-table">
            {/* Read out, not shown: the step must fit above the fold (Werner, 28 Nov). */}
            <caption className="ds-sr-only">{t('onboarding.figures.asOf', { date: asOf })}</caption>
            <thead>
              <tr>
                <th scope="col">{t('onboarding.figures.col.kind')}</th>
                <th scope="col">{t('onboarding.figures.col.old')}</th>
                <th scope="col">{t('onboarding.figures.col.new')}</th>
                <th scope="col"><span className="ds-sr-only">{t('onboarding.figures.col.match')}</span></th>
              </tr>
            </thead>
            <tbody>
              {totals.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{totalLabel(row)}</th>
                  <td>{inCurrency(row.reported, row.currency)}</td>
                  <td>{inCurrency(row.loaded, row.currency)}</td>
                  <td>
                    {row.reported === row.loaded ? (
                      <span className="ds-ob__match" aria-label={t('onboarding.figures.match')}><Icon name="check" size={14} /></span>
                    ) : (
                      <Badge size="sm" color="warning">{t('onboarding.figures.mismatch')}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ds-ob__rows" aria-label={t('arrival.key.label')}>
            <div className="ds-ob__row ds-ob__row--stack">
              <span className="ds-ob__row-line">
                <dt className="ds-ob__row-label">{t('home.figure.receivables')}</dt>
                <dd className="ds-ob__row-value">{money(books.openItems.receivables)}</dd>
              </span>
              {creditNotes.count > 0 && (
                <p className="ds-ob__caveat">
                  <Icon name="alert-triangle" size={14} />
                  {t('onboarding.figures.creditNotes', { count: creditNotes.count, amount: formatMoney(creditNotes.cents, currency, locale), net: formatMoney(books.openItems.receivables - creditNotes.cents, currency, locale) })}
                </p>
              )}
            </div>
            <div className="ds-ob__row">
              <dt className="ds-ob__row-label">{t('home.figure.payables')}</dt>
              <dd className="ds-ob__row-value">{money(books.openItems.payables)}</dd>
            </div>
          </dl>
          {off ? (
            <>
              <TextareaField label={t('onboarding.figures.off.label')} value={note} onChange={(e) => setNote(e.target.value)} hintText={t('onboarding.figures.off.hint')} />
              {primary(t('onboarding.figures.off.save'), noteIt, note.trim() === '')}
              <Button hierarchy="link-gray" className="ds-ob__secondary" onClick={() => setOff(false)}>{t('company.cancel')}</Button>
            </>
          ) : (
            // Both ways on in one row, the second as a quiet text button, so they fit above the fold (Werner, 28 Nov).
            <div className="ds-ob__choice">
              {primary(t('onboarding.figures.ok'), next)}
              <Button hierarchy="link-gray" className="ds-ob__off" onClick={() => setOff(true)}>{t('onboarding.figures.off')}</Button>
            </div>
          )}
        </>
      ),
    },
    company: {
      title: t('onboarding.company.title'),
      lead: t('onboarding.company.lead'),
      body: <CompanyDetailsForm startEditing chips hideName hideCancel saveLabel={t('onboarding.company.save')} onSaved={next} onDraftChange={onDraftChange} />,
    },
    done: {
      title: name ? t('onboarding.done.title.name', { name }) : t('onboarding.done.title'),
      lead: t('onboarding.done.lead.done'),
      body: (
        <>
          <ul className="ds-ob__checks" aria-label={t('onboarding.done.checks')}>
            {checks.map((check) => (
              <li key={check} className="ds-ob__check">
                <span className="ds-ob__check-mark" aria-hidden="true"><Icon name="check" size={12} /></span>
                {t(`onboarding.done.check.${check}`, { records: nf.format(records.reduce((n, r) => n + r.count, 0)) })}
              </li>
            ))}
          </ul>

          <div className="ds-ob__next">
            <p className="ds-ob__next-head">
              <span className="ds-ob__issues-count">{nf.format(issues)}</span>
              <span className="ds-ob__strong">{t('onboarding.done.issues.title')}</span>
            </p>
            {/* One tick per question, coloured by urgency: the bar is the count, not a drawing of it. */}
            <div className="ds-ob__ticks" aria-hidden="true">
              {(['doNow', 'next', 'canWait'] as const).flatMap((label) => Array.from({ length: urgency[label] }, (_, i) => <span key={`${label}-${i}`} className={`ds-ob__tick ds-ob__tick--${label}`} />))}
            </div>
            <ul className="ds-ob__legend">
              {(['doNow', 'next', 'canWait'] as const).map((label) => (
                <li key={label} className={`ds-ob__legend-item ds-ob__legend-item--${label}`}>
                  <span className="ds-ob__legend-dot" aria-hidden="true" />
                  <span className="ds-ob__strong">{nf.format(urgency[label])}</span> {t(`urgency.label.${label}`)}
                </li>
              ))}
            </ul>
            <p className="ds-ob__muted">{t('onboarding.done.lead')}</p>
          </div>

          {permissions.canDecide && (
            <Button hierarchy="cta" size="lg" className="ds-ob__primary" iconTrailing={<Icon name="arrow-right" size={16} />} onClick={() => finish('review')}>
              {urgency.doNow > 0 ? t('onboarding.done.start.doNow', { count: urgency.doNow }) : t('arrival.next.review.action')}
            </Button>
          )}
          <Button hierarchy="link-gray" className="ds-ob__secondary ds-ob__skip" onClick={() => finish('home')}>{t('onboarding.done.skip')}</Button>
        </>
      ),
    },
  };

  // ---- the right: a preview card that follows the step ----
  const preview: Record<Step, ReactNode> = {
    welcome: (
      <div className="ds-ob__card ds-ob__card--wide">
        <p className="ds-ob__card-title">{t('onboarding.preview.overview')}</p>
        <div className="ds-ob__minis">
          {(['debits', 'credits'] as const).map((side) => (
            <div key={side} className="ds-ob__mini">
              <span className="ds-ob__muted">{t(`arrival.outcome.${side}`)}</span>
              <span className="ds-ob__mini-value">{money(toCents(balance[`${side}_eur`]))}</span>
              {balancedBadge}
            </div>
          ))}
          <div className="ds-ob__mini">
            <span className="ds-ob__muted">{t('onboarding.preview.issues')}</span>
            <span className="ds-ob__mini-value ds-ob__mini-value--warning">{nf.format(issues)}</span>
            {urgency.doNow > 0 && <Badge size="sm" color="error">{t('arrival.key.doNow', { count: urgency.doNow })}</Badge>}
          </div>
        </div>
        <p className="ds-ob__card-title">{t('arrival.kinds.title')}</p>
        <ul className="ds-ob__list">
          {records.map((r) => (
            <li key={r.key} className="ds-ob__list-item">
              <span className="ds-ob__icon" aria-hidden="true"><Icon name={RECORD_ICONS[r.key]} size={16} /></span>
              <span className="ds-ob__stack"><span className="ds-ob__strong">{t(`onboarding.records.${r.key}`)}</span></span>
              <span className="ds-ob__row-value">{nf.format(r.count)}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
    records: (
      <div className="ds-ob__card">
        <ProgressBar value={shown} max={loads.length} label={t('arrival.progress', { done: shown, total: loads.length })} ariaLabel={t('arrival.progress.label')} />
        <Timeline steps={timeline} ariaLabel={t('arrival.steps.label')} className="ds-ob__timeline" />
      </div>
    ),
    figures: (
      <div className="ds-ob__card">
        <p className="ds-ob__card-title">{t('onboarding.preview.balance')}</p>
        <div className="ds-ob__scale" aria-hidden="true">
          {(['debits', 'credits'] as const).map((side) => (
            <span key={side} className="ds-ob__bar-row">
              <span className="ds-ob__muted">{t(`arrival.outcome.${side}`)}</span>
              <span className="ds-ob__bar" />
            </span>
          ))}
        </div>
        <p className="ds-ob__card-line">
          {balancedBadge}
          <span className="ds-ob__muted">{money(toCents(balance.debits_eur))}</span>
        </p>
      </div>
    ),
    company: (
      <div className="ds-ob__card">
        <div className="ds-ob__company-row ds-ob__company-row--plain">
          <span className="ds-ob__tile" aria-hidden="true">{company.slice(0, 1)}</span>
          <span className="ds-ob__stack">
            <span className="ds-ob__strong">{company}</span>
            <span className="ds-ob__muted">{t('onboarding.company.preview', { people: Object.keys(draft.people).length, chart: profile.chartOfAccounts })}</span>
          </span>
        </div>
        <p className="ds-ob__card-line ds-ob__muted">
          <Icon name="coins-stacked-01" size={14} /> {draft.currency}
          <span aria-hidden="true">·</span>
          <Icon name="globe-01" size={14} /> {t(`company.language.${state.language ?? profile.language}`)}
        </p>
        <ul className="ds-ob__list">
          {Object.entries(draft.people).map(([role, person]) => (
            <li key={role} className="ds-ob__list-item">
              <span className="ds-ob__avatar" aria-hidden="true">{person.name.trim().slice(0, 1) || '?'}</span>
              <span className="ds-ob__stack">
                <span className="ds-ob__strong">{person.name || '…'}</span>
                <span className="ds-ob__muted">{person.email || '…'}</span>
              </span>
              <Badge size="sm" color="gray">{roleNameOf(profile, t, role)}</Badge>
            </li>
          ))}
        </ul>
      </div>
    ),
    done: firstGroup ? (
      <div className="ds-ob__deck">
        <div className="ds-ob__card ds-ob__card--first">
          <p className="ds-ob__eyebrow">{t('onboarding.done.firstUp')}</p>
          <p className="ds-ob__badges">
            <Badge size="sm" color={firstGroup.label === 'doNow' ? 'error' : firstGroup.label === 'next' ? 'warning' : 'gray'}>{t(`urgency.label.${firstGroup.label}`)}</Badge>
            <Badge size="sm" color="gray">{t(firstGroup.count === 1 ? 'onboarding.done.questions.one' : 'onboarding.done.questions', { count: firstGroup.count })}</Badge>
          </p>
          <p className="ds-ob__first-title">{t(firstGroup.titleKey, titleParams(books, firstGroup))}</p>
          <p className="ds-ob__first-why ds-ob__muted">{t(firstGroup.whyKey, titleParams(books, firstGroup))}</p>
          {suggestion && (
            <p className="ds-ob__suggestion">
              <span className="ds-ob__muted">{t('onboarding.done.suggested')}</span>
              <span className="ds-ob__chip-static">{suggestion}</span>
            </p>
          )}
        </div>
      </div>
    ) : null,
  };

  const current = left[step];

  return (
    <div ref={rootRef} className={`ds-ob ds-ob--${step}`} role="dialog" aria-modal="true" aria-labelledby="ds-onboarding-title">
      <div className="ds-ob__frame">
        <section className="ds-ob__left">
          {/* Back sits at the top, above the logo (Werner, 28 Nov, decision 149); the space stays when there is no step to go back to. */}
          <div className="ds-ob__top">
            {index > 0 && step !== 'done' && (
              <Button hierarchy="link-gray" className="ds-ob__back" iconLeading={<Icon name="chevron-left" size={16} />} onClick={back}>
                {t('onboarding.back')}
              </Button>
            )}
          </div>
          <span className="ds-ob__brand">
            <img className="ds-ob__mark" src={agentFLogoMark} alt="" />
            <span className="ds-ob__strong">{company}</span>
          </span>

          <div className="ds-ob__form">
            {counted >= 0 && (
              <div className="ds-ob__progress">
                <span className="ds-ob__muted ds-ob__progress-label">{t('onboarding.progress', { step: counted + 1, total: COUNTED.length })}</span>
                <ol className="ds-ob__segments" aria-label={t('onboarding.progress', { step: counted + 1, total: COUNTED.length })}>
                  {COUNTED.map((key, i) => (
                    <li key={key} className={['ds-ob__segment', i < counted ? 'ds-ob__segment--done' : '', i === counted ? 'ds-ob__segment--now' : ''].filter(Boolean).join(' ')} aria-current={i === counted ? 'step' : undefined}>
                      <span className="ds-ob__segment-bar" aria-hidden="true" />
                      <span className="ds-ob__segment-label">{t(`onboarding.step.${key}`)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <h2 id="ds-onboarding-title" tabIndex={-1} className="ds-ob__title">{current.title}</h2>
            <p className="ds-ob__lead">{current.lead}</p>
            <div className="ds-ob__body">{current.body}</div>

          </div>

          <p className="ds-ob__privacy ds-ob__muted">
            <Icon name="lock-01" size={14} /> {t('onboarding.privacy')}
          </p>
        </section>

        <aside className="ds-ob__right" aria-label={t('onboarding.preview.label')}>
          {step === 'done' && <Confetti />}
          {step === 'welcome' ? (
            <p className="ds-ob__pitch">{t('onboarding.preview.pitch')}</p>
          ) : step === 'done' ? (
            <span className="ds-ob__emblem ds-ob__emblem--done" aria-hidden="true">
              <Icon name="check" size={56} />
            </span>
          ) : (
            <span className="ds-ob__emblem" aria-hidden="true">
              <img src={agentFLogoMark} alt="" />
            </span>
          )}
          {preview[step]}
        </aside>
      </div>
    </div>
  );
}
