import { useEffect } from 'react';
import { useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useT } from '../../app';
import { stepsFor } from '../../app/views';
import { toCents } from '../../data/money';
import { Alert, Button, EmptyState, FigureCard, Icon, StepList } from '../../components';
import type { StepListGroup } from '../../components';
import { URGENCY_LABELS } from '../../domain';
import type { LineageTotalId } from '../../domain';
import { useProfile } from '../../profile';
import { Findings } from './Findings';
import { QuickCheck } from './QuickCheck';
import './home.css';

/**
 * The home screen (F1 step 2, then home for good): what arrived and how sure we are, what needs the
 * person, what we found while checking, and a quick check of the company's details. The managing
 * director gets the two-line version; the tax advisor gets the same figures and findings, read-only.
 */
export function HomeScreen() {
  const permissions = usePermissions();
  return permissions.view === 'overview' ? <Overview /> : <FullHome />;
}

type Counts = { doNowOpen: number; groupsOpen: number };

/** Open questions still to answer, after what has been decided in this walkthrough. */
function useOpenGroups() {
  const { groups } = useAppData();
  const { state } = useApp();
  const open = groups
    .map((group) => ({ group, open: group.decisionIds.filter((id) => !(id in state.decisions)).length }))
    .filter((entry) => entry.open > 0);
  const doNowOpen = open.reduce(
    (sum, { group }) => sum + group.questions.filter((q) => q.label === 'doNow' && !(q.decisionId in state.decisions)).length,
    0,
  );
  return { open, counts: { doNowOpen, groupsOpen: open.length } satisfies Counts };
}

