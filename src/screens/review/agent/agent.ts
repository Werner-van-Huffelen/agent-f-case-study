// The review's scripted agent. `open` starts the thread, `commandsOf` says what an action means for the
// app (decide, undo, ask the customer), `respond` composes the next turn from the app's state after
// that, and `typed` answers a typed question from a fixed set. All of them are pure.
import { candidateRecords, checkCountry, checkVatId, partnerOf } from '../../../domain';
import { LABEL_COLOR, decidedClusters } from '../../decisions/model';
import { uploadDetail } from '../../../domain/upload';
import { briefingNumbers, isBlocked, leftForLater, offerEffect, offersFor, openOf, queue, settledIds, waitingIds } from './plan';
import type { Unit } from './plan';
import { questionOf, answeredItem, briefingComponent, briefingComponents, composerStep, decisionOf, effectOf, evidenceRows, groupOf, inputKind, optionLabel, previewStep, questionCard, stepFor, suggestionFor, titleOf } from './build';
import { ANSWERS, CONTEXT, answersDock, chipsFor, completionsFor, composerOf, contextDock, unitOf, valueFor } from './dock';
import { classify } from './intents';
import type { Intent } from './intents';
import { act, createSurface, newSurface, stack, textOf, updateComponents } from './messages';
import { answerName, explainChanges, explainNoSuggestion, explainWhyAnswer, explainWhyFirst } from './explain';
import type { Answer } from './explain';
import { emptyMemory } from './types';
import type { A2uiComponent, A2uiMessage, AgentAction, AgentContext, AppCommand, Explained, LiveQuestion, Memory, Offer, PendingUpload, Reply } from './types';
import type { Suggestion } from '../../../domain';

export { emptyMemory };
export { answerFor, completionsFor } from './dock';

// ---- plumbing ---------------------------------------------------------------------------------------------------

const surfaceName = (n: number) => `turn${n}`;

interface Draft {
  messages: A2uiMessage[];
  memory: Memory;
  added: string[];
  live: string | null;
  focus: Reply['focus'];
  address: Reply['address'];
  scrollTo: string | null;
}

const start = (memory: Memory): Draft => ({ messages: [], memory, added: [], live: null, focus: null, address: null, scrollTo: null });

/** The reply: the turns, and the answers and the questions around the chatbox as they are now. */
const done = (ctx: AgentContext, draft: Draft): Reply => ({
  messages: [...draft.messages, updateComponents(ANSWERS, answersDock(ctx, draft.memory)), updateComponents(CONTEXT, contextDock(ctx, draft.memory))],
  memory: draft.memory,
  live: draft.live,
  focus: draft.focus,
  composer: composerOf(ctx, draft.memory),
  added: draft.added,
  scrollTo: draft.scrollTo,
  address: draft.address,
});

/** Adds a surface with the next id; returns the id. */
function add(draft: Draft, components: A2uiComponent[], dataModel?: Record<string, unknown>): string {
  const turn = draft.memory.turn + 1;
  const id = surfaceName(turn);
  // Any turn of its own ends a run of the same question asked again: what was said before is no longer the last thing said.
  draft.memory = { ...draft.memory, turn, told: null };
  draft.messages.push(...newSurface(id, components, dataModel));
  draft.added.push(id);
  return id;
}

const lead = (ctx: AgentContext, key: string, params?: Record<string, string | number>) => textOf('lead', ctx.say(key, params), 'lead');

// ---- the turns --------------------------------------------------------------------------------------------------

/** The thread starts: with the briefing, or, asked to start at a group, with that group's question. */
export function open(ctx: AgentContext, memory: Memory = emptyMemory()): Reply {
  const draft = start(memory);
  // The answers above the chatbox and the questions under it are two surfaces of their own, rewritten every turn.
  draft.messages.push(createSurface(ANSWERS), createSurface(CONTEXT));
  if (ctx.signedOff || !ctx.canDecide) {
    readOnlyTurn(ctx, draft);
    return done(ctx, draft);
  }
  const settled = settledIds(ctx);
  // Opened at a question that waits for the customer's reply (a link from hand-over or Your changes): it is
  // left open, so the thread shows it with the way to take the e-mail back and answer it here (decision 193).
  const asked = memory.focusGroupId === null ? undefined : ctx.groups.find((g) => g.id === memory.focusGroupId);
  const waitingHere = asked ? asked.decisionIds.filter((id) => id in ctx.waiting && !(id in ctx.decisions)) : [];
  if (asked && waitingHere.length > 0 && openOf(asked, settled).length === 0) {
    waitingTurn(ctx, draft, asked.id, waitingHere);
    return done(ctx, draft);
  }
  const anyOpen = ctx.groups.some((g) => openOf(g, settled).length > 0);
  if (!anyOpen) {
    endTurn(ctx, draft, true);
    return done(ctx, draft);
  }
  const focus = memory.focusGroupId === null ? undefined : ctx.groups.find((g) => g.id === memory.focusGroupId);
  if (focus && openOf(focus, settled).length > 0) {
    askNext(ctx, draft, 'review.lead.first');
    return done(ctx, draft);
  }
  briefingTurn(ctx, draft);
  return done(ctx, draft);
}

