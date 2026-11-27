import { useEffect, useMemo, useState } from 'react';
import { Alert, Amount, Button, Disclosure, EmptyState, ProgressBar, Timeline } from '../../components';
import type { TimelineStep } from '../../components/Timeline/Timeline.types';
import { toCents } from '../../data/money';
import { ScreenHeader, nextStep, stepOfView, useApp, useAppData, useNavigator, usePermissions, useProfile, useT, viewOfStep } from '../../app';
import { buildSteps } from './steps';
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
  const { books, groups } = useAppData();
  const { state, actions } = useApp();
  const { go, openPanel } = useNavigator();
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
  const questions = summary.counts.open_decisions;
  const first = groups[0];
  const firstKey = first && Object.prototype.hasOwnProperty.call(profile.strings.en, `arrival.first.${first.tier}`) ? `arrival.first.${first.tier}` : 'arrival.first.other';
  const openLineage = (side: 'debits' | 'credits') => openPanel({ type: 'lineage', target: { kind: 'total', id: side === 'debits' ? 'balanceDebits' : 'balanceCredits' } });
  const amount = (side: 'debits' | 'credits') => {
    const value = balance?.[`${side}_eur`];
    return value === undefined ? (
      <Amount cents={null} currency="EUR" locale={locale} state="unknown" stateLabel={t('arrival.outcome.unknown')} align="start" />
    ) : (
      <Amount
        cents={toCents(value)}
        currency="EUR"
        locale={locale}
        align="start"
        label={t(`arrival.outcome.${side}.open`)}
        onOpen={() => openLineage(side)}
      />
    );
  };

  return (
    <>
    <ScreenHeader title={t('onboarding.step1.title')} titleId="ds-arrival-title" subtitle={t('arrival.lead')} />
    <section className="ds-arrival" aria-labelledby="ds-arrival-title">

      <div className="ds-arrival__card">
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

      {!playing && (
        <div className="ds-arrival__card ds-arrival__outcome">
          <h2 className="ds-arrival__outcome-title">{t('arrival.outcome.title')}</h2>
          {balance?.balanced === false ? (
            <Alert variant="error" title={t('arrival.outcome.unbalanced.title')}>{t('arrival.outcome.unbalanced')}</Alert>
          ) : (
            balance && <p className="ds-arrival__text">{t('arrival.outcome.balanced')}</p>
          )}
          {balance && (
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
          )}
          <p className="ds-arrival__text">
            {questions === 0
              ? t('arrival.outcome.none')
              : permissions.canDecide
                ? t('arrival.outcome.questions', { questions, groups: groups.length, first: t(firstKey) })
                : t('arrival.outcome.questions.books', { questions, groups: groups.length })}
          </p>
          <Button hierarchy="cta" onClick={carryOn}>{t('arrival.outcome.continue')}</Button>
        </div>
      )}
    </section>
    </>
  );
}