function FullHome() {
  const t = useT();
  const profile = useProfile();
  const { books, company } = useAppData();
  const { actions } = useApp();
  const { go, openPanel } = useNavigator();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const { open, counts } = useOpenGroups();

  useEffect(() => {
    actions.reachStep(2);
  }, [actions]);

  const { openItems, baseCurrency } = books;
  const { debits_eur: debits, balanced } = books.summary.balance_check;
  const currency = baseCurrency;
  const locale = profile.locale;
  const trace = (id: LineageTotalId) => () => openPanel({ type: 'lineage', target: { kind: 'total', id } });

  const steps = stepsFor(permissions.view);
  const stepNumber = Math.max(steps.indexOf(2), 0) + 1;
  const status = !permissions.canDecide
    ? t('home.greeting.status.readonly', { count: openCounts.total })
    : openCounts.total > 0
      ? t('home.greeting.status.questions', { count: openCounts.total })
      : t('home.greeting.status.none');

  const reviewGroups: StepListGroup[] = URGENCY_LABELS.map((label) => ({
    key: label,
    title: t(`home.review.label.${label}`),
    items: open
      .filter(({ group }) => group.label === label)
      .map(({ group, open: count }) => ({
        key: group.id,
        title: t(group.titleKey, group.params),
        description: t('home.review.item.count', { count }),
      })),
  })).filter((group) => group.items.length > 0);

  // The one coral button: the step that moves this role forward. Once no "Do now" question is left,
  // that step is handing the books over (decision #85).
  const handoverReady = permissions.canSignOff && counts.doNowOpen === 0;
  const next = !permissions.canDecide
    ? { label: t('home.action.books'), view: 'books' as const }
    : handoverReady
      ? { label: t('home.action.handover'), view: 'handover' as const }
      : { label: t('home.action.questions'), view: 'decisions' as const };
  const carryOn = () => {
    actions.completeStep(2);
    go(next.view);
  };

  const cta = (
    <Button hierarchy="cta" size="lg" onClick={carryOn}>
      {next.label}
    </Button>
  );

  return (
    <section className="ds-home" aria-labelledby="ds-home-title">
      <header className="ds-home__header">
        <p className="ds-home__progress">{t('home.greeting.progress', { step: stepNumber, total: steps.length, status })}</p>
        <h1 id="ds-home-title" className="ds-home__title">
          {t('sidebar.section.home')}
        </h1>
        <p className="ds-home__lead">{t('home.lead')}</p>
      </header>

      {!balanced && (
        <Alert variant="warning" title={t('home.balance.off.title')}>
          {t('home.balance.off.description')}
        </Alert>
      )}

      <ul className="ds-home__figures" aria-label={t('home.figures.label')}>
        <li className="ds-home__figure">
          <FigureCard
            label={t('home.figure.receivables')}
            icon={<Icon name="coins-stacked-01" size={16} />}
            context={t('home.figure.receivables.context')}
            cents={openItems.receivables}
            currency={currency}
            locale={locale}
            onOpen={trace('openReceivables')}
          />
        </li>
        {openItems.creditNotes > 0 && (
          <li className="ds-home__figure">
            <FigureCard
              label={t('home.figure.creditNotes')}
              icon={<Icon name="coins-swap-01" size={16} />}
              context={t('home.figure.creditNotes.context')}
              cents={openItems.creditNotes}
              currency={currency}
              locale={locale}
              onOpen={trace('openCreditNotes')}
            />
          </li>
        )}
        <li className="ds-home__figure">
          <FigureCard
            label={t('home.figure.payables')}
            icon={<Icon name="bank-note-01" size={16} />}
            context={t('home.figure.payables.context')}
            cents={openItems.payables}
            currency={currency}
            locale={locale}
            onOpen={trace('openPayables')}
          />
        </li>
        <li className="ds-home__figure">
          <FigureCard
            label={t('home.figure.balance')}
            icon={<Icon name="check-circle" size={16} />}
            context={balanced ? t('home.figure.balance.context.ok') : t('home.figure.balance.context.off')}
            cents={toCents(debits)}
            currency={currency}
            locale={locale}
            state={balanced ? 'final' : 'provisional'}
            stateLabel={t('home.figure.balance.context.off')}
            onOpen={trace('balanceDebits')}
          />
        </li>
        <li className="ds-home__figure">
          <FigureCard
            label={t('home.figure.questions')}
            icon={<Icon name="message-question-circle" size={16} />}
            context={openCounts.total > 0 ? t('home.figure.questions.context', { count: counts.groupsOpen }) : t('home.figure.questions.context.none')}
            count={openCounts.total}
            onOpen={() => go('decisions')}
          />
        </li>
      </ul>

      <section className="ds-home__section" aria-labelledby="ds-home-review">
        <h2 id="ds-home-review" className="ds-home__heading">
          {permissions.canDecide ? t('home.review.title') : t('home.review.title.readonly')}
        </h2>
        {reviewGroups.length > 0 ? (
          <>
            <p className="ds-home__note">{permissions.canDecide ? t('home.review.description') : t('home.review.description.readonly')}</p>
            <StepList
              ariaLabel={t('home.review.label')}
              groups={reviewGroups}
              defaultOpenKey={reviewGroups[0].key}
              onSelect={(groupId) => go('decisions', { groupId })}
            />
          </>
        ) : (
          <EmptyState title={t('home.review.empty.title')} description={t('home.review.empty.description')} />
        )}
      </section>

      {handoverReady && (
        <section className="ds-home__section" aria-labelledby="ds-home-handover">
          <h2 id="ds-home-handover" className="ds-home__heading">
            {t('home.handover.title')}
          </h2>
          <p className="ds-home__note">{t('home.handover.description')}</p>
          <div className="ds-home__actions">{cta}</div>
        </section>
      )}

      <Findings />

      <QuickCheck company={company} />

      {!handoverReady && <div className="ds-home__actions">{cta}</div>}
    </section>
  );
}

/** The managing director's version: did it work, does anything need me. One line each. */
function Overview() {
  const t = useT();
  const { actions } = useApp();
  const { books } = useAppData();
  const openCounts = useOpenCounts();

  useEffect(() => {
    actions.reachStep(2);
    actions.completeStep(2);
  }, [actions]);

  const balanced = books.summary.balance_check.balanced;
  const needs = openCounts.total === 0 ? t('home.overview.needs.none') : openCounts.total === 1 ? t('home.overview.needs.one') : t('home.overview.needs.some', { count: openCounts.total });

  return (
    <section className="ds-home" aria-labelledby="ds-home-title">
      <header className="ds-home__header">
        <h1 id="ds-home-title" className="ds-home__title">
          {t('sidebar.section.home')}
        </h1>
      </header>
      <div className="ds-home__lines">
        <section aria-labelledby="ds-home-worked">
          <h2 id="ds-home-worked" className="ds-home__heading">
            {t('home.overview.title')}
          </h2>
          <p className="ds-home__line">{balanced ? t('home.overview.worked') : t('home.overview.failed')}</p>
        </section>
        <section aria-labelledby="ds-home-needs">
          <h2 id="ds-home-needs" className="ds-home__heading">
            {t('home.overview.needs.title')}
          </h2>
          <p className="ds-home__line">{needs}</p>
        </section>
      </div>
    </section>
  );
}
