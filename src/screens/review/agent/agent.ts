// The review's scripted agent. `open` starts the thread, `commandsOf` says what an action means for the
// app (decide, undo, ask the customer), `respond` composes the next turn from the app's state after
// that, and `typed` answers a typed question from a fixed set. All of them are pure.
import { candidateRecords, checkCountry, checkVatId, partnerOf } from '../../../domain';
import { decidedClusters, titleParams } from '../../decisions/model';
import { briefingNumbers, isBlocked, leftForLater, offerEffect, offersFor, openOf, queue, settledIds, waitingIds } from './plan';
import type { Unit } from './plan';
import type { EvidenceRow } from './build';
import { answeredItem, waitsFor, briefingComponent, briefingComponents, composerStep, decisionOf, effectOf, evidenceRows, groupOf, optionLabel, pickerStep, previewStep, questionCard, stepFor, suggestionFor, titleOf } from './build';
import { classify } from './intents';
import { act, newSurface, stack, textOf, updateComponents, updateDataModel } from './messages';
import { emptyMemory } from './types';
import type { A2uiComponent, A2uiMessage, AgentAction, AgentContext, AppCommand, Memory, Offer, Reply } from './types';

export { emptyMemory };

// ---- plumbing ---------------------------------------------------------------------------------------------------

const surfaceName = (n: number) => `turn${n}`;

interface Draft {
  messages: A2uiMessage[];
  memory: Memory;
  added: string[];
  live: string | null;
  address: Reply['address'];
}

const start = (memory: Memory): Draft => ({ messages: [], memory, added: [], live: null, address: null });
const done = (draft: Draft): Reply => ({ messages: draft.messages, memory: draft.memory, live: draft.live, added: draft.added, address: draft.address });

/** Adds a surface with the next id; returns the id. */
function add(draft: Draft, components: A2uiComponent[], dataModel?: Record<string, unknown>): string {
  const turn = draft.memory.turn + 1;
  const id = surfaceName(turn);
  draft.memory = { ...draft.memory, turn };
  draft.messages.push(...newSurface(id, components, dataModel));
  draft.added.push(id);
  return id;
}

const lead = (ctx: AgentContext, key: string, params?: Record<string, string | number>) => textOf('lead', ctx.say(key, params), 'lead');

// ---- the turns --------------------------------------------------------------------------------------------------

/** The thread starts: with the briefing, or, asked to start at a group, with that group's question. */
export function open(ctx: AgentContext, memory: Memory = emptyMemory()): Reply {
  const draft = start(memory);
  if (ctx.signedOff || !ctx.canDecide) {
    readOnlyTurn(ctx, draft);
    return done(draft);
  }
  const settled = settledIds(ctx);
  const anyOpen = ctx.groups.some((g) => openOf(g, settled).length > 0);
  if (!anyOpen) {
    endTurn(ctx, draft, true);
    return done(draft);
  }
  const focus = memory.focusGroupId === null ? undefined : ctx.groups.find((g) => g.id === memory.focusGroupId);
  if (focus && openOf(focus, settled).length > 0) {
    askNext(ctx, draft, 'review.lead.first');
    return done(draft);
  }
  briefingTurn(ctx, draft);
  return done(draft);
}

function briefingTurn(ctx: AgentContext, draft: Draft): void {
  const returning = Object.keys(ctx.decisions).length > 0;
  draft.live = add(draft, briefingComponents(ctx, returning));
  draft.address = { groupId: null };
}

/** Nothing to answer: the books are signed off, or the role doesn't decide. What was answered is listed, without Undo. */
function readOnlyTurn(ctx: AgentContext, draft: Draft): void {
  const clusters = ctx.groups.flatMap((g) => decidedClusters(g, ctx.decisions));
  const ids = clusters.map((_, i) => `a${i}`);
  const total = clusters.reduce((sum, c) => sum + c.ids.length, 0);
  const components: A2uiComponent[] = [
    stack('root', ['lead', ...(clusters.length > 0 ? ['answered'] : [])]),
    lead(ctx, ctx.signedOff ? 'review.signedOff' : 'review.readOnly'),
    ...(clusters.length > 0 ? [{ id: 'answered', component: 'Fold', label: ctx.say('review.answered.fold', { count: total }), children: ids, open: true }] : []),
    ...clusters.map((c, i) => answeredItem(`a${i}`, c.ids)),
  ];
  draft.live = add(draft, components);
  draft.address = { groupId: null };
}