/** A question left open because the customer was asked (decisions 193, 195): a card with what was sent, Withdraw to answer it here, or keep waiting. */
function waitingTurn(ctx: AgentContext, draft: Draft, groupId: string, decisionIds: string[]): void {
  const partnerId = partnerOf(ctx.books, decisionOf(ctx, decisionIds[0]));
  const partner = (partnerId && ctx.books.partnerById.get(partnerId)?.name) || ctx.say('review.waiting.customer');
  const group = groupOf(ctx, groupId);
  const question = group.questions.find((q) => q.decisionId === decisionIds[0]);
  const label = question?.label ?? 'next';
  draft.live = add(draft, [
    stack('root', ['lead', 'card']),
    lead(ctx, ctx.mailReplies ? 'review.waiting.lead.mail' : 'review.waiting.lead', { partner }),
    {
      id: 'card',
      component: 'WaitingCard',
      urgency: { key: label, label: ctx.say(`urgency.label.${label}`), tone: LABEL_COLOR[label] },
      category: ctx.say(`shell.tier.${group.tier}`),
      tier: group.tier,
      status: ctx.say('review.waiting.status'),
      title: questionOf(ctx, groupId, 1),
      decisionId: decisionIds[0],
      answerLabel: ctx.say('review.waiting.answer'),
      withdrawLabel: ctx.say('review.waiting.withdraw'),
      keepLabel: ctx.say('review.waiting.keep'),
      onAnswer: act('answerWaiting', { decisionIds, groupId, said: ctx.say('review.waiting.answer') }),
      onWithdraw: act('withdraw', { decisionIds, said: ctx.say('review.waiting.withdraw') }),
      onKeep: act('keepWaiting', { said: ctx.say('review.waiting.keep') }),
    },
  ]);
  draft.focus = 'turn';
  draft.address = { groupId };
  draft.memory = { ...draft.memory, phase: 'briefing', live: null, focusGroupId: groupId };
}

function briefingTurn(ctx: AgentContext, draft: Draft): void {
  const returning = Object.keys(ctx.decisions).length > 0;
  draft.live = add(draft, briefingComponents(ctx, returning));
  draft.focus = 'turn';
  draft.memory = { ...draft.memory, phase: 'briefing' };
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
  draft.focus = 'turn';
  draft.memory = { ...draft.memory, phase: 'end' };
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
  // Nothing left, nothing waiting: the migration is complete, and the thread celebrates it (decision 204).
  if (laterCount === 0 && waiting === 0) {
    const nf = new Intl.NumberFormat(ctx.locale);
    const { books } = ctx;
    const records = books.invoices.length + books.partners.length + books.bankTransactions.length + books.accounts.length;
    const rules = (ctx.savedRules ?? []).length;
    draft.live = add(draft, [
      stack('root', ['party', ...(fresh && clusters.length > 0 ? ['answered'] : [])]),
      {
        id: 'party',
        component: 'Celebration',
        eyebrow: ctx.say('review.celebrate.eyebrow'),
        title: ctx.say('review.celebrate.title'),
        lead: ctx.say(books.summary.balance_check.balanced ? 'review.celebrate.lead' : 'review.celebrate.lead.unbalanced'),
        stats: [
          { value: nf.format(total), label: ctx.say('review.celebrate.answered') },
          { value: nf.format(records), label: ctx.say('review.celebrate.records') },
          { value: nf.format(rules), label: ctx.say(rules === 1 ? 'review.celebrate.rules.one' : 'review.celebrate.rules') },
        ],
        handoverLabel: ctx.say('review.end.handover'),
        onHandover: act('handover'),
      },
      ...(fresh && clusters.length > 0
        ? [{ id: 'answered', component: 'Fold', label: ctx.say('review.answered.fold', { count: total }), children: clusters.map((_, i) => `a${i}`) }, ...clusters.map((c, i) => answeredItem(`a${i}`, c.ids))]
        : []),
    ]);
    draft.focus = 'turn';
    draft.memory = { ...draft.memory, live: null, phase: 'end' };
    draft.address = { groupId: null };
    return;
  }
  const components: A2uiComponent[] = [
    stack('root', ['lead', 'actions', ...(fresh && clusters.length > 0 ? ['answered'] : [])]),
    textOf('lead', text, 'lead'),
    { id: 'actions', component: 'Actions', actions },
    ...(fresh && clusters.length > 0
      ? [{ id: 'answered', component: 'Fold', label: ctx.say('review.answered.fold', { count: total }), children: clusters.map((_, i) => `a${i}`) }, ...clusters.map((c, i) => answeredItem(`a${i}`, c.ids))]
      : []),
  ];
  draft.live = add(draft, components);
  draft.focus = 'turn';
  draft.memory = { ...draft.memory, live: null, phase: 'end' };
  draft.address = { groupId: null };
}

