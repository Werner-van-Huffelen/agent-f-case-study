import { useEffect, useMemo, useRef } from 'react';
import { AskBox, Button, FigureCard } from '../../components';
import type { AskBoxSuggestion } from '../../components';
import { openReceivablesLineage } from '../../domain';
import {
  OPEN_RECEIVABLES_TARGET,
  acknowledge,
  answerChanged,
  answerWhy,
  classifyQuestion,
  fallbackTurn,
  focusGroup,
  nextTurn,
  openGroups,
} from '../../domain/guide';
import type { GuideAction, GuideInput, GuideLineageTarget, GuideOption, GuideTurn, GuideView } from '../../domain/guide';
import { canOpenView, stepsFor, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useProfile, useT } from '../../app';
import { clearSession, said, updateSession, useGuideSession, you } from './session';
import type { GuideSession } from './session';
import { sayLabel } from './say';
import { TurnView } from './TurnView';
import './guide.css';

const GUIDE_VIEWS: readonly GuideView[] = ['arrival', 'home', 'decisions', 'books', 'handover'];
const words = (list: string): string[] => list.split(',').map((word) => word.trim()).filter(Boolean);

/**
 * The guide (F9): a conversation beside the screens. The next message always comes from `nextTurn`,
 * worked out from the app's state, so an answer given here shows on the screens and an answer given on
 * a screen moves the guide on. Decisions are made with buttons through the same store actions; free text
 * only asks "why?" or "what changed?".
 */