/** The end of the walk: what is done, what was left for later, and the way to the hand-over. */
function endTurn(ctx: AgentContext, draft: Draft, fresh = false): void {
  const later = leftForLater(ctx, draft.memory);
  const waiting = waitingIds(ctx).length;
  const laterCount = later.reduce((sum, unit) => sum + unit.decisionIds.length, 0);
  const text =
    laterCount > 0
      ? ctx.say('review.end.later', { count: laterCount })
      : waiting > 0
        ? ctx.say('review.end.waiting', { count: waiting })
        : ctx.say(fresh ? 'review.end.allDone' : 'review.end.done');
  const actions =
    laterCount > 0
      ? [
          { label: ctx.say('review.end.resume'), hierarchy: 'cta', onPress: act('resume') },
          { label: ctx.say('review.end.handover'), hierarchy: 'secondary', onPress: act('handover') },
        ]
      : [{ label: ctx.say('review.end.handover'), hierarchy: 'cta', onPress: act('handover') }];
  const clusters = ctx.groups.flatMap((g) => decidedClusters(g, ctx.decisions));
  const total = clusters.reduce((sum, c) => sum + c.ids.length, 0);
  const components: A2uiComponent[] = [
    stack('root', ['lead', 'actions', ...(fresh && clusters.length > 0 ? ['answered'] : [])]),
    textOf('lead', text, 'lead'),
    { id: 'actions', component: 'Actions', actions },
    ...(fresh && clusters.length > 0
      ? [{ id: 'answered', component: 'Fold', label: ctx.say('review.answered.fold', { count: total }), children: clusters.map((_, i) => `a${i}`) }, ...clusters.map((c, i) => answeredItem(`a${i}`, c.ids))]
      : []),
  ];
  draft.live = add(draft, components);
  draft.memory = { ...draft.memory, live: null };
  draft.address = { groupId: null };
}

/** Asks the first question in the queue, or ends the walk. */
function askNext(ctx: AgentContext, draft: Draft, leadKey: string): void {
  const [unit] = queue(ctx, draft.memory);
  if (!unit) {
    endTurn(ctx, draft);
    return;
  }
  // A one-go answer is offered when the thread reaches its group, never before.
  const offer = offersFor(ctx, draft.memory).find((o) => o.groupIds[0] === unit.groupId);
  if (offer) {
    offersTurn(ctx, draft, [offer]);
    return;
  }
  pose(ctx, draft, unit, leadKey);
}

/** One question as a card: a short line from the agent, then the card. */
function pose(ctx: AgentContext, draft: Draft, unit: Unit, leadKey: string): void {
  const surfaceId = surfaceName(draft.memory.turn + 1);
  add(draft, [stack('root', ['lead', 'card']), lead(ctx, leadKey), questionCard(ctx, unit, null)]);
  draft.live = surfaceId;
  draft.address = { groupId: unit.groupId };
  draft.memory = { ...draft.memory, live: { surfaceId, groupId: unit.groupId, decisionIds: unit.decisionIds, batch: unit.batch, position: unit.position, stage: 'card', option: null } };
}