/** Asks the first question in the queue, or ends the walk. */
function askNext(ctx: AgentContext, draft: Draft, leadKey: string): void {
  const [unit] = queue(ctx, draft.memory);
  if (!unit) {
    endTurn(ctx, draft);
    return;
  }
  // Payments the engine couldn't place are matched side by side, payments in first, then refunds (decision 166).
  const type = groupOf(ctx, unit.groupId).decisionType;
  // Opened at that very question (a link from "What is left?"), it is asked on its own.
  if ((type === 'unmatched_receipt' || type === 'unexplained_refund') && draft.memory.focusGroupId !== unit.groupId) {
    const pending = queue(ctx, draft.memory);
    const receiptsOpen = pending.some((u) => groupOf(ctx, u.groupId).decisionType === 'unmatched_receipt');
    matchingTurn(ctx, draft, receiptsOpen ? 'receipts' : 'refunds');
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

/** The payments of one kind, matched side by side in the conversation; "Continue the review" settles it. */
function matchingTurn(ctx: AgentContext, draft: Draft, kind: 'receipts' | 'refunds'): void {
  const type = kind === 'receipts' ? 'unmatched_receipt' : 'unexplained_refund';
  const count = queue(ctx, draft.memory).filter((u) => groupOf(ctx, u.groupId).decisionType === type).reduce((n, u) => n + u.decisionIds.length, 0);
  const surfaceId = add(draft, [
    stack('root', ['lead', 'why', 'match']),
    lead(ctx, `review.match.lead.${kind}`, { count }),
    textOf('why', ctx.say(`review.match.why.${kind}`), 'muted'),
    { id: 'match', component: 'Matching', kind, onDone: act('matchDone', { kind }) },
  ]);
  draft.live = surfaceId;
  draft.focus = 'turn';
  draft.address = { groupId: null };
  draft.memory = { ...draft.memory, phase: 'matching', live: null, matching: kind };
}

/** After a whole set was answered at once: offer to remember it as a rule for the next imports. */
function learnTurn(ctx: AgentContext, draft: Draft, learning: NonNullable<Memory['learning']>): void {
  const surfaceId = add(draft, [
    stack('root', ['rule']),
    {
      id: 'rule',
      component: 'LearnRule',
      title: ctx.say('review.learn.title'),
      rule: ctx.say('review.learn.rule', { description: learning.description, account: learning.account }),
      note: ctx.say('review.learn.note'),
      yes: ctx.say('review.learn.yes'),
      no: ctx.say('review.learn.no'),
      onYes: act('learnYes', { said: ctx.say('review.learn.yes') }),
      onNo: act('learnNo', { said: ctx.say('review.learn.no') }),
    },
  ]);
  draft.live = surfaceId;
  draft.focus = 'turn';
  draft.address = { groupId: null };
  draft.memory = { ...draft.memory, phase: 'learn', live: null, learning };
}

/** One question as a card: a short line from the agent, then the card. The answers are above the chatbox. */
function pose(ctx: AgentContext, draft: Draft, unit: Unit, leadKey: string): void {
  const surfaceId = surfaceName(draft.memory.turn + 1);
  // A set like one the person made a rule for: say so, and that the same approach fits (decision 166).
  const group = groupOf(ctx, unit.groupId);
  const description = String(group.params.description ?? '');
  const known = [...draft.memory.rules.map((r) => ({ description: r.description, account: r.account })), ...(ctx.savedRules ?? []).map((r) => ({ description: r.description, account: r.label }))];
  const like = unit.batch && group.decisionType === 'uncertain_classification' ? known.find((r) => r.description !== description) : undefined;
  const opening = like ? textOf('lead', ctx.say('review.learn.similar', { previous: like.description, account: like.account }), 'lead') : lead(ctx, leadKey);
  add(draft, [stack('root', ['lead', 'card']), opening, questionCard(ctx, unit)]);
  draft.live = surfaceId;
  draft.focus = 'dock';
  draft.address = { groupId: unit.groupId };
  draft.memory = {
    ...draft.memory,
    phase: 'ask',
    live: { surfaceId, card: surfaceId, groupId: unit.groupId, decisionIds: unit.decisionIds, batch: unit.batch, position: unit.position, stage: 'card', option: null, value: null },
  };
}

function offersTurn(ctx: AgentContext, draft: Draft, offers: Offer[]): void {
  const components: A2uiComponent[] = [
    stack('root', ['lead', ...offers.map((o) => o.id)]),
    lead(ctx, offers.length === 1 ? 'review.offers.lead.one' : 'review.offers.lead', { count: offers.length }),
    ...offers.map((offer, index) => {
      const first = decisionOf(ctx, offer.decisionIds[0]);
      const count = offer.decisionIds.length;
      const groups = offer.groupIds.map((id) => groupOf(ctx, id));
      // The set's tags, as on every question card: its most urgent label and its category.
      const labels = groups.flatMap((g) => g.questions.filter((q) => offer.decisionIds.includes(q.decisionId)).map((q) => q.label));
      const label = (['doNow', 'next', 'canWait'] as const).find((l) => labels.includes(l)) ?? 'canWait';
      return {
        id: offer.id,
        component: 'BatchOffer',
        titles: offer.groupIds.map((id) => titleOf(ctx, id)),
        count,
        question: ctx.say(`review.offer.question.${first.type}`, { count }),
        urgency: { key: label, label: ctx.say(`urgency.label.${label}`), tone: LABEL_COLOR[label] },
        category: ctx.say(`shell.tier.${groups[0].tier}`),
        tier: groups[0].tier,
        size: ctx.say(`review.offer.size.${first.type}`, { count }),
        suggested: ctx.say('review.offer.suggested'),
        answer: optionLabel(ctx, first.id, offer.option),
        effect: offerEffect(ctx, offer),
        lead: index === 0,
      };
    }),
  ];
  const surfaceId = add(draft, components);
  draft.live = surfaceId;
  draft.focus = 'dock';
  draft.address = { groupId: null };
  draft.memory = { ...draft.memory, offers, offersSurface: surfaceId, live: null, phase: 'offers' };
}

// ---- what an action means for the app -----------------------------------------------------------------------------

const stringOf = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const idsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** The changes an action asks of the app, if any. The thread's controller carries them out and then calls `respond`. */
export function commandsOf(ctx: AgentContext, memory: Memory, action: AgentAction): AppCommand[] {
  // "Show the records" opens the first record of the question beside the conversation, for anyone (decision 166).
  const recordsAsked = action.name === 'records' || (action.name === 'ask' && action.context.intent === 'records');
  if (recordsAsked) {
    const given = idsOf(action.context.decisionIds);
    const ids = given.length > 0 ? given : (memory.live?.decisionIds ?? []);
    // A card that answers several questions at once opens all their records as one list (decision 188).
    if (ids.length > 1) {
      const refs = ids.flatMap((id) => ctx.books.decisionById.get(id)?.references ?? []);
      const invoiceIds = [...new Set(refs.flatMap((r) => (r.invoice ? [r.invoice] : [])))];
      const transactionIds = [...new Set(refs.flatMap((r) => (r.transaction ? [r.transaction] : [])))];
      if (invoiceIds.length + transactionIds.length > 1) {
        return [{ type: 'openRecord', target: { kind: 'selection', id: `records:${ids[0]}:${ids.length}`, title: ctx.say('review.records.title', { count: invoiceIds.length + transactionIds.length }), screen: 'records', filter: { ...(invoiceIds.length > 0 ? { invoiceIds } : {}), ...(transactionIds.length > 0 ? { transactionIds } : {}) } } }];
      }
    }
    const decision = ids.length > 0 ? ctx.books.decisionById.get(ids[0]) : undefined;
    const ref = decision?.references[0];
    if (ref?.transaction) return [{ type: 'openRecord', target: { kind: 'transaction', id: ref.transaction } }];
    if (ref?.invoice) return [{ type: 'openRecord', target: { kind: 'invoice', id: ref.invoice } }];
    if (ref?.partner) return [{ type: 'openRecord', target: { kind: 'partner', id: ref.partner } }];
    return [];
  }
  // A role that doesn't decide, or books that are signed off, change nothing; the app's own actions say no too.
  if (!ctx.canDecide || ctx.signedOff) return action.name === 'handover' ? [{ type: 'handover' }] : [];
  if (action.name === 'learnYes' && memory.learning) {
    return [{ type: 'saveRule', rule: { kind: 'classification', description: memory.learning.description, option: memory.learning.option, label: memory.learning.account } }];
  }
  if (action.name === 'uploadAdd' && memory.upload) {
    const kind = (stringOf(action.context.kind) as PendingUpload['kind'] | undefined) ?? memory.upload.kind;
    if (!kind) return [];
    const { file, demo } = memory.upload;
    return [{ type: 'addRecords', records: memory.upload.rows.map((r) => ({ kind, name: r.name, file, demo, fields: r.fields })) }];
  }
  const live = memory.live;
  switch (action.name) {
    case 'answer':
    case 'confirm': {
      if (!live) return [];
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
      if (!live) break;
      const ids = live.decisionIds;
      // Nothing was stored (a role that can't decide, a value that didn't pass): the question stays as it is.
      if (!ids.every((id) => id in ctx.decisions || id in ctx.waiting)) {
        draft.live = live.surfaceId;
        break;
      }
      answered(ctx, draft, live);
      draft.memory = { ...draft.memory, live: null };
      // A whole set of uncertain bookings answered at once can become a rule (decision 166).
      const group = groupOf(ctx, live.groupId);
      const record = ctx.decisions[ids[0]];
      if (live.batch && ids.length > 1 && group.decisionType === 'uncertain_classification' && record) {
        const description = String(group.params.description ?? '');
        learnTurn(ctx, draft, { groupId: group.id, option: record.option, description, account: optionLabel(ctx, ids[0], record.option) });
        break;
      }
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'matchDone': {
      // What wasn't placed waits for later, so the conversation doesn't ask it again one by one.
      const kind = draft.memory.matching ?? (stringOf(action.context.kind) as 'receipts' | 'refunds' | undefined);
      const type = kind === 'receipts' ? 'unmatched_receipt' : 'unexplained_refund';
      const rest = queue(ctx, draft.memory).filter((u) => groupOf(ctx, u.groupId).decisionType === type).flatMap((u) => u.decisionIds);
      draft.memory = { ...draft.memory, matching: null, skipped: [...draft.memory.skipped, ...rest] };
      if (rest.length > 0) add(draft, [stack('root', ['t']), textOf('t', ctx.say('review.match.later', { count: rest.length }), 'muted')]);
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'uploadAdd':
    case 'uploadSkip': {
      resolveUpload(ctx, draft, action);
      break;
    }
    case 'learnYes':
    case 'learnNo': {
      const learning = draft.memory.learning;
      if (learning && action.name === 'learnYes') {
        draft.memory = { ...draft.memory, rules: [...draft.memory.rules, { groupId: learning.groupId, description: learning.description, account: learning.account }] };
        add(draft, [stack('root', ['t']), textOf('t', ctx.say('review.learn.saved', { description: learning.description }), 'muted')]);
      }
      draft.memory = { ...draft.memory, learning: null };
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'choose': {
      if (!live) break;
      choose(ctx, draft, live, stringOf(action.context.option) ?? '');
      break;
    }
    case 'give': {
      if (!live) break;
      give(ctx, draft, live, stringOf(action.context.option) ?? '', stringOf(action.context.value) ?? '');
      break;
    }
    case 'back': {
      if (!live || live.stage === 'card') break;
      const base = closeStep(ctx, draft, live, 'review.lead.again');
      draft.memory = { ...draft.memory, live: base };
      draft.live = base.card;
      draft.focus = 'dock';
      break;
    }
    case 'skip': {
      if (!live) break;
      skip(ctx, draft, live);
      break;
    }
    case 'answerWaiting': {
      // The answer is given here while the e-mail is out (decision 199): the question as usual; answering it closes the e-mail.
      const groupId = stringOf(action.context.groupId);
      const ids = idsOf(action.context.decisionIds).filter((id) => id in ctx.waiting && !(id in ctx.decisions));
      if (groupId === undefined || ids.length === 0) break;
      pose(ctx, draft, { groupId, decisionIds: ids, batch: false, position: null }, 'review.waiting.answerLead');
      break;
    }
    case 'keepWaiting': {
      // The e-mail stays out: on with the rest, or the end when nothing else is open.
      draft.memory = { ...draft.memory, focusGroupId: null };
      add(draft, [stack('root', ['t']), textOf('t', ctx.say('review.waiting.kept'), 'muted')]);
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'oneByOne': {
      // The set is walked question by question, starting now (decision 190).
      if (!live || !live.batch) break;
      draft.memory = { ...draft.memory, live: null, apart: [...draft.memory.apart, live.groupId], focusGroupId: live.groupId };
      add(draft, [stack('root', ['t']), textOf('t', ctx.say('review.offer.walk', { title: titleOf(ctx, live.groupId) }), 'muted')]);
      askNext(ctx, draft, 'review.lead.next');
      break;
    }
    case 'ask': {
      const intent = stringOf(action.context.intent) as Intent | undefined;
      if (intent === undefined || !INTENT_SET.has(intent)) break;
      reply(ctx, draft, intent, undefined, intent === 'records');
      break;
    }
    case 'records': {
      reply(ctx, draft, 'records', idsOf(action.context.decisionIds), true);
      break;
    }
    case 'undo':
    case 'withdraw': {
      const reposeLead = action.name === 'undo' ? 'review.lead.undone' : 'review.lead.withdrawn';
      const text = textOf(action.sourceComponentId ?? 'result', ctx.say(action.name === 'undo' ? 'review.undone' : 'review.withdrawn'), 'muted');
      // The row of an answer given in the thread has its reply above it: they go together.
      draft.messages.push(updateComponents(action.surfaceId, action.sourceComponentId === 'result' ? [stack('root', ['result']), text] : [text]));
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
  return done(ctx, draft);
}

/** Puts a reply in the thread: in the step it answers, or, when the question's card is the last thing said, as a turn of its own. */
function place(draft: Draft, live: LiveQuestion, components: A2uiComponent[], dataModel?: Record<string, unknown>): string {
  if (live.stage === 'card') return add(draft, components, dataModel);
  draft.messages.push(updateComponents(live.surfaceId, components));
  return live.surfaceId;
}

/** The agent's reply to an answer: what changed, in a line, with the answered row and its Undo. */
function answered(ctx: AgentContext, draft: Draft, live: LiveQuestion): void {
  const record = ctx.decisions[live.decisionIds[0]];
  const effect = record ? effectOf(ctx, live.decisionIds, record.option, record.value) : null;
  place(draft, live, [
    stack('root', ['lead', ...(effect ? ['what'] : []), 'result']),
    textOf('lead', ctx.say(record ? 'review.answered.lead' : 'review.answered.sent'), 'body'),
    ...(effect ? [{ id: 'what', component: 'EffectCard', title: ctx.say('decisions.effect.titleDone'), compact: true, effect }] : []),
    answeredItem('result', live.decisionIds),
  ]);
}

/** A step that was open (a preview, a field to type in, the e-mail) is closed; the question is back at its card. */
function closeStep(ctx: AgentContext, draft: Draft, live: LiveQuestion, key: string | null = 'review.step.dropped'): LiveQuestion {
  if (live.stage === 'card') return live;
  // null: the step led on to the next one (a typed value after its prompt), so it leaves no line behind.
  draft.messages.push(updateComponents(live.surfaceId, key === null ? [stack('root', [])] : [stack('root', ['result']), textOf('result', ctx.say(key), 'muted')]));
  return { ...live, surfaceId: live.card, stage: 'card', option: null, value: null };
}

/** The answer asks for more: an e-mail to write, a value to type, or only a look at the effect, then Confirm. */
function choose(ctx: AgentContext, draft: Draft, before: LiveQuestion, option: string): void {
  const live = closeStep(ctx, draft, before);
  const unit = unitOf(live);
  const step = stepFor(ctx, unit, option);
  if (step.kind === 'composer' && step.input === 'email') {
    const { component, data } = composerStep(ctx, unit, option);
    const surfaceId = add(draft, [stack('root', ['lead', 'step']), lead(ctx, 'review.lead.mail'), component], data);
    draft.memory = { ...draft.memory, live: { ...live, surfaceId, stage: 'composer', option, value: null } };
    draft.live = surfaceId;
    draft.focus = 'turn';
    return;
  }
  const kind = step.kind === 'preview' ? null : inputKind(ctx, unit.decisionIds[0], option);
  if (kind !== null) {
    // The chatbox takes it from here: it is asked for the value, and suggests as it is typed.
    const decision = decisionOf(ctx, unit.decisionIds[0]);
    const partnerId = partnerOf(ctx.books, decision);
    const partner = partnerId ? (ctx.books.partnerById.get(partnerId)?.name ?? '') : '';
    const prompt = kind === 'country' || kind === 'vatId' ? ctx.say(`guide.overlay.${kind}.prompt`, { partner }) : ctx.say(`decisions.pick.title.${kind}`);
    const surfaceId = add(draft, [stack('root', ['lead']), textOf('lead', prompt, 'body')]);
    draft.memory = { ...draft.memory, live: { ...live, surfaceId, stage: 'typing', option, value: null } };
    draft.live = surfaceId;
    draft.focus = 'composer';
    return;
  }
  const surfaceId = add(draft, [stack('root', ['step']), previewStep(ctx, unit, option)]);
  draft.memory = { ...draft.memory, live: { ...live, surfaceId, stage: 'preview', option, value: null } };
  draft.live = surfaceId;
  draft.focus = 'turn';
}

/** A value was given for an answer (a country, a VAT id, a record): its effect first, then Confirm. */
function give(ctx: AgentContext, draft: Draft, before: LiveQuestion, option: string, value: string): void {
  const given = option === '' ? null : valueFor(ctx, before, option, value);
  if (given === null) return;
  const live = closeStep(ctx, draft, before, null);
  const surfaceId = add(draft, [stack('root', ['step']), previewStep(ctx, unitOf(live), option, given)]);
  draft.memory = { ...draft.memory, live: { ...live, surfaceId, stage: 'preview', option, value: given.value } };
  draft.live = surfaceId;
  draft.focus = 'turn';
}

/** The question that was on the table is replaced by a muted line, so it isn't left in the thread as a card nobody can answer. */
function setAside(ctx: AgentContext, draft: Draft, live: LiveQuestion): void {
  const text = [stack('root', ['result']), textOf('result', ctx.say('review.setAside', { title: titleOf(ctx, live.groupId) }), 'muted')];
  draft.messages.push(updateComponents(live.surfaceId, text));
  if (live.stage !== 'card') draft.messages.push(updateComponents(live.card, text));
  draft.memory = { ...draft.memory, live: null };
}

function skip(ctx: AgentContext, draft: Draft, live: LiveQuestion): void {
  draft.memory = { ...draft.memory, skipped: [...draft.memory.skipped, ...live.decisionIds], live: null };
  place(draft, live, [stack('root', ['result']), textOf('result', ctx.say('review.skipped', { title: titleOf(ctx, live.groupId) }).replace(/([?!.])\.$/, '$1'), 'muted')]);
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
    draft.focus = 'dock';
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
 * says what can be asked. Skipping is the same as the button. (A text that answers is `answerFor`'s, before this.)
 */
export function typed(ctx: AgentContext, memory: Memory, text: string): Reply {
  const draft = start(memory);
  const intent = classify(ctx, text);
  const live = memory.live;
  if (intent === null) {
    if (live?.stage === 'typing' && live.option !== null) notAValue(ctx, draft, live, text);
    else reply(ctx, draft, null);
  } else if (intent === 'skip') {
    if (live) skip(ctx, draft, live);
    else reply(ctx, draft, 'skip');
  } else {
    reply(ctx, draft, intent);
  }
  return done(ctx, draft);
}

/**
 * A file was attached in the chatbox (decision 173). This version reads no files and sends none anywhere:
 * the agent says what it noted it with, and asks for a sentence about what the file shows.
 */
/** What a file read in the chatbox would add (decision 177). */
export interface FileRead {
  file: string;
  demo: boolean;
  /** What the file holds; null for partners that don't say, 'unknown' when nothing could be read, 'sheet' for a spreadsheet. */
  kind: PendingUpload['kind'] | 'unknown' | 'sheet';
  rows: { name: string; fields: Record<string, string>; known: boolean }[];
}

/**
 * A file from the paperclip, read (decision 177): a card with what it would add and where, and the ways on.
 * Rows already in the books are left out and counted. While the card is open the question waits; it comes back after.
 */
export function uploaded(ctx: AgentContext, memory: Memory, read: FileRead, surface: string | null): Reply {
  const draft = start(memory);
  const fresh = read.rows.filter((r) => !r.known);
  if (read.kind === 'unknown' || read.kind === 'sheet' || fresh.length === 0) {
    const key = read.kind === 'sheet' ? 'review.upload.sheet' : read.kind === 'unknown' ? 'review.upload.unknown' : 'review.upload.nothing';
    add(draft, [stack('root', ['t']), textOf('t', ctx.say(key, { file: read.file }), 'body')]);
    if (memory.live || surface) draft.live = memory.live?.surfaceId ?? surface;
    return done(ctx, draft);
  }
  const kind = read.kind;
  const choices = kind === null
    ? [
        { label: ctx.say('review.upload.as.customer'), action: act('uploadAdd', { kind: 'customer', said: ctx.say('review.upload.as.customer') }), primary: true },
        { label: ctx.say('review.upload.as.supplier'), action: act('uploadAdd', { kind: 'supplier', said: ctx.say('review.upload.as.supplier') }), primary: false },
      ]
    : [{ label: ctx.say(`review.upload.add.${kind}`, { count: fresh.length }), action: act('uploadAdd', { kind, said: ctx.say(`review.upload.add.${kind}`, { count: fresh.length }) }), primary: true }];
  choices.push({ label: ctx.say('review.upload.notNow'), action: act('uploadSkip', { said: ctx.say('review.upload.notNow') }), primary: false });
  const shown = fresh.slice(0, 5);
  const surfaceId = add(draft, [
    stack('root', ['lead', 'card']),
    textOf('lead', ctx.say(read.demo ? 'review.upload.leadDemo' : 'review.upload.lead', { file: read.file }), 'lead'),
    {
      id: 'card',
      component: 'Upload',
      title: ctx.say(`review.upload.title.${kind ?? 'partners'}${fresh.length === 1 ? '.one' : ''}`, { count: fresh.length }),
      file: read.file,
      summary: read.rows.length > fresh.length ? ctx.say(read.rows.length - fresh.length === 1 ? 'review.upload.known.one' : 'review.upload.known', { count: read.rows.length - fresh.length }) : '',
      demo: read.demo ? ctx.say('upload.demo') : '',
      note: read.demo ? ctx.say('review.upload.demoNote') : '',
      rows: shown.map((r) => ({ name: r.name, detail: uploadDetail(r.fields, r.name) })),
      more: fresh.length > shown.length ? ctx.say('review.upload.more', { count: fresh.length - shown.length }) : '',
      choices,
    },
  ]);
  draft.live = surfaceId;
  draft.focus = 'turn';
  draft.memory = {
    ...draft.memory,
    phase: 'upload',
    live: null,
    upload: { file: read.file, demo: read.demo, kind, rows: fresh.map(({ name, fields }) => ({ name, fields })), known: read.rows.length - fresh.length, resume: { phase: memory.phase, live: memory.live, surface } },
  };
  return done(ctx, draft);
}

/** The upload card was answered: say what happened and where, then back to where the conversation was. */
function resolveUpload(ctx: AgentContext, draft: Draft, action: AgentAction): void {
  const upload = draft.memory.upload;
  if (!upload) return;
  const kind = (stringOf(action.context.kind) as PendingUpload['kind'] | undefined) ?? upload.kind;
  const line = action.name === 'uploadAdd' && kind
    ? ctx.say('review.upload.added', { count: upload.rows.length, list: ctx.say(`review.upload.list.${kind}`) })
    : ctx.say('review.upload.skipped', { file: upload.file });
  add(draft, [stack('root', ['t']), textOf('t', line, 'muted')]);
  const { resume } = upload;
  draft.memory = { ...draft.memory, upload: null, phase: resume.phase, live: resume.live };
  if (resume.phase === 'ask' && resume.live) {
    // The question that waited is asked again, where the conversation is now.
    draft.memory = { ...draft.memory, live: null };
    askNext(ctx, draft, 'review.lead.back');
  } else draft.live = resume.surface;
}

/** Something was typed for a value that doesn't fit it: the agent says so, and what would. */
function notAValue(ctx: AgentContext, draft: Draft, live: LiveQuestion, text: string): void {
  const kind = inputKind(ctx, live.decisionIds[0], live.option ?? '');
  const hint = kind === 'vatId' ? completionsFor(ctx, draft.memory, text).hint : null;
  const line = hint ?? ctx.say(kind === 'country' ? 'review.reply.notCountry' : 'review.reply.notRecord', { text: text.trim() });
  add(draft, [stack('root', ['t']), textOf('t', line, 'body')]);
}

const INTENT_SET: ReadonlySet<string> = new Set(['whyFirst', 'whySuggestion', 'changes', 'left', 'records', 'candidates', 'format', 'answered']);

/** The answer a question about "what changes" is about: the one being previewed or typed, else the suggested one, else none. */
function answerInPlay(memory: Memory, suggestion: Suggestion | null): Answer {
  const live = memory.live;
  if (live && live.option !== null) return { option: live.option, ...(live.value !== null ? { value: live.value } : {}) };
  if (suggestion) return { option: suggestion.option, ...(suggestion.value !== undefined ? { value: suggestion.value } : {}) };
  return { option: null };
}

/** The questions whose reply is the same when they are asked again: the second time, the agent points to the first. */
const REPEATED: ReadonlySet<Intent> = new Set(['whyFirst', 'whySuggestion', 'changes', 'records', 'candidates', 'format', 'left', 'answered']);

/** A reply that explains (decision #133): the short answer, the visual, and the full explanation in a fold that is closed. */
function explainedComponents(e: Explained, id: string): { top: A2uiComponent[]; inside: A2uiComponent[] } {
  const top: A2uiComponent[] = [{ id, component: 'Explanation', paragraphs: e.short }];
  if (e.glance) top.push({ id: `${id}Glance`, component: 'Glance', ...e.glance });
  const inside: A2uiComponent[] = [];
  if (e.more.length > 0) {
    inside.push({ id: `${id}More`, component: 'Explanation', paragraphs: e.more });
    top.push({ id: `${id}Fold`, component: 'Fold', label: e.moreLabel, children: [`${id}More`] });
  }
  return { top, inside };
}

/** The agent's answer to a question, as its own turn. The question stays where it is: its answers are still above the chatbox. */
function reply(ctx: AgentContext, draft: Draft, intent: Intent | null, recordIds?: string[], opened = false): void {
  const { say } = ctx;
  const unit = focusUnit(ctx, draft.memory);
  const offersOnTable = draft.memory.live === null && draft.memory.phase === 'offers' && draft.memory.offers.length > 0;
  const suggestion = unit ? suggestionFor(ctx, unit) : null;
  const answer = answerInPlay(draft.memory, suggestion);
  const components: A2uiComponent[] = [];
  const children: string[] = [];
  const put = (component: A2uiComponent) => {
    children.push(component.id);
    components.push(component);
  };

  const putExplained = (e: Explained, id: string) => {
    const { top, inside } = explainedComponents(e, id);
    top.forEach(put);
    components.push(...inside);
  };

  // The same question asked again straight away: it isn't said twice. The agent says where it is, and the thread scrolls to it.
  const key = intent === null ? null : [intent, unit?.decisionIds.join(',') ?? '', intent === 'changes' ? `${answer.option}:${answer.value ?? ''}` : '', recordIds?.join(',') ?? ''].join('|');
  const told = draft.memory.told;
  if (intent !== null && REPEATED.has(intent) && key !== null && told !== null && told.key === key) {
    add(draft, [stack('root', ['t']), textOf('t', say('review.reply.again'), 'body')]);
    draft.memory = { ...draft.memory, told };
    draft.scrollTo = told.surfaceId;
    draft.live = null;
    return;
  }

  if (intent === null) {
    put(textOf('t', say('review.reply.fallback'), 'body'));
    put({ id: 'list', component: 'EvidenceList', rows: chipsFor(ctx, draft.memory).map((key) => ({ label: say(`review.ask.${key}`) })) });
  } else if (intent === 'left') {
    put(textOf('t', say('review.reply.left'), 'body'));
    const numbers = briefingNumbers(ctx);
    const later = leftForLater(ctx, draft.memory).reduce((sum, u) => sum + u.decisionIds.length, 0);
    put(briefingComponent(ctx, false));
    if (later > 0) put(textOf('later', say('review.reply.later', { count: later }), 'muted'));
    if (numbers.questions === 0) put(textOf('none', say('review.reply.nothingLeft'), 'muted'));
  } else if (intent === 'answered') {
    const clusters = ctx.groups.flatMap((g) => decidedClusters(g, ctx.decisions));
    if (clusters.length === 0) {
      put(textOf('t', say('review.reply.nothingAnswered'), 'body'));
    } else {
      const total = clusters.reduce((sum, c) => sum + c.ids.length, 0);
      put(textOf('t', say('review.reply.answered'), 'body'));
      put({ id: 'answered', component: 'Fold', label: say('review.answered.fold', { count: total }), children: clusters.map((_, i) => `a${i}`), open: true });
      clusters.forEach((c, i) => components.push(answeredItem(`a${i}`, c.ids)));
    }
  } else if (intent === 'format') {
    put(textOf('t', say('review.reply.format'), 'body'));
  } else if (intent === 'candidates') {
    put(textOf('t', say('review.reply.candidates'), 'body'));
  } else if (offersOnTable && (intent === 'changes' || intent === 'whySuggestion')) {
    for (const offer of draft.memory.offers) {
      const offerUnit = { groupId: offer.groupIds[0], decisionIds: offer.decisionIds };
      const first = decisionOf(ctx, offer.decisionIds[0]);
      const chosen = suggestionFor(ctx, offerUnit);
      const explained = intent === 'changes' ? explainChanges(ctx, offerUnit, { option: offer.option }) : chosen ? explainWhyAnswer(ctx, offerUnit, chosen) : null;
      if (explained !== null) {
        putExplained(explained, `e${offer.id}`);
      } else if (intent === 'changes') {
        put(textOf(`t${offer.id}`, say('review.reply.changes', { option: optionLabel(ctx, first.id, offer.option) }), 'body'));
        put({ id: `e${offer.id}`, component: 'EffectCard', effect: offerEffect(ctx, offer), title: say('decisions.effect.title') });
      } else {
        put(textOf(`t${offer.id}`, say('review.offer.source', { count: offer.decisionIds.length }), 'body'));
        if (first.why_suggested) put(textOf(`w${offer.id}`, say('review.offer.why', { why: first.why_suggested }), 'muted'));
      }
    }
  } else if (!unit) {
    put(textOf('t', say('review.reply.nothing'), 'body'));
  } else if (intent === 'records') {
    const ids = recordIds !== undefined && recordIds.length > 0 ? recordIds : unit.decisionIds;
    if (!opened) put(textOf('t', say('review.reply.records'), 'body'));
    if (opened) {
      // The records open in the panel beside the conversation (decision 166); the thread only says so.
      put(textOf('where', say('review.reply.records.side'), 'muted'));
    } else if (ids.length === 1) {
      put({ id: 'records', component: 'Records', decisionId: ids[0] });
    } else {
      const evidence = suggestionFor(ctx, { groupId: unit.groupId, decisionIds: ids });
      const rows = evidence ? evidenceRows(ctx, evidence) : [];
      put(rows.length > 0 ? { id: 'list', component: 'EvidenceList', rows } : textOf('none', say('decisions.evidence.none'), 'muted'));
    }
  } else if (intent === 'whyFirst') {
    putExplained(explainWhyFirst(ctx, unit), 'explanation');
  } else if (intent === 'whySuggestion') {
    const explained = suggestion ? explainWhyAnswer(ctx, unit, suggestion) : explainNoSuggestion(ctx, unit);
    if (explained !== null) putExplained(explained, 'explanation');
    else put(textOf('t', say('guide.suggest.none'), 'body'));
  } else if (intent === 'changes') {
    const explained = explainChanges(ctx, unit, answer);
    if (explained !== null) {
      putExplained(explained, 'explanation');
    } else if (answer.option === null) {
      put(textOf('t', say('review.reply.pick'), 'body'));
    } else {
      put(textOf('t', say('review.reply.changes', { option: answerName(ctx, unit.decisionIds[0], answer) }), 'body'));
      put({ id: 'effect', component: 'EffectCard', effect: effectOf(ctx, unit.decisionIds, answer.option, answer.value), title: say('decisions.effect.title') });
    }
  } else {
    put(textOf('t', say('review.reply.nothingToSkip'), 'body'));
  }

  const surfaceId = add(draft, [stack('root', children), ...components]);
  if (intent !== null && REPEATED.has(intent) && key !== null) draft.memory = { ...draft.memory, told: { key, surfaceId } };
  // The reply is a turn of its own; the question and its answers stay where they are.
  draft.live = null;
}