export function GuidePanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const profile = useProfile();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const navigator = useNavigator();
  const { books, groups, findings } = useAppData();
  const counts = useOpenCounts();

  // One conversation per customer and role.
  const sessionKey = `${profile.id}:${state.role ?? ''}`;
  const session = useGuideSession(sessionKey);
  const decidedCount = Object.keys(state.decisions).length;

  // A walkthrough that starts again starts with an empty conversation.
  useEffect(() => {
    if (state.step <= 1 && decidedCount === 0) clearSession(sessionKey);
  }, [state.step, decidedCount, sessionKey]);

  const input = useMemo<GuideInput>(
    () => ({
      books,
      groups,
      findings,
      step: state.step,
      completed: state.completed,
      decisions: state.decisions,
      signedOff: state.signedOff !== null,
      canDecide: permissions.canDecide,
      steps: stepsFor(permissions.view),
      canOpen: GUIDE_VIEWS.filter((view) => canOpenView(permissions.view, view)),
      skipped: session.skipped,
      pending: session.pending,
    }),
    [books, groups, findings, state.step, state.completed, state.decisions, state.signedOff, permissions.canDecide, permissions.view, session.skipped, session.pending],
  );
  const turn = useMemo(() => nextTurn(input), [input]);

  // An answer waiting for confirmation that is no longer what the guide asks about is dropped.
  useEffect(() => {
    if (session.pending && turn.kind !== 'confirm') updateSession(sessionKey, () => ({ pending: null }));
  }, [session.pending, turn.kind, sessionKey]);

  const receivables = useMemo(() => openReceivablesLineage(books).total, [books]);
  const openGroupCount = useMemo(() => openGroups(input).length, [input]);

  // Where focus goes after the person acts: the new message, or the answer to a question.
  const liveRef = useRef<HTMLElement>(null);
  const lastRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<'live' | 'last' | null>(null);
  useEffect(() => {
    const target = focusAfter.current === 'last' ? lastRef.current : focusAfter.current === 'live' ? liveRef.current : null;
    focusAfter.current = null;
    target?.focus({ preventScroll: true });
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [session.log.length, turn.id]);

  const openLineage = (target: GuideLineageTarget) => {
    // Opening the open receivables is the "show where a number came from" step.
    if (target.kind === OPEN_RECEIVABLES_TARGET.kind && target.id === OPEN_RECEIVABLES_TARGET.id && stepsFor(permissions.view).includes(4)) actions.completeStep(4);
    navigator.openPanel({ type: 'lineage', target });
  };

  const remember = (...entries: GuideSession['log'][number][]) => updateSession(sessionKey, (s) => ({ log: [...s.log, ...entries] }));
  const decisionLabel = (groupId: string, optionId: string): string => {
    const group = groups.find((g) => g.id === groupId);
    const decision = group && books.decisionById.get(group.decisionIds[0]);
    return decision?.options.find((o) => o.id === optionId)?.label ?? optionId;
  };

  const perform = (option: GuideOption) => {
    const action: GuideAction = option.action;
    const label = sayLabel(t, option.label);
    switch (action.type) {
      case 'go':
        navigator.go(action.view, { groupId: action.groupId });
        return;
      case 'lineage':
        openLineage(action.target);
        return;
      case 'choose':
        focusAfter.current = 'live';
        remember(said(turn), you(label));
        updateSession(sessionKey, () => ({ pending: { groupId: action.groupId, option: action.option } }));
        return;
      case 'cancel':
        focusAfter.current = 'live';
        remember(said(turn), you(label));
        updateSession(sessionKey, () => ({ pending: null }));
        return;
      case 'decide':
        focusAfter.current = 'live';
        actions.decide(action.decisionIds, action.option, action.groupId);
        remember(said(turn), you(`${label}: ${decisionLabel(action.groupId, action.option)}`), said(acknowledge(action.decisionIds)));
        updateSession(sessionKey, () => ({ pending: null }));
        return;
      case 'undo':
        focusAfter.current = 'live';
        actions.undo(action.decisionIds);
        remember(you(label));
        return;
      case 'skip':
        focusAfter.current = 'live';
        remember(said(turn), you(label));
        updateSession(sessionKey, (s) => ({ skipped: [...s.skipped, action.groupId] }));
        return;
      case 'resume':
        focusAfter.current = 'live';
        remember(said(turn), you(label));
        updateSession(sessionKey, () => ({ skipped: [] }));
        return;
      case 'why':
        ask(label, 'why', action.groupId);
        return;
      case 'changed':
        ask(label, 'changed');
        return;
    }
  };

  /** A question the guide can answer: what the person said, then the answer, from the data. */
  const ask = (question: string, intent: 'why' | 'changed' | null, groupId?: string) => {
    focusAfter.current = 'last';
    const answer: GuideTurn = intent === 'why' ? answerWhy(input, groupId) : intent === 'changed' ? answerChanged(input) : fallbackTurn(input);
    remember(you(question), said(answer));
  };

  const focus = focusGroup(input);
  const chips: (AskBoxSuggestion & { intent: 'why' | 'changed' })[] = [
    { key: 'why', intent: 'why', label: focus ? t('guide.chip.whyFirst', { tier: t(`shell.tier.${focus.tier}`) }) : t('guide.chip.whyNow') },
    ...(decidedCount > 0 ? [{ key: 'changed', intent: 'changed' as const, label: t('guide.chip.changed') }] : []),
  ];
  const send = (text: string) => {
    const chip = chips.find((c) => c.label === text);
    ask(text, chip?.intent ?? classifyQuestion(text, { why: words(t('guide.keywords.why')), changed: words(t('guide.keywords.changed')) }));
  };

  // Past messages keep their options only where one is still useful: the latest, and an undo while it can still be used.
  const optionsOf = (entryTurn: GuideTurn, latest: boolean): GuideOption[] =>
    latest
      ? entryTurn.options.filter((o) => o.action.type !== 'undo' || (!state.signedOff && o.action.decisionIds.some((id) => id in state.decisions)))
      : [];

  return (
    <div className="ds-guide">
      <header className="ds-guide__header">
        <h2 className="ds-guide__name">{t('guide.name')}</h2>
        <Button hierarchy="link-gray" size="sm" onClick={onClose}>
          {t('shell.panel.close')}
        </Button>
      </header>
      <p className="ds-guide__trust">{t('guide.trust')}</p>

      <div className="ds-guide__cards">
        <FigureCard label={t('guide.card.open')} count={counts.total} context={t('guide.card.open.context', { groups: openGroupCount })} />
        <FigureCard label={t('guide.card.decided')} count={decidedCount} context={t('guide.card.decided.context')} />
        <FigureCard
          className="ds-guide__card--wide"
          label={t('guide.card.receivables')}
          cents={receivables.cents}
          currency={receivables.currency}
          locale={profile.locale}
          context={t('guide.card.receivables.context')}
          onOpen={() => openLineage(OPEN_RECEIVABLES_TARGET)}
        />
      </div>

      <div className="ds-guide__conversation" role="log" aria-label={t('guide.conversation.label')} aria-relevant="additions">
        {session.log.map((entry, index) => {
          const latest = index === session.log.length - 1;
          if (entry.kind === 'you') {
            return (
              <p key={entry.id} className="ds-guide__you">
                <span className="ds-guide__you-label">{t('guide.you')}: </span>
                {entry.text}
              </p>
            );
          }
          return (
            <TurnView
              key={entry.id}
              ref={latest ? lastRef : undefined}
              turn={entry.turn}
              t={t}
              locale={profile.locale}
              past
              options={optionsOf(entry.turn, latest)}
              onOption={perform}
              onOpenLineage={openLineage}
            />
          );
        })}
        <TurnView key={turn.id} ref={liveRef} turn={turn} t={t} locale={profile.locale} onOption={perform} onOpenLineage={openLineage} />
        <div ref={endRef} />
      </div>

      <div className="ds-guide__ask">
        <AskBox
          label={t('guide.ask.label')}
          placeholder={t('guide.ask.placeholder')}
          sendLabel={t('guide.ask.send')}
          onSend={send}
          suggestions={chips}
          suggestionsLabel={t('guide.chips.label')}
          suggestionMode="send"
        />
      </div>
    </div>
  );
}
