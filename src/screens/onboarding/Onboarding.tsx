import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { stepOfView, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useT } from '../../app';
import type { BankMethod, MailProvider, MailScope } from '../../app/state';
import { BANK_METHODS, MAIL_PROVIDERS, MAIL_SCOPES } from '../../app/state';
import { bankMovement } from '../../domain';
import { Amount, Badge, Button, Checkbox, Icon, ProgressBar, TextareaField, Timeline } from '../../components';
import agentFLogoMark from '../../app/assets/agent-f-mark.png';
import type { TimelineStep } from '../../components/Timeline/Timeline.types';
import { toCents } from '../../data/money';
import { useProfile } from '../../profile';
import { buildSteps } from '../arrival/steps';
import { exportTotals, openCreditNotes, urgencyCounts } from '../arrival/overview';
import { Confetti } from '../company/CompanyDetails';
import { titleParams } from '../decisions/model';
import { markReviewIntroDue } from '../review/intro';
import './onboarding.css';

// The company details step is gone (decision 200): they stay on home and in the settings. Connect your bank
// follows the e-mail step (decision 217), for whoever may sign off: it is the same connection the hand-over reads.
const ALL_STEPS = ['welcome', 'records', 'figures', 'email', 'bank', 'done'] as const;
type Step = (typeof ALL_STEPS)[number];
/** The steps the progress bar counts; welcome and "all set" stand outside it, as in the inspiration. */
const ALL_COUNTED: Step[] = ['records', 'figures', 'email', 'bank'];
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
 * (the key figures, the loads arriving, the balance, what comes in by e-mail, what is left to review).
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
  const [step, setStep] = useState<Step>('welcome');
  const [off, setOff] = useState(false);
  const [note, setNote] = useState('');
  // Connect your e-mail (decision 199): which mailbox, and what Agent F may read from it.
  const [provider, setProvider] = useState<MailProvider | null>(state.mail?.provider ?? null);
  const [scopes, setScopes] = useState<MailScope[]>(state.mail?.scopes ?? ['replies', 'invoices']);
  const toggleScope = (scope: MailScope, on: boolean) => setScopes((now) => (on ? [...now.filter((x) => x !== scope), scope] : now.filter((x) => x !== scope)));
  const connect = () => {
    if (provider === null || scopes.length === 0) return;
    actions.connectMail({ provider, scopes: MAIL_SCOPES.filter((x) => scopes.includes(x)) });
    next();
  };
  // Connect your bank (decision 217): for the statements still to come, simulated like the e-mail.
  const [bankMethod, setBankMethod] = useState<BankMethod | null>(state.bankConnection?.method ?? null);
  const connectBank = () => {
    if (bankMethod === null) return;
    actions.connectBank(bankMethod);
    next();
  };
  const STEPS = ALL_STEPS.filter((s) => s !== 'bank' || permissions.canSignOff);
  const COUNTED = ALL_COUNTED.filter((s) => STEPS.includes(s));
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
  // Only what is still open (decision 202): the bar, the legend and the count say the same number.
  const urgency = urgencyCounts(groups, state.decisions);
  const issues = openCounts.total;
  const balance = summary.balance_check;
  const currency = books.baseCurrency;
  const movement = bankMovement(books);
  // Months, not days, so the range fits the preview card on one line ("Jan to Nov 2026").
  const month = (iso: string, year: boolean) => new Intl.DateTimeFormat(locale, year ? { month: 'short', year: 'numeric' } : { month: 'short' }).format(new Date(iso));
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
    const first = groups.find((g) => g.decisionIds.some((id) => !(id in state.decisions)));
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
  const checks = ['records', balance.balanced ? 'balanced' : 'figures', state.quickCheck.figures ? 'noted' : null, state.mail ? 'mail' : null, state.bankConnection ? 'bank' : null].filter((c): c is string => c !== null);
  // The first question of the review, so the last step shows what comes next.
  const firstGroup = groups.find((g) => g.decisionIds.some((id) => !(id in state.decisions)));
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
          {/* Next from the start (decision 203): the loads keep playing on the right; the "nothing was lost" line is gone. */}
          {primary(t('onboarding.next'), next)}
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
    email: {
      title: t('onboarding.email.title'),
      lead: t('onboarding.email.lead'),
      body: (
        <>
          <div className="ds-ob__providers" role="radiogroup" aria-label={t('onboarding.email.provider')}>
            {MAIL_PROVIDERS.map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={provider === key}
                className="ds-ob__provider"
                onClick={() => setProvider(key)}
              >
                <span className="ds-ob__icon" aria-hidden="true"><Icon name={key === 'imap' ? 'globe-01' : 'mail-01'} size={18} /></span>
                <span className="ds-ob__stack">
                  <span className="ds-ob__strong">{t(`onboarding.email.provider.${key}`)}</span>
                  <span className="ds-ob__muted">{t(`onboarding.email.provider.${key}.note`)}</span>
                </span>
                <span className="ds-ob__radio" aria-hidden="true" />
              </button>
            ))}
          </div>
          <fieldset className="ds-ob__scopes">
            <legend className="ds-ob__strong">{t('onboarding.email.scopes')}</legend>
            {MAIL_SCOPES.map((scope) => (
              <Checkbox
                key={scope}
                size="sm"
                checked={scopes.includes(scope)}
                onCheckedChange={(on) => toggleScope(scope, on)}
                label={t(`onboarding.email.scope.${scope}`)}
              />
            ))}
          </fieldset>
          <p className="ds-ob__assurance">
            <Icon name="lock-01" size={14} />
            {t('onboarding.email.trust')}
          </p>
          <div className="ds-ob__choice">
            {primary(provider ? t('onboarding.email.connect', { provider: t(`onboarding.email.provider.${provider}`) }) : t('onboarding.email.connect.pick'), connect, provider === null || scopes.length === 0)}
            <Button hierarchy="link-gray" className="ds-ob__off" onClick={next}>{t('onboarding.email.later')}</Button>
          </div>
        </>
      ),
    },
    bank: {
      title: t('onboarding.bank.title'),
      lead: t('onboarding.bank.lead'),
      body: (
        <>
          <div className="ds-ob__providers" role="radiogroup" aria-label={t('onboarding.bank.method')}>
            {BANK_METHODS.map((key) => (
              <button key={key} type="button" role="radio" aria-checked={bankMethod === key} className="ds-ob__provider" onClick={() => setBankMethod(key)}>
                <span className="ds-ob__icon" aria-hidden="true"><Icon name={key === 'file' ? 'file-02' : 'bank'} size={18} /></span>
                <span className="ds-ob__stack">
                  <span className="ds-ob__strong">{t(`handover.before.bank.method.${key}`)}</span>
                  <span className="ds-ob__muted">{t(`onboarding.bank.method.${key}.note`)}</span>
                </span>
                <span className="ds-ob__radio" aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="ds-ob__assurance">
            <Icon name="lock-01" size={14} />
            {t('handover.before.bank.trust')}
          </p>
          <div className="ds-ob__choice">
            {primary(bankMethod ? t('onboarding.bank.connect', { method: t(`handover.before.bank.method.${bankMethod}`) }) : t('onboarding.bank.connect.pick'), connectBank, bankMethod === null)}
            <Button hierarchy="link-gray" className="ds-ob__off" onClick={next}>{t('onboarding.email.later')}</Button>
          </div>
        </>
      ),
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
              <span className="ds-ob__strong">{t(issues === 1 ? 'onboarding.done.issues.title.one' : 'onboarding.done.issues.title')}</span>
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
              {urgency.doNow > 0 ? t(urgency.doNow === 1 ? 'onboarding.done.start.doNow.one' : 'onboarding.done.start.doNow', { count: urgency.doNow }) : t('arrival.next.review.action')}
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
      // Still open today sits on the right (decision 237), so the left keeps its buttons above the fold.
      <div className="ds-ob__stack-cards">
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
              {/* What is still unpaid today, as a visible sum (decision 227): the open credit notes the old system keeps
                  apart are taken off in a row of their own, so the gap reads as arithmetic, not a warning. */}
              <section className="ds-ob__open ds-ob__card" aria-labelledby="ds-ob-open-title">
                <h3 className="ds-ob__open-title" id="ds-ob-open-title">{t('onboarding.open.title')}</h3>
                <dl className="ds-ob__rows">
                  <OpenRow label={t('home.figure.receivables')} hint={t('onboarding.open.receivables.hint')} value={money(books.openItems.receivables)} />
                  {creditNotes.count > 0 && (
                    <>
                      <OpenRow label={t('onboarding.open.creditNotes')} hint={t('onboarding.open.creditNotes.hint')} value={money(-creditNotes.cents)} />
                      <OpenRow
                        total
                        label={t('onboarding.open.net')}
                        hint={t('onboarding.open.net.note')}
                        value={money(books.openItems.receivables - creditNotes.cents)}
                      />
                    </>
                  )}
                  <OpenRow label={t('home.figure.payables')} hint={t('onboarding.open.payables.hint')} value={money(books.openItems.payables)} />
                </dl>
              </section>
      </div>
    ),
    email: (
      <div className="ds-ob__card">
        <p className="ds-ob__card-title">{t('onboarding.email.preview.title')}</p>
        <ul className="ds-ob__list">
          {MAIL_SCOPES.map((scope) => (
            <li key={scope} className={scopes.includes(scope) ? 'ds-ob__list-item ds-ob__mail' : 'ds-ob__list-item ds-ob__mail ds-ob__mail--off'}>
              <span className="ds-ob__icon" aria-hidden="true"><Icon name={scope === 'replies' ? 'message-question-circle' : 'file-02'} size={16} /></span>
              <span className="ds-ob__stack">
                <span className="ds-ob__strong">{t(`onboarding.email.preview.${scope}`)}</span>
                <span className="ds-ob__muted">{t(`onboarding.email.preview.${scope}.to`)}</span>
              </span>
              <Badge size="sm" color={scopes.includes(scope) ? 'success' : 'gray'}>{t(scopes.includes(scope) ? 'onboarding.email.preview.on' : 'onboarding.email.preview.off')}</Badge>
            </li>
          ))}
        </ul>
        <p className="ds-ob__muted ds-ob__card-line"><Icon name="info-circle" size={14} /> {t('onboarding.email.demo')}</p>
      </div>
    ),
    bank: (
      <div className="ds-ob__card">
        <p className="ds-ob__card-title">{t('onboarding.bank.preview.title')}</p>
        <ul className="ds-ob__list">
          {movement && (
            <li className="ds-ob__list-item">
              <span className="ds-ob__icon" aria-hidden="true"><Icon name="file-02" size={16} /></span>
              <span className="ds-ob__stack">
                <span className="ds-ob__strong">{t('onboarding.bank.preview.now')}</span>
                <span className="ds-ob__muted">{t('onboarding.bank.preview.now.to', { count: nf.format(movement.count), from: month(movement.from, movement.from.slice(0, 4) !== movement.to.slice(0, 4)), to: month(movement.to, true) })}</span>
              </span>
              <Badge size="sm" color="gray">{t('onboarding.bank.preview.file')}</Badge>
            </li>
          )}
          {(['statements', 'balances'] as const).map((item) => (
            <li key={item} className={bankMethod ? 'ds-ob__list-item ds-ob__mail' : 'ds-ob__list-item ds-ob__mail ds-ob__mail--off'}>
              <span className="ds-ob__icon" aria-hidden="true"><Icon name={item === 'statements' ? 'bank' : 'check'} size={16} /></span>
              <span className="ds-ob__stack">
                <span className="ds-ob__strong">{t(`onboarding.bank.preview.${item}`)}</span>
                <span className="ds-ob__muted">{t(`onboarding.bank.preview.${item}.to`)}</span>
              </span>
              <Badge size="sm" color={bankMethod ? 'success' : 'gray'}>{t(bankMethod ? 'onboarding.email.preview.on' : 'onboarding.email.preview.off')}</Badge>
            </li>
          ))}
        </ul>
        <p className="ds-ob__muted ds-ob__card-line"><Icon name="info-circle" size={14} /> {t('onboarding.bank.demo')}</p>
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
          ) : step === 'figures' ? null : (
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

/** One row of "Still open today": the term, a short line on what it is, the amount. */
function OpenRow({ label, hint, value, total = false }: { label: string; hint: string; value: ReactNode; total?: boolean }) {
  return (
    <div className={total ? 'ds-ob__row ds-ob__open-row ds-ob__open-row--total' : 'ds-ob__row ds-ob__open-row'}>
      <dt className="ds-ob__open-term">
        <span className="ds-ob__row-label">{label}</span>
        <span className="ds-ob__open-hint">{hint}</span>
      </dt>
      <dd className="ds-ob__row-value">{value}</dd>
    </div>
  );
}
