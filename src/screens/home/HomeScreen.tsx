import { useEffect } from 'react';
import { ScreenHeader, canOpenView, stepsFor, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useT } from '../../app';
import { toCents } from '../../data/money';
import { Alert, Badge, Button, FigureCard, Icon } from '../../components';
import type { LineageTotalId } from '../../domain';
import { useProfile } from '../../profile';
import { invoiceFilter } from '../books';
import type { InvoiceKind } from '../books';
import { Findings } from './Findings';
import { QuickCheck } from './QuickCheck';
import './home.css';

/**
 * The home screen (F1 step 2, then home for good). One job: say what to do next, with the one button
 * that does it. Under it the figures that arrived, what we found while checking, and a compact check of
 * the company's details. The managing director gets the two-line version; the tax advisor gets the same
 * figures and findings, read-only.
 */
export function HomeScreen() {
  const permissions = usePermissions();
  return permissions.view === 'overview' ? <Overview /> : <FullHome />;
}

/** How many open questions are Do now and how many are Next, after what has been decided in this walkthrough. */
function useOpenByLabel(): { doNow: number; next: number } {
  const { groups } = useAppData();
  const { state } = useApp();
  const open = (label: 'doNow' | 'next') => groups.reduce((sum, group) => sum + group.questions.filter((q) => q.label === label && !(q.decisionId in state.decisions)).length, 0);
  return { doNow: open('doNow'), next: open('next') };
}

function FullHome() {
  const t = useT();
  const profile = useProfile();
  const { books, company } = useAppData();
  const { actions } = useApp();
  const { go, openPanel } = useNavigator();
  const permissions = usePermissions();
  const openCounts = useOpenCounts();
  const { doNow: doNowOpen, next: nextOpen } = useOpenByLabel();

  useEffect(() => {
    actions.reachStep(2);
  }, [actions]);

  const { openItems, baseCurrency } = books;
  const { debits_eur: debits, balanced } = books.summary.balance_check;
  const currency = baseCurrency;
  const locale = profile.locale;
  // An open-items figure is a list of invoices, so it opens that list on Invoices, filtered, not the side panel (decision 135).
  // The managing director has no Invoices screen: for them the figure still opens its lineage.
  const canOpenBooks = canOpenView(permissions.view, 'books');
  const LIST_OF: Partial<Record<LineageTotalId, InvoiceKind>> = { openReceivables: 'sales', openCreditNotes: 'credit', openPayables: 'supplier' };
  const trace = (id: LineageTotalId) => () => {
    // Opening the open receivables is the "show where a number came from" step (4), from here as from the guide.
    if (id === 'openReceivables' && stepsFor(permissions.view).includes(4)) actions.completeStep(4);
    const kind = LIST_OF[id];
    if (kind && canOpenBooks) {
      invoiceFilter.set(() => ({ kind, status: 'open' }));
      go('books');
      return;
    }
    openPanel({ type: 'lineage', target: { kind: 'total', id } });
  };

  // The one coral button: the step that moves this role forward. Once no "Do now" question is left,
  // that step is handing the books over (decision #85).
  const total = openCounts.total;
  const handoverReady = permissions.canSignOff && doNowOpen === 0;
  const next = !permissions.canDecide
    ? {
        title: t(total === 0 ? 'home.next.readonly.title.none' : total === 1 ? 'home.next.readonly.title.one' : 'home.next.readonly.title', { count: total }),
        line: t('home.next.readonly.line'),
        label: t('home.action.books'),
        view: 'books' as const,
      }
    : handoverReady
      ? {
          title: t('home.next.ready.title'),
          line: total === 0 ? t('home.next.ready.line.none') : t('home.next.ready.line', { count: total }),
          label: t('home.action.handover'),
          view: 'handover' as const,
        }
      : doNowOpen > 0
        ? {
            title: t(doNowOpen === 1 ? 'home.next.doNow.title.one' : 'home.next.doNow.title', { count: doNowOpen }),
            line: '',
            label: t('home.action.questions'),
            view: 'decisions' as const,
          }
        : {
            title: t(total === 1 ? 'home.next.open.title.one' : 'home.next.open.title', { count: total }),
            line: t('home.next.open.line'),
            label: t('home.action.questions'),
            view: 'decisions' as const,
          };
  const carryOn = () => {
    actions.completeStep(2);
    go(next.view);
  };

  return (
    <>
    <ScreenHeader title={t('sidebar.section.home')} titleId="ds-home-title" subtitle={t('shell.subtitle.home')} />
    <section className="ds-home" aria-labelledby="ds-home-title">

      {!balanced && (
        <Alert variant="warning" title={t('home.balance.off.title')}>
          {t('home.balance.off.description')}
        </Alert>
      )}

      <ul className="ds-home__figures" aria-label={t('home.figures.label')}>
        <li className="ds-home__figure">
          <FigureCard
            label={t('home.figure.receivables')}
            icon={<Icon name="coins-stacked-01" size={20} />}
            cents={openItems.receivables}
            currency={currency}
            locale={locale}
            state={openCounts.total > 0 ? 'provisional' : 'final'}
            stateLabel={openCounts.total > 0 ? t('home.figure.receivables.provisional') : undefined}
            onOpen={trace('openReceivables')}
          />
        </li>
        {openItems.creditNotes > 0 && (
          <li className="ds-home__figure">
            <FigureCard
              label={t('home.figure.creditNotes')}
              icon={<Icon name="coins-swap-01" size={16} />}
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
            icon={<Icon name="bank-note-01" size={20} />}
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
            status={balanced ? { label: t('home.figure.balance.ok'), color: 'success', icon: <Icon name="check" size={12} /> } : undefined}
            context={balanced ? undefined : t('home.figure.balance.context.off')}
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
            count={total}
            onOpen={() => go('decisions')}
          />
        </li>
      </ul>

      {/* The next step sits under the figures: first what arrived, then what needs you (decision 136). */}
      <section className="ds-home__next" aria-labelledby="ds-home-next">
        {permissions.canDecide && !handoverReady && (doNowOpen > 0 || nextOpen > 0) && (
          <div className="ds-home__signal">
            <Badge size="sm" color={doNowOpen > 0 ? 'error' : 'warning'}>
              {t(doNowOpen > 0 ? 'urgency.label.doNow' : 'urgency.label.next')}
            </Badge>
          </div>
        )}
        <h2 id="ds-home-next" className="ds-home__heading">
          {next.title}
        </h2>
        {next.line && <p className="ds-home__line">{next.line}</p>}
        <div className="ds-home__actions">
          <Button hierarchy="cta" size="lg" onClick={carryOn}>
            {next.label}
          </Button>
        </div>
      </section>

      <Findings />

      <QuickCheck company={company} />
    </section>
    </>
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
    <>
    <ScreenHeader title={t('sidebar.section.home')} titleId="ds-home-title" subtitle={t('shell.subtitle.overview')} />
    <section className="ds-home" aria-labelledby="ds-home-title">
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
    </>
  );
}
