import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { A2uiSurface } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { MessageProcessor } from '@a2ui/web_core';
import type { ActionPayload } from '@a2ui/web_core';
import { AskBox, Icon } from '../../components';
import type { AskBoxOption } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, useNow, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { nextStep, viewOfStep } from '../../app/views';
import { useProfile, useT, wordsLocale } from '../../profile';
import { answerFor, commandsOf, completionsFor, emptyMemory, open, respond, typed, uploaded } from './agent/agent';
import type { FileRead } from './agent/agent';
import { readUpload } from '../../domain/upload';
import { ANSWERS, CONTEXT } from './agent/dock';
import type { A2uiMessage, AgentAction, AgentContext, AppCommand, ComposerSpec, Memory, Reply } from './agent/types';
import { Figure } from '../decisions/Figure';
import { ThreadContext } from './catalog/context';
import { reviewCatalog } from './catalog/components';
import { useComposerFocusRequests } from './focus';
import { centreInView } from './scroll';
import './review.css';

const DECISION_STEP = 3;

type Entry = { kind: 'surface'; id: string } | { kind: 'you'; id: string; text: string; files?: { name: string; size: number }[] };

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
  const { groupId, go, openPanel } = useNavigator();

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
      savedRules: state.rules.map((r) => ({ description: r.description, label: r.label })),
      mailReplies: state.mail?.scopes.includes('replies') ?? false,
      canDecide: permissions.canDecide,
      signedOff: state.signedOff !== null,
      canSeeContactDetails: permissions.canSeeContactDetails,
      company,
      locale: profile.locale,
      wordsLocale: wordsLocale(profile),
      now: clock(),
      say: t,
    }),
    [books, groups, rules, state.decisions, state.waiting, state.rules, state.mail, state.signedOff, permissions.canDecide, permissions.canSeeContactDetails, company, clock, profile.locale, t],
  );
  const latest = useRef({ ctx, actions, go, openPanel });
  latest.current = { ctx, actions, go, openPanel };

  const memory = useRef<Memory>(emptyMemory(startGroupId));
  /** The group the thread last wrote into the address; an address that says something else was changed from outside. */
  const written = useRef<string | null>(startGroupId);
  const pending = useRef<AgentAction | null>(null);
  const [tick, setTick] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  /** The briefing: shown above the conversation at full width, not as a turn in it. */
  const [overview, setOverview] = useState<string | null>(null);
  const [liveSurface, setLiveSurface] = useState<string | null>(null);
  const liveRef = useRef<string | null>(null);
  liveRef.current = liveSurface;
  const [focusOn, setFocusOn] = useState<{ surface: string | null; target: NonNullable<Reply['focus']>; n: number; quiet?: boolean; polite?: boolean } | null>(null);
  const [glideTo, setGlideTo] = useState<{ surface: string; n: number } | null>(null);
  const [scrollOn, setScrollOn] = useState<{ surface: string; n: number; block: 'start' | 'nearest' } | null>(null);
  const [spec, setSpec] = useState<ComposerSpec>({ placeholder: t('review.ask.placeholder'), typing: null });
  /** What is in the chatbox, so it can suggest matches while a value is awaited. */
  const [draft, setDraft] = useState('');
  const counter = useRef(0);

  const onActionRef = useRef<(payload: ActionPayload) => void>(() => undefined);
  const processor = useRef<MessageProcessor<ReactCatalogComponent> | null>(null);
  if (processor.current === null) {
    processor.current = new MessageProcessor<ReactCatalogComponent>([reviewCatalog as never], (payload: ActionPayload) => onActionRef.current(payload));
  }

  /** Hands a reply's messages to the renderer, and moves the thread on. */
  const apply = useCallback((reply: Reply, then?: { focus?: boolean; polite?: boolean }) => {
    if (reply.messages.length > 0) processor.current!.processMessages(reply.messages as A2uiMessage[] as never);
    memory.current = reply.memory;
    setSpec(reply.composer);
    if (reply.memory.phase === 'briefing' && reply.added.length > 0 && reply.live === reply.added[0]) setOverview(reply.added[0]);
    if (reply.added.length > 0) setEntries((before) => [...before, ...reply.added.map((id) => ({ kind: 'surface' as const, id }))]);
    if (reply.live !== null) setLiveSurface(reply.live);
    // A question asked again: the agent says where the answer is, and the thread goes back to it.
    if (reply.scrollTo !== null) setScrollOn({ surface: reply.scrollTo, n: (counter.current += 1), block: 'start' });
    else if (reply.focus !== null && then?.focus !== false) setFocusOn({ surface: reply.live, target: reply.focus, n: (counter.current += 1), polite: then?.polite });
    // A turn added without a focus of its own (the reply to a chip under the chatbox, an answer shown as a
    // turn) glides to the middle of the screen like a new question (decision 232).
    else if (reply.added.length > 0) setGlideTo({ surface: reply.added[reply.added.length - 1], n: (counter.current += 1) });
    // The answer keeps the focus (decision 232): after a turn that sets none (a reply to a chip, an answer
    // shown as a turn), focus goes back to the suggested answer above the chatbox, or the live card's own
    // control, without scrolling away from what was just said. Not after typing: then the chatbox keeps it.
    if (reply.focus === null && reply.scrollTo === null && then?.focus !== false) {
      if (reply.memory.live) setFocusOn({ surface: null, target: 'dock', n: (counter.current += 1), quiet: true });
      else if ((reply.live ?? liveRef.current) !== null) setFocusOn({ surface: reply.live ?? liveRef.current, target: 'turn', n: (counter.current += 1), quiet: true });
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
    // On opening, the briefing's Start or the question's answer has the focus (decision 232).
    // Polite: it never takes the focus from somewhere else on the page (the sidebar link just clicked).
    apply(open(latest.current.ctx, memory.current), { polite: true });
  }, [apply]);

  // An address the thread didn't write: someone went to the review from outside, so it starts again there.
  useEffect(() => {
    if (opened.current && groupId !== written.current) onRestart(groupId);
  }, [groupId, onRestart]);

  /** What the person said, as a message on the right. */
  const say = useCallback((text: string) => setEntries((before) => [...before, { kind: 'you', id: `you${(counter.current += 1)}`, text }]), []);

  /** An action, from a button or from what was typed: the agent says what it means for the app, the app does it, then the agent answers. */
  const perform = (action: AgentAction) => {
    const { ctx: now, actions: store, go: navigate } = latest.current;
    const commands = commandsOf(now, memory.current, action);
    for (const command of commands) carryOut(command, store, () => navigate(handoverView, {}), latest.current.openPanel);
    pending.current = action;
    setTick((n) => n + 1);
  };

  /** A button: the answer it stands for is said in the thread first. */
  onActionRef.current = (payload) => {
    if (typeof payload.context?.said === 'string') say(payload.context.said);
    perform({ name: payload.name, surfaceId: payload.surfaceId, sourceComponentId: payload.sourceComponentId, context: payload.context });
  };

  // After the render that has the new state in it, the agent's next turn.
  useEffect(() => {
    const action = pending.current;
    if (!action) return;
    pending.current = null;
    apply(respond(latest.current.ctx, memory.current, action));
  }, [tick, apply]);

  /**
   * A file from the paperclip (decisions 173, 177): shown as your message, then read here in the browser. A CSV
   * is read for real; a PDF or a photo gets an example reading, marked Demo, because that reader isn't in this
   * version. Nothing is uploaded. One file at a time: the first is read.
   */
  const attach = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setEntries((before) => [...before, { kind: 'you', id: `you${(counter.current += 1)}`, text: '', files: [{ name: file.name, size: file.size }] }]);
    const name = file.name.toLocaleLowerCase();
    let read: FileRead;
    if (name.endsWith('.csv') || name.endsWith('.json')) {
      const result = readUpload(latest.current.ctx.books, file.name, await textOfFile(file));
      read = { file: file.name, demo: false, kind: result.rows.length === 0 ? 'unknown' : result.kind, rows: result.rows };
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      read = { file: file.name, demo: false, kind: 'sheet', rows: [] };
    } else {
      read = { file: file.name, demo: true, kind: 'invoice', rows: [demoInvoice(file.name, latest.current.ctx.say)] };
    }
    apply(uploaded(latest.current.ctx, memory.current, read, liveRef.current), { focus: false });
  };

  /** What was typed: an answer or a value that fits answers the question; anything else is a question to the agent. */
  const send = (text: string) => {
    say(text);
    const action = answerFor(latest.current.ctx, memory.current, text);
    if (action) perform(action);
    else apply(typed(latest.current.ctx, memory.current, text), { focus: false });
  };

  // The matches for what is typed, while the chatbox waits for a value.
  const matches = useMemo(() => completionsFor(ctx, memory.current, draft), [ctx, draft, spec]);
  const options: AskBoxOption[] = matches.options.map((match) => ({
    key: match.value,
    label: match.label,
    detail: match.detail,
    extra: match.amount ? <Figure cents={match.amount.cents} currency={match.amount.currency} label={match.amount.label} /> : undefined,
  }));
  const pick = (key: string) => {
    const match = matches.options.find((m) => m.value === key);
    if (match) send(match.label);
  };

  // Focus: the suggested answer above the chatbox for a new question, the chatbox when a value is asked for, else the turn's own main control.
  const turns = useRef(new Map<string, HTMLElement>());
  const composer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusOn) return;
    let tries = 0;
    // A newer focus target cancels this one, so an earlier search never steals the focus back.
    let cancelled = false;
    const find = () => {
      if (cancelled) return;
      const turn = focusOn.surface === null ? undefined : turns.current.get(focusOn.surface);
      let control: HTMLElement | null | undefined;
      if (focusOn.target === 'composer') control = composer.current?.querySelector<HTMLElement>('textarea');
      else if (focusOn.target === 'dock') control = composer.current?.querySelector<HTMLElement>('.ds-review__suggestions [data-autofocus]') ?? composer.current?.querySelector<HTMLElement>('.ds-review__suggestions button:not([disabled])');
      else {
        // The turn's main control: the one marked for it (the confirm button), a field to type in, the first button; never the amount's lineage button.
        control =
          turn?.querySelector<HTMLElement>('[data-autofocus]:not([disabled])') ??
          turn?.querySelector<HTMLElement>('.ds-review__step input:not([disabled]), .ds-review__step textarea:not([disabled])') ??
          turn?.querySelector<HTMLElement>('button:not([disabled]), input, textarea, select, [href]');
      }
      const ready = control && (focusOn.target !== 'turn' || turn) && (focusOn.surface === null || turn);
      // A polite focus moves only when nothing has the focus, or it is already in the review (decision 245).
      const active = document.activeElement;
      if (ready && focusOn.polite && active && active !== document.body && !root.current?.contains(active)) return;
      if (ready) {
        control!.focus({ preventScroll: true });
        // The new question to the middle of the screen, with a short ease-out glide (decision 185).
        if (turn && !focusOn.quiet) centreInView(turn, composer.current, spacer.current);
      } else if (tries++ < 10) {
        window.requestAnimationFrame(find);
      }
    };
    find();
    return () => {
      cancelled = true;
    };
  }, [focusOn]);

  useEffect(() => {
    if (scrollOn) turns.current.get(scrollOn.surface)?.scrollIntoView?.({ block: scrollOn.block });
  }, [scrollOn]);

  // The newest turn to the middle, once it is on the page (decision 232).
  useEffect(() => {
    if (!glideTo) return;
    let tries = 0;
    const find = () => {
      const turn = turns.current.get(glideTo.surface);
      if (turn) centreInView(turn, composer.current, spacer.current);
      else if (tries++ < 10) window.requestAnimationFrame(find);
    };
    find();
  }, [glideTo]);

  const root = useRef<HTMLDivElement>(null);
  /** Room under the last turn, so a new question can come to the middle of the screen. */
  const spacer = useRef<HTMLDivElement>(null);

  const requests = useComposerFocusRequests();
  const seen = useRef(requests);
  useEffect(() => {
    if (requests === seen.current) return;
    seen.current = requests;
    composer.current?.querySelector<HTMLElement>('textarea')?.focus();
  }, [requests]);

  const threadState = useMemo(() => ({ liveSurface, editable }), [liveSurface, editable]);

  return (
    <div className="ds-review" ref={root}>
      <ThreadContext.Provider value={threadState}>
        {overview !== null && (
          <section
            className="ds-review__overview"
            data-surface={overview}
            ref={(element) => {
              if (element) turns.current.set(overview, element);
              else turns.current.delete(overview);
            }}
          >
            <SurfaceOf processor={processor.current!} id={overview} />
          </section>
        )}
        <div className="ds-review__thread" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('review.thread.label')}>
          {entries.filter((entry) => entry.id !== overview).map((entry) =>
            entry.kind === 'you' ? (
              <p key={entry.id} className="ds-review__you">
                <span className="ds-review__you-label">{t('review.you')}</span> {entry.text}
                {entry.files?.map((file) => (
                  <span key={file.name} className="ds-review__file">
                    <Icon name="paperclip" size={14} />
                    <span className="ds-review__file-name">{file.name}</span>
                    <span className="ds-review__file-size">{sizeOf(file.size)}</span>
                  </span>
                ))}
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
        <div className="ds-review__spacer" ref={spacer} aria-hidden="true" />
      {editable && (
        <div className="ds-review__composer" ref={composer}>
          <SurfaceOf processor={processor.current!} id={ANSWERS} />
          <AskBox
            label={t('review.ask.label')}
            placeholder={spec.placeholder}
            sendLabel={t('review.ask.send')}
            onSend={send}
            onChange={setDraft}
            autoSuggest={options}
            autoSuggestLabel={t('review.suggest.label')}
            onPick={pick}
            hint={matches.hint}
            onAttach={attach}
            attachLabel={t('review.attach.label')}
            accept="application/pdf,image/*,.csv,.json,application/json,.xlsx"
          />
          <SurfaceOf processor={processor.current!} id={CONTEXT} />
        </div>
      )}
      </ThreadContext.Provider>
    </div>
  );
}

/**
 * The example reading of a PDF or a photo (decision 177): an invoice from a made-up supplier, every field
 * marked Demo where it shows. The invoice number comes from the file's name, so two files are two records.
 */
function demoInvoice(fileName: string, say: AgentContext['say']): FileRead['rows'][number] {
  const number = fileName.replace(/\.[^.]+$/, '');
  return {
    name: number,
    known: false,
    fields: {
      [say('upload.field.supplier')]: say('upload.demo.supplier'),
      [say('upload.field.date')]: say('upload.demo.date'),
      [say('upload.field.amount')]: say('upload.demo.amount'),
      [say('upload.field.vat')]: say('upload.demo.vat'),
    },
  };
}

/** A file's text, read here in the browser. */
const textOfFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

/** A file size in words: KB below a megabyte, MB above. */
const sizeOf = (bytes: number): string => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`); // check-allow: a file size, not money

function SurfaceOf({ processor, id }: { processor: MessageProcessor<ReactCatalogComponent>; id: string }) {
  const surface = processor.getSurface(id);
  return surface ? <A2uiSurface surface={surface} /> : null;
}

/** Carries out what the agent asked of the app. */
function carryOut(command: AppCommand, store: ReturnType<typeof useApp>['actions'], handOver: () => void, openPanel: ReturnType<typeof useNavigator>['openPanel']): void {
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
    case 'openRecord':
      openPanel({ type: 'lineage', target: command.target });
      return;
    case 'addRecords':
      store.addRecords(command.records);
      return;
    case 'saveRule':
      store.saveRule({ kind: command.rule.kind, description: command.rule.description, option: command.rule.option, label: command.rule.label });
      return;
  }
}
