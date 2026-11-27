import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { A2uiSurface } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { MessageProcessor } from '@a2ui/web_core';
import type { ActionPayload } from '@a2ui/web_core';
import { AskBox } from '../../components';
import type { AskBoxSuggestion } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, useNow, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { nextStep, viewOfStep } from '../../app/views';
import { useProfile, useT, wordsLocale } from '../../profile';
import { commandsOf, emptyMemory, open, respond, typed } from './agent/agent';
import { INTENTS } from './agent/intents';
import type { A2uiMessage, AgentAction, AgentContext, AppCommand, Memory, Reply } from './agent/types';
import { ThreadContext } from './catalog/context';
import { reviewCatalog } from './catalog/components';
import { useComposerFocusRequests } from './focus';
import './review.css';

const DECISION_STEP = 3;

type Entry = { kind: 'surface'; id: string } | { kind: 'you'; id: string; text: string };

interface Props {
  /** The group the thread starts at (a deep link), or null for the briefing. */
  startGroupId: string | null;
  /** The address changed to somewhere the thread didn't put it (a click in the sidebar, the back button): start again there. */
  onRestart: (groupId: string | null) => void;
}

/**
 * The review as one conversation (Q15). The scripted agent composes each turn as A2UI v1.0 messages from the
 * review's own catalog; this component hands them to the message processor, shows the surfaces in order, and
 * is the one place where an action from a button becomes a store action (decide, undo, ask the customer,
 * withdraw) before the agent is asked for its next turn.
 */