function offersTurn(ctx: AgentContext, draft: Draft, offers: Offer[]): void {
  const components: A2uiComponent[] = [
    stack('root', ['lead', ...offers.map((o) => o.id)]),
    lead(ctx, 'review.offers.lead', { count: offers.length }),
    ...offers.map((offer, index) => {
      const first = decisionOf(ctx, offer.decisionIds[0]);
      return {
        id: offer.id,
        component: 'BatchOffer',
        titles: offer.groupIds.map((id) => titleOf(ctx, id)),
        count: offer.decisionIds.length,
        countLine: ctx.say('review.offer.count', { count: offer.decisionIds.length }),
        answer: optionLabel(ctx, first.id, offer.option),
        source: ctx.say('review.offer.source', { count: offer.decisionIds.length }),
        ...(first.why_suggested ? { why: ctx.say('review.offer.why', { why: first.why_suggested }) } : {}),
        effect: offerEffect(ctx, offer),
        lead: index === 0,
        acceptLabel: ctx.say('review.offer.accept', { count: offer.decisionIds.length }),
        apartLabel: ctx.say('review.offer.apart'),
        onAccept: act('offerAccept', { offerId: offer.id }),
        onApart: act('offerApart', { offerId: offer.id }),
      };
    }),
  ];
  const surfaceId = add(draft, components);
  draft.live = surfaceId;
  draft.address = { groupId: null };
  draft.memory = { ...draft.memory, offers, offersSurface: surfaceId, live: null };
}

// ---- what an action means for the app -----------------------------------------------------------------------------

const stringOf = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const idsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** The changes an action asks of the app, if any. The thread's controller carries them out and then calls `respond`. */
export function commandsOf(ctx: AgentContext, memory: Memory, action: AgentAction): AppCommand[] {
  // A role that doesn't decide, or books that are signed off, change nothing; the app's own actions say no too.
  if (!ctx.canDecide || ctx.signedOff) return action.name === 'handover' ? [{ type: 'handover' }] : [];
  const live = memory.live;
  switch (action.name) {
    case 'answer':
    case 'confirm': {
      if (!live || live.surfaceId !== action.surfaceId) return [];
      const option = stringOf(action.context.option);
      if (!option) return [];
      const first = decisionOf(ctx, live.decisionIds[0]);
      const step = stepFor(ctx, { decisionIds: live.decisionIds }, option);
      // `answer` (a suggestion) is held to the same checks as `confirm`: the thread never stores a value nobody checked.
      if (step.kind === 'composer') {
        if (step.input === 'email') {
          const to = stringOf(action.context.to);
          const subject = stringOf(action.context.subject);
          if (!to || !subject) return [];
          return [{ type: 'askCustomer', decisionIds: live.decisionIds, groupId: live.groupId, draft: { to: to.trim(), subject, body: typeof action.context.body === 'string' ? action.context.body : '' } }];
        }
        const typedValue = stringOf(action.context.value) ?? '';
        const partnerId = partnerOf(ctx.books, first);
        const country = partnerId ? (ctx.books.partnerById.get(partnerId)?.country ?? null) : null;
        const check = step.input === 'vatId' ? checkVatId(typedValue, country) : checkCountry(typedValue);
        return check.valid ? [{ type: 'decide', decisionIds: live.decisionIds, option, groupId: live.groupId, value: check.value }] : [];
      }
      const value = stringOf(action.context.value);
      if (step.kind === 'picker') {
        const fits = candidateRecords(ctx.books, live.decisionIds[0], option).some((candidate) => candidate.recordId === value);
        if (value === undefined || !fits) return [];
      }
      return [{ type: 'decide', decisionIds: live.decisionIds, option, groupId: live.groupId, ...(value !== undefined ? { value } : {}) }];
    }
    case 'offerAccept': {
      const offer = memory.offers.find((o) => o.id === action.context.offerId);
      if (!offer) return [];
      // One answer for every question of the offer; each group keeps its own id in the record.
      // A question that waits for another one still open is never answered by an offer, even if it was open when the offer was made.
      return offer.groupIds
        .map((groupId) => ({
          type: 'decide' as const,
          decisionIds: offer.decisionIds.filter((id) => groupOf(ctx, groupId).decisionIds.includes(id) && !isBlocked(ctx, id)),
          option: offer.option,
          groupId,
        }))
        .filter((command) => command.decisionIds.length > 0);
    }
    case 'undo':
      return [{ type: 'undo', decisionIds: idsOf(action.context.decisionIds) }];
    case 'withdraw':
      return [{ type: 'withdrawAsk', decisionIds: idsOf(action.context.decisionIds) }];
    case 'handover':
      return [{ type: 'handover' }];
    default:
      return [];
  }
}

// ---- the turn after an action -------------------------------------------------------------------------------------------

