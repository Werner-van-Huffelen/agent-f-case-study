// What the agent works out before it speaks: which questions are open, in which order they are asked,
// what can be answered in one go, and the numbers of the briefing. No text and no React.
import { decisionEffect, optionInput } from '../../../domain';
import type { DecisionGroup } from '../../../domain';
import { minutesOf, riskOf } from '../../decisions/focus';
import type { Risk } from '../../decisions/focus';
import { combineEffects, decidedClusters, waitingOn } from '../../decisions/model';
import type { Cluster, Decided } from '../../decisions/model';
import type { AgentContext, Memory, Offer } from './types';

/** Questions that are answered, or asked of the customer and waiting for the reply: the thread doesn't ask them now. */
export const settledIds = (ctx: Pick<AgentContext, 'decisions' | 'waiting'>): Decided => {
  const waiting = Object.fromEntries(Object.keys(ctx.waiting).filter((id) => !(id in ctx.decisions)).map((id) => [id, { option: '', by: '', at: '' }]));
  return { ...waiting, ...ctx.decisions };
};

/** The open questions of a group, most urgent first. */
export const openOf = (group: DecisionGroup, settled: Decided): string[] => group.questions.map((q) => q.decisionId).filter((id) => !(id in settled));

/** The groups holding the open questions that this question waits for, in the order of the list. Empty when it waits for nothing. */
export function blockersOf(groups: DecisionGroup[], group: DecisionGroup, decisionId: string, settled: Decided): DecisionGroup[] {
  const question = group.questions.find((q) => q.decisionId === decisionId);
  if (!question) return [];
  const owners = new Set(
    question.blockedBy.flatMap((blocker) => {
      const owner = groups.find((g) => g.id !== group.id && g.decisionIds.includes(blocker));
      return owner !== undefined && !(blocker in settled) ? [owner.id] : [];
    }),
  );
  return groups.filter((g) => owners.has(g.id));
}

/** Whether a question still waits for another group's open question. */
export const isBlocked = (ctx: Pick<AgentContext, 'groups' | 'decisions' | 'waiting'>, decisionId: string): boolean => {
  const group = ctx.groups.find((g) => g.decisionIds.includes(decisionId));
  return group !== undefined && blockersOf(ctx.groups, group, decisionId, settledIds(ctx)).length > 0;
};

/** One thing the thread asks at a time: one question, or the whole group when one answer fits all of it. */
export interface Unit {
  groupId: string;
  decisionIds: string[];
  /** One card for the whole group. */
  batch: boolean;
  /** Where it stands in its group, for a group walked one by one. */
  position: { n: number; total: number } | null;
}

/** The groups in the order the thread goes through them: the one it was asked to start at first, then the rest as the rules order them. */
export function orderedGroups(ctx: AgentContext, memory: Memory): DecisionGroup[] {
  const first = memory.focusGroupId === null ? undefined : ctx.groups.find((g) => g.id === memory.focusGroupId);
  return first ? [first, ...ctx.groups.filter((g) => g !== first)] : ctx.groups;
}

/** Every open question as a unit, in order, whether or not it was left for later. */
export function allUnits(ctx: AgentContext, memory: Memory): Unit[] {
  const settled = settledIds(ctx);
  const units: Unit[] = [];
  for (const group of orderedGroups(ctx, memory)) {
    const open = openOf(group, settled);
    if (open.length === 0) continue;
    // A question that waits for another group's open question is never part of a batch: it is asked on its own, with what it waits on.
    const free = open.filter((id) => blockersOf(ctx.groups, group, id, settled).length === 0);
    const held = open.filter((id) => !free.includes(id));
    const batchable = group.canApplyToAll && free.length > 1 && !memory.apart.includes(group.id);
    if (batchable) units.push({ groupId: group.id, decisionIds: free, batch: true, position: null });
    const single = batchable ? held : open;
    const answered = group.count - open.length;
    single.forEach((id, index) => units.push({ groupId: group.id, decisionIds: [id], batch: false, position: group.count > 1 ? { n: answered + (batchable ? free.length : 0) + index + 1, total: group.count } : null }));
  }
  return units;
}

const isLeftForLater = (unit: Unit, memory: Memory) => unit.decisionIds.every((id) => memory.skipped.includes(id));

/** The questions still to ask, in order: everything open that wasn't left for later. */
export const queue = (ctx: AgentContext, memory: Memory): Unit[] => allUnits(ctx, memory).filter((unit) => !isLeftForLater(unit, memory));

/** The questions left for later, in order. */
export const leftForLater = (ctx: AgentContext, memory: Memory): Unit[] => allUnits(ctx, memory).filter((unit) => isLeftForLater(unit, memory));