export function ReviewThread({ startGroupId, onRestart }: Props) {
  const t = useT();
  const profile = useProfile();
  const { books, groups, rules, company } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const clock = useNow();
  const { groupId, go } = useNavigator();

  const editable = permissions.canDecide && state.signedOff === null;
  /** Where the last question leads: the next step of this role's onboarding. */
  const next = nextStep(DECISION_STEP, permissions.view);
  const handoverView = next === null ? 'home' : viewOfStep(next);

  // What the agent reads, from the latest state. The ref lets a handler read what the last render saw.
  const ctx = useMemo<AgentContext>(
    () => ({
      books,
      groups,
      rules,
      decisions: state.decisions,
      waiting: state.waiting,
      canDecide: permissions.canDecide,
      signedOff: state.signedOff !== null,
      canSeeContactDetails: permissions.canSeeContactDetails,
      company,
      locale: profile.locale,
      wordsLocale: wordsLocale(profile),
      now: clock(),
      say: t,
    }),
    [books, groups, rules, state.decisions, state.waiting, state.signedOff, permissions.canDecide, permissions.canSeeContactDetails, company, clock, profile.locale, t],
  );
  const latest = useRef({ ctx, actions, go });
  latest.current = { ctx, actions, go };

  const memory = useRef<Memory>(emptyMemory(startGroupId));
  /** The group the thread last wrote into the address; an address that says something else was changed from outside. */
  const written = useRef<string | null>(startGroupId);
  const pending = useRef<AgentAction | null>(null);
  const [tick, setTick] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [liveSurface, setLiveSurface] = useState<string | null>(null);
  const [focusOn, setFocusOn] = useState<{ surface: string; n: number } | null>(null);
  const counter = useRef(0);

  const onActionRef = useRef<(payload: ActionPayload) => void>(() => undefined);
  const processor = useRef<MessageProcessor<ReactCatalogComponent> | null>(null);
  if (processor.current === null) {
    processor.current = new MessageProcessor<ReactCatalogComponent>([reviewCatalog as never], (payload: ActionPayload) => onActionRef.current(payload));
  }

  /** Hands a reply's messages to the renderer, and moves the thread on. */
  const apply = useCallback((reply: Reply, then?: { focus: boolean }) => {
    if (reply.messages.length > 0) processor.current!.processMessages(reply.messages as A2uiMessage[] as never);
    memory.current = reply.memory;
    if (reply.added.length > 0) setEntries((before) => [...before, ...reply.added.map((id) => ({ kind: 'surface' as const, id }))]);
    if (reply.live !== null) {
      setLiveSurface(reply.live);
      if (then?.focus !== false) setFocusOn({ surface: reply.live, n: (counter.current += 1) });
    }
    if (reply.address && reply.address.groupId !== written.current) {
      written.current = reply.address.groupId;
      latest.current.go('decisions', { groupId: reply.address.groupId, replace: true });
    }
  }, []);

  // The opening turn, once.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    apply(open(latest.current.ctx, memory.current), { focus: false });
  }, [apply]);

  // An address the thread didn't write: someone went to the review from outside, so it starts again there.
  useEffect(() => {
    if (opened.current && groupId !== written.current) onRestart(groupId);
  }, [groupId, onRestart]);

  /** An action from a button: the agent says what it means for the app, the app does it, then the agent answers. */
  onActionRef.current = (payload) => {
    const action: AgentAction = { name: payload.name, surfaceId: payload.surfaceId, sourceComponentId: payload.sourceComponentId, context: payload.context };
    const { ctx: now, actions: store, go: navigate } = latest.current;
    const commands = commandsOf(now, memory.current, action);
    for (const command of commands) carryOut(command, store, () => navigate(handoverView, {}));
    pending.current = action;
    setTick((n) => n + 1);
  };

  // After the render that has the new state in it, the agent's next turn.
  useEffect(() => {
    const action = pending.current;
    if (!action) return;
    pending.current = null;
    apply(respond(latest.current.ctx, memory.current, action));
  }, [tick, apply]);

  const send = (text: string) => {
    setEntries((before) => [...before, { kind: 'you', id: `you${(counter.current += 1)}`, text }]);
    apply(typed(latest.current.ctx, memory.current, text), { focus: false });
  };
  const chips: AskBoxSuggestion[] = INTENTS.map((key) => ({ key, label: t(`review.ask.${key}`) }));

  // Focus: the first control of the turn that was just asked; and "Ask your guide" in the header goes to the composer.
  const turns = useRef(new Map<string, HTMLElement>());
  useEffect(() => {
    if (!focusOn) return;
    let tries = 0;
    const find = () => {
      const turn = turns.current.get(focusOn.surface);
      // The turn's main control: the one marked for it (the suggested answer, the confirm button), a field to type in, the first answer; never the amount's lineage button.
      const control =
        turn?.querySelector<HTMLElement>('[data-autofocus]:not([disabled])') ??
        turn?.querySelector<HTMLElement>('.ds-review__step input:not([disabled]), .ds-review__step textarea:not([disabled]), .ds-review__options button:not([disabled])') ??
        turn?.querySelector<HTMLElement>('button:not([disabled]), input, textarea, select, [href]');
      if (turn && control) {
        control.focus({ preventScroll: true });
        turn.scrollIntoView?.({ block: 'start' });
      } else if (tries++ < 10) {
        window.requestAnimationFrame(find);
      }
    };
    find();
  }, [focusOn]);

  const composer = useRef<HTMLDivElement>(null);
  const requests = useComposerFocusRequests();
  const seen = useRef(requests);
  useEffect(() => {
    if (requests === seen.current) return;
    seen.current = requests;
    composer.current?.querySelector<HTMLElement>('textarea')?.focus();
  }, [requests]);

  const threadState = useMemo(() => ({ liveSurface, editable }), [liveSurface, editable]);

  return (
    <div className="ds-review">
      <ThreadContext.Provider value={threadState}>
        <div className="ds-review__thread" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('review.thread.label')}>
          {entries.map((entry) =>
            entry.kind === 'you' ? (
              <p key={entry.id} className="ds-review__you">
                <span className="ds-review__you-label">{t('review.you')}</span> {entry.text}
              </p>
            ) : (
              <section
                key={entry.id}
                className="ds-review__turn"
                data-surface={entry.id}
                ref={(element) => {
                  if (element) turns.current.set(entry.id, element);
                  else turns.current.delete(entry.id);
                }}
              >
                <SurfaceOf processor={processor.current!} id={entry.id} />
              </section>
            ),
          )}
        </div>
      </ThreadContext.Provider>
      {editable && (
        <div className="ds-review__composer" ref={composer}>
          <AskBox
            label={t('review.ask.label')}
            placeholder={t('review.ask.placeholder')}
            sendLabel={t('review.ask.send')}
            onSend={send}
            suggestions={chips}
            suggestionsLabel={t('review.ask.chips')}
            suggestionMode="send"
          />
        </div>
      )}
    </div>
  );
}

function SurfaceOf({ processor, id }: { processor: MessageProcessor<ReactCatalogComponent>; id: string }) {
  const surface = processor.getSurface(id);
  return surface ? <A2uiSurface surface={surface} /> : null;
}

/** Carries out what the agent asked of the app. */
function carryOut(command: AppCommand, store: ReturnType<typeof useApp>['actions'], handOver: () => void): void {
  switch (command.type) {
    case 'decide':
      store.decide(command.decisionIds, command.option, command.groupId, command.value);
      return;
    case 'undo':
      store.undo(command.decisionIds);
      return;
    case 'askCustomer':
      store.askCustomer(command.decisionIds, command.draft, command.groupId);
      return;
    case 'withdrawAsk':
      store.withdrawAsk(command.decisionIds);
      return;
    case 'handover':
      store.completeStep(DECISION_STEP);
      handOver();
      return;
  }
}