/** The next turn, composed from the app's state after the action's command was carried out. */
export function respond(ctx: AgentContext, memory: Memory, action: AgentAction): Reply {
  const draft = start(memory);
  const live = memory.live;
  const onLive = live !== null && live.surfaceId === action.surfaceId;
  switch (action.name) {
    case 'start': {
      askNext(ctx, draft, 'review.lead.first');
      break;
    }
    case 'offerAccept':
    case 'offerApart': {
      resolveOffers(ctx, draft, action);
      break;
    }
    case 'answer':
    case 'confirm': {
      if (!onLive) break;
      const ids = live.decisionIds;
      // Nothing was stored (a role that can't decide, a value that didn't pass): the question stays as it is.
      if (!ids.every((id) => id in ctx.decisions || id in ctx.waiting)) {
        draft.live = live.surfaceId;
        break;
      }
      draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['result']), answeredItem('result', ids)]));
      draft.memory = { ...draft.memory, live: null };
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'choose': {
      if (!onLive) break;
      choose(ctx, draft, live, stringOf(action.context.option) ?? '');
      break;
    }
    case 'back': {
      if (!onLive) break;
      const unit = unitOf(live);
      draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['lead', 'card']), lead(ctx, 'review.lead.again'), questionCard(ctx, unit, null)]));
      draft.memory = { ...draft.memory, live: { ...live, stage: 'card', option: null } };
      draft.live = live.surfaceId;
      break;
    }
    case 'skip': {
      if (!onLive) break;
      skip(ctx, draft, live);
      break;
    }
    case 'why':
    case 'whyAnswer': {
      reply(ctx, draft, action.name === 'why' ? 'whyFirst' : 'whySuggestion');
      break;
    }
    case 'undo':
    case 'withdraw': {
      const reposeLead = action.name === 'undo' ? 'review.lead.undone' : 'review.lead.withdrawn';
      draft.messages.push(updateComponents(action.surfaceId, [textOf(action.sourceComponentId ?? 'result', ctx.say(action.name === 'undo' ? 'review.undone' : 'review.withdrawn'), 'muted')]));
      // The question on the table is put aside first: it is asked again where it belongs, so it never shows twice.
      if (live) setAside(ctx, draft, live);
      // The question is open again: it is asked next, where it belongs in the order.
      askNext(ctx, draft, reposeLead);
      break;
    }
    case 'goTo': {
      // A link to the group a question waits on: it comes next, even if it was left for later.
      const groupId = stringOf(action.context.groupId);
      if (groupId === undefined || !ctx.groups.some((g) => g.id === groupId)) break;
      if (live) setAside(ctx, draft, live);
      const ids = groupOf(ctx, groupId).decisionIds;
      draft.memory = { ...draft.memory, focusGroupId: groupId, skipped: draft.memory.skipped.filter((id) => !ids.includes(id)), apart: draft.memory.apart.filter((id) => id !== groupId) };
      askNext(ctx, draft, 'review.lead.first');
      break;
    }
    case 'resume': {
      draft.memory = { ...draft.memory, skipped: [] };
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    default:
      break;
  }
  return done(draft);
}

const unitOf = (live: NonNullable<Memory['live']>): Unit => ({ groupId: live.groupId, decisionIds: live.decisionIds, batch: live.batch, position: live.position });

function choose(ctx: AgentContext, draft: Draft, live: NonNullable<Memory['live']>, option: string): void {
  const unit = unitOf(live);
  const step = stepFor(ctx, unit, option);
  const card = questionCard(ctx, unit, option);
  if (step.kind === 'composer') {
    const { component, data } = composerStep(ctx, unit, option, step.input);
    draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['lead', 'card', 'step']), lead(ctx, 'review.lead.choose'), card, component]), updateDataModel(live.surfaceId, data));
    draft.memory = { ...draft.memory, live: { ...live, stage: 'composer', option } };
  } else if (step.kind === 'picker') {
    draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['lead', 'card', 'step']), lead(ctx, 'review.lead.choose'), card, pickerStep(ctx, unit, option, step.record)]), updateDataModel(live.surfaceId, { pick: '' }));
    draft.memory = { ...draft.memory, live: { ...live, stage: 'picker', option } };
  } else {
    draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['lead', 'card', 'step']), lead(ctx, 'review.lead.choose'), card, previewStep(ctx, unit, option)]));
    draft.memory = { ...draft.memory, live: { ...live, stage: 'preview', option } };
  }
  draft.live = live.surfaceId;
}