export const waitingIds = (ctx: AgentContext): string[] => Object.keys(ctx.waiting).filter((id) => !(id in ctx.decisions) && ctx.books.decisionById.has(id));

// ---- one-go offers ------------------------------------------------------------------------------------

/**
 * The answers that can be given in one go: every open question of a group has the same suggested answer
 * from the data, and that answer needs nothing typed or picked. Groups of the same kind with the same
 * suggested answer are offered together. A group with a single open question is only part of an offer
 * when other groups share its answer.
 */
export function offersFor(ctx: AgentContext, memory: Memory): Offer[] {
  const { books } = ctx;
  const settled = settledIds(ctx);
  const sets = new Map<string, { groupIds: string[]; decisionIds: string[]; option: string }>();
  for (const group of orderedGroups(ctx, memory)) {
    if (memory.declined.includes(group.id)) continue;
    // The profile decides what can be answered at once, and a group waits for what it depends on.
    if (!group.canApplyToAll || waitingOn(ctx.groups, group, settled).length > 0) continue;
    const open = openOf(group, settled).filter((id) => !memory.skipped.includes(id));
    if (open.length === 0) continue;
    const decisions = open.map((id) => books.decisionById.get(id)!);
    const option = decisions[0].suggested_option;
    if (option === null || !decisions.every((d) => d.suggested_option === option && d.options.some((o) => o.id === option))) continue;
    if (decisions.some((d) => optionInput(d.type, option) !== null || decisionEffect(books, d.id, option).status === 'needsChoice')) continue;
    const key = `${group.decisionType}\u0000${option}`;
    const entry = sets.get(key) ?? { groupIds: [], decisionIds: [], option };
    entry.groupIds.push(group.id);
    entry.decisionIds.push(...open);
    sets.set(key, entry);
  }
  return [...sets.values()].filter((set) => set.decisionIds.length > 1).map((set, index) => ({ id: `offer${index + 1}`, ...set }));
}

/** What an offer does in the books, added up. */
export const offerEffect = (ctx: AgentContext, offer: Pick<Offer, 'decisionIds' | 'option'>) =>
  combineEffects(offer.decisionIds.map((id) => decisionEffect(ctx.books, id, offer.option)));

// ---- the briefing -------------------------------------------------------------------------------------

export type Urgency = 'doNow' | 'next' | 'canWait';
export const URGENCIES: readonly Urgency[] = ['doNow', 'next', 'canWait'];

export interface BriefingRow {
  urgency: Urgency;
  questions: number;
  groups: number;
  risk: Risk;
  minutes: number;
}

export interface BriefingNumbers {
  rows: BriefingRow[];
  questions: number;
  minutes: number;
  /** The first group to start with: the first open group in the order. */
  first: DecisionGroup | undefined;
}

/** Do now, Next and Can wait: how many questions, the money at risk and about how long they take. Groups with nothing open are left out. */
export function briefingNumbers(ctx: AgentContext): BriefingNumbers {
  const settled = settledIds(ctx);
  const rows: BriefingRow[] = [];
  for (const urgency of URGENCIES) {
    const groups = ctx.groups.filter((g) => g.label === urgency && openOf(g, settled).length > 0);
    if (groups.length === 0) continue;
    const risks = groups.map((g) => riskOf(g, settled));
    const amounts = risks.flatMap((risk) => (risk.kind === 'amount' ? [risk.amount] : []));
    const currency = amounts[0]?.currency;
    const total = currency === undefined ? null : amounts.filter((a) => a.currency === currency).reduce((sum, a) => sum + a.cents, 0);
    rows.push({
      urgency,
      questions: groups.reduce((sum, g) => sum + openOf(g, settled).length, 0),
      groups: groups.length,
      risk: currency !== undefined && total !== null ? { kind: 'amount', amount: { cents: total, currency } } : { kind: 'none', reason: risks.flatMap((r) => (r.kind === 'none' && r.reason !== null ? [r.reason] : []))[0] ?? null },
      // About: a whole number of minutes, rounded up.
      minutes: Math.ceil(groups.reduce((sum, g) => sum + minutesOf(g, settled, ctx.rules), 0)),
    });
  }
  return {
    rows,
    questions: rows.reduce((sum, r) => sum + r.questions, 0),
    minutes: rows.reduce((sum, r) => sum + r.minutes, 0),
    first: ctx.groups.find((g) => openOf(g, settled).length > 0),
  };
}

// ---- what was answered ---------------------------------------------------------------------------------

/** The answers given so far as rows: one per answer, a batch answer as one row, in the order of the groups. */
export function answeredClusters(ctx: AgentContext): Cluster[] {
  return ctx.groups.flatMap((group) => decidedClusters(group, ctx.decisions));
}