/** The question that was on the table is replaced by a muted line, so it isn't left in the thread as a card nobody can answer. */
function setAside(ctx: AgentContext, draft: Draft, live: NonNullable<Memory['live']>): void {
  draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['result']), textOf('result', ctx.say('review.setAside', { title: titleOf(ctx, live.groupId) }), 'muted')]));
  draft.memory = { ...draft.memory, live: null };
}

function skip(ctx: AgentContext, draft: Draft, live: NonNullable<Memory['live']>): void {
  draft.memory = { ...draft.memory, skipped: [...draft.memory.skipped, ...live.decisionIds], live: null };
  draft.messages.push(updateComponents(live.surfaceId, [stack('root', ['result']), textOf('result', ctx.say('review.skipped', { title: titleOf(ctx, live.groupId) }), 'muted')]));
  askNext(ctx, draft, 'review.lead.next');
}

function resolveOffers(ctx: AgentContext, draft: Draft, action: AgentAction): void {
  const surface = draft.memory.offersSurface;
  if (surface === null) return;
  const pending = draft.memory.offers;
  const targets = pending.filter((o) => o.id === action.context.offerId);
  const updates: A2uiComponent[] = [];
  for (const offer of targets) {
    if (action.name === 'offerAccept') {
      if (!offer.decisionIds.every((id) => id in ctx.decisions)) continue;
      updates.push(answeredItem(offer.id, offer.decisionIds));
    } else {
      draft.memory = { ...draft.memory, apart: [...draft.memory.apart, ...offer.groupIds], declined: [...draft.memory.declined, ...offer.groupIds] };
      updates.push(textOf(offer.id, ctx.say('review.offer.walk', { title: offer.groupIds.map((id) => titleOf(ctx, id)).join(', ') }), 'muted'));
    }
  }
  if (updates.length > 0) draft.messages.push(updateComponents(surface, updates));
  const handled = targets.filter((o) => action.name !== 'offerAccept' || o.decisionIds.every((id) => id in ctx.decisions));
  const left = pending.filter((o) => !handled.includes(o));
  draft.memory = { ...draft.memory, offers: left };
  if (left.length === 0) {
    draft.memory = { ...draft.memory, offersSurface: null };
    askNext(ctx, draft, 'review.lead.next');
  } else {
    draft.live = surface;
  }
}

// ---- typed questions -------------------------------------------------------------------------------------------------------

/** What the thread is about right now: the question on the table, else the first one in the queue. */
function focusUnit(ctx: AgentContext, memory: Memory): Unit | undefined {
  if (memory.live) return unitOf(memory.live);
  return queue(ctx, memory)[0];
}

/**
 * Answers a typed question from the data. Only a fixed set is understood; anything else gets a line that
 * says what can be asked. Skipping is the same as the button.
 */
export function typed(ctx: AgentContext, memory: Memory, text: string): Reply {
  const draft = start(memory);
  const intent = classify(ctx, text);
  if (intent === null) {
    reply(ctx, draft, null);
  } else if (intent === 'skip') {
    const live = memory.live;
    if (live) skip(ctx, draft, live);
    else reply(ctx, draft, 'skip');
  } else {
    reply(ctx, draft, intent);
  }
  return done(draft);
}

/** The agent's answer to a question, as its own turn, followed by the question again when one is waiting. */
function reply(ctx: AgentContext, draft: Draft, intent: 'whyFirst' | 'whySuggestion' | 'changes' | 'skip' | 'left' | null): void {
  const { say } = ctx;
  const unit = focusUnit(ctx, draft.memory);
  const components: A2uiComponent[] = [];
  const children: string[] = [];
  const put = (component: A2uiComponent) => {
    children.push(component.id);
    components.push(component);
  };

  if (intent === null) {
    put(textOf('t', say('review.reply.fallback'), 'body'));
    put({ id: 'list', component: 'EvidenceList', rows: ['whyFirst', 'whySuggestion', 'changes', 'skip', 'left'].map((key) => ({ label: say(`review.ask.${key}`) })) });
  } else if (intent === 'left') {
    put(textOf('t', say('review.reply.left'), 'body'));
    const numbers = briefingNumbers(ctx);
    const later = leftForLater(ctx, draft.memory).reduce((sum, u) => sum + u.decisionIds.length, 0);
    put(briefingComponent(ctx, false));
    if (later > 0) put(textOf('later', say('review.reply.later', { count: later }), 'muted'));
    if (numbers.questions === 0) put(textOf('none', say('review.reply.nothingLeft'), 'muted'));
  } else if (!unit) {
    put(textOf('t', say('review.reply.nothing'), 'body'));
  } else if (intent === 'whyFirst') {
    const group = groupOf(ctx, unit.groupId);
    const question = group.questions.find((q) => q.decisionId === unit.decisionIds[0])!;
    put(textOf('t', say(group.whyKey, titleParamsOf(ctx, unit.groupId)), 'body'));
    // What it waits on is worked out from what is open now, in words: once the other question is answered, the line is gone.
    const waits = waitsFor(ctx, { groupId: unit.groupId, decisionIds: [unit.decisionIds[0]] });
    const rows: EvidenceRow[] = [
      ...(waits.length > 0 ? [{ label: say('review.why.reason'), text: say('urgency.reason.waitingOn', { ids: waits.map((g) => titleOf(ctx, g.id)).join(', ') }) }] : []),
      ...question.reasons.filter((r) => r.key !== 'urgency.reason.moneyAtRisk' && r.key !== 'urgency.reason.waitingOn').map((r) => ({ label: say('review.why.reason'), text: say(r.key, r.params) })),
    ];
    if (question.moneyAtRisk && question.moneyAtRisk.cents > 0) {
      rows.push({ label: say('review.briefing.atRisk'), amount: { cents: question.moneyAtRisk.cents, currency: question.moneyAtRisk.currency, label: say('review.briefing.atRisk') } });
    } else if (question.moneyReasonKey) {
      rows.push({ label: say('review.briefing.atRisk'), text: say(question.moneyReasonKey) });
    }
    put({ id: 'list', component: 'EvidenceList', rows });
  } else if (intent === 'whySuggestion') {
    const suggestion = suggestionFor(ctx, unit);
    if (!suggestion) {
      put(textOf('t', say('guide.suggest.none'), 'body'));
    } else {
      put(textOf('t', say(suggestion.key, suggestion.params as Record<string, string | number>), 'body'));
      // The source sentence already starts with its own label ("Source: …"), so it is a line of its own, not a labelled row.
      put(textOf('source', say(suggestion.source.key, suggestion.source.params as Record<string, string | number>), 'muted'));
      const evidence = evidenceRows(ctx, suggestion);
      if (evidence.length > 0) put({ id: 'list', component: 'EvidenceList', rows: evidence });
    }
  } else if (intent === 'changes') {
    const suggestion = suggestionFor(ctx, unit);
    const option = draft.memory.live?.option ?? suggestion?.option ?? null;
    if (option === null) {
      put(textOf('t', say('review.reply.pick'), 'body'));
    } else {
      put(textOf('t', say('review.reply.changes', { option: optionLabel(ctx, unit.decisionIds[0], option) }), 'body'));
      put({ id: 'effect', component: 'EffectCard', effect: effectOf(ctx, unit.decisionIds, option, draft.memory.live?.option ? undefined : suggestion?.value), title: say('decisions.effect.title') });
    }
  } else {
    put(textOf('t', say('review.reply.nothingToSkip'), 'body'));
  }

  add(draft, [stack('root', children), ...components]);
  // The question that was on the table is asked again below the answer, so the next step is at the bottom.
  const live = draft.memory.live;
  if (live) pose(ctx, draft, unitOf(live), 'review.lead.again');
  else draft.live = null;
}

const titleParamsOf = (ctx: AgentContext, groupId: string) => titleParams(ctx.books, groupOf(ctx, groupId));
