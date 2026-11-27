// What the decisions screen works out from the groups and the answers given so far. Pure: no React,
// no text. The screen asks, this answers.
import type { LineageTarget } from '../../app/Navigation';
import type { DecisionRecord } from '../../app/state';
import type { BadgeColor } from '../../components';
import type { Books, CentsAmount, DecisionGroup, EffectStatus, OptionEffect, RecordRef, TotalChange, UrgencyLabel } from '../../domain';
import { EFFECT_UNKNOWN_SUMMARY_KEY } from '../../domain';

export type Decided = Record<string, DecisionRecord>;

// ---- where a group stands ---------------------------------------------------------------------------

/** The sections of the list, in the order they are shown. */
export type Section = 'done' | 'next' | 'later';
export const SECTIONS: readonly Section[] = ['done', 'next', 'later'];

/** The group's questions, split in answered and still open, each in the group's own order. */
export function progressOf(group: DecisionGroup, decisions: Decided): { open: string[]; decided: string[] } {
  return {
    open: group.decisionIds.filter((id) => !(id in decisions)),
    decided: group.decisionIds.filter((id) => id in decisions),
  };
}

/** The open questions of a group, most urgent first. */
export function openQuestions(group: DecisionGroup, decisions: Decided) {
  return group.questions.filter((question) => !(question.decisionId in decisions));
}

/** Done when nothing is open; otherwise Up next for Do now and Next, and Coming up for Can wait. */
export function sectionOf(group: DecisionGroup, decisions: Decided): Section {
  if (progressOf(group, decisions).open.length === 0) return 'done';
  return group.label === 'canWait' ? 'later' : 'next';
}

/**
 * The next group in the order that still has open questions, after `afterId` and then from the top
 * again (never the group itself). With no `afterId`, the first open group.
 */
export function nextOpenGroup(groups: DecisionGroup[], decisions: Decided, afterId?: string): DecisionGroup | undefined {
  const at = afterId === undefined ? -1 : groups.findIndex((group) => group.id === afterId);
  const order = at === -1 ? groups : [...groups.slice(at + 1), ...groups.slice(0, at)];
  return order.find((group) => progressOf(group, decisions).open.length > 0);
}

/** The groups whose open questions this group's open questions wait for, in the order of the list. */
export function waitingOn(groups: DecisionGroup[], group: DecisionGroup, decisions: Decided): DecisionGroup[] {
  const groupOf = new Map(groups.flatMap((g) => g.decisionIds.map((id) => [id, g.id] as const)));
  const blockers = new Set<string>();
  for (const question of openQuestions(group, decisions)) {
    for (const blocker of question.blockedBy) {
      const owner = groupOf.get(blocker);
      if (!(blocker in decisions) && owner !== undefined && owner !== group.id) blockers.add(owner);
    }
  }
  return groups.filter((g) => blockers.has(g.id));
}

/** The values a group's title and why need: its own params, and the partner's name where it is about one. */
export function titleParams(books: Books, group: DecisionGroup): Record<string, string | number> {
  const partnerId = group.params.partnerId;
  if (typeof partnerId !== 'string') return { ...group.params };
  return { ...group.params, partner: books.partnerById.get(partnerId)?.name ?? partnerId };
}

/** The badge colour of an urgency label (Q5): red, amber, grey, each with its words. */
export const LABEL_COLOR: Record<UrgencyLabel, BadgeColor> = { doNow: 'error', next: 'warning', canWait: 'gray' };

// ---- suggestions ------------------------------------------------------------------------------------

/** How often each option was suggested across the questions, the most often first. */
export function suggestionSpread(books: Books, decisionIds: string[]): { option: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const id of decisionIds) {
    const suggested = books.decisionById.get(id)?.suggested_option;
    if (suggested) counts.set(suggested, (counts.get(suggested) ?? 0) + 1);
  }
  return [...counts.entries()].map(([option, count]) => ({ option, count })).sort((a, b) => b.count - a.count || (a.option < b.option ? -1 : 1));
}

// ---- effect of one answer for many questions -----------------------------------------------------------

export interface EffectSummary {
  key: string;
  params: Record<string, string | number>;
  /** How many of the questions this line is true for. */
  count: number;
}

/** What one answer does across all the questions it is given for: the effects added up. */
export interface CombinedEffect {
  count: number;
  status: EffectStatus;
  noChange: boolean;
  /** Per total, the starting figure and the figure after all the questions are answered. */
  totals: TotalChange[];
  /** The money the answer moves, when every question has one in the same currency. */
  amount: CentsAmount | null;
  /** What the option does, one line per distinct case, the commonest first. */
  summaries: EffectSummary[];
  /** The reasons something can't be derived, each once. */
  unknownKeys: string[];
  records: RecordRef[];
  /** What the option needs picked first, when it does (`invoice`, `creditNote`). */
  choose: string | null;
}

const sameKind = (a: TotalChange, b: TotalChange) => a.key === b.key && a.account === b.account;

export function combineEffects(effects: OptionEffect[]): CombinedEffect {
  const totals: TotalChange[] = [];
  for (const effect of effects) {
    for (const change of effect.totals) {
      const found = totals.find((t) => sameKind(t, change));
      const delta = change.after.cents - change.before.cents;
      if (found) found.after = { ...found.after, cents: found.after.cents + delta };
      else totals.push({ ...change, before: { ...change.before }, after: { ...change.after } });
    }
  }

  const statuses = effects.map((e) => e.status);
  const status: EffectStatus = statuses.includes('needsChoice')
    ? 'needsChoice'
    : statuses.every((s) => s === 'notDerivable')
      ? 'notDerivable'
      : statuses.every((s) => s === 'derived')
        ? 'derived'
        : 'partial';

  const amounts = effects.map((e) => e.amount);
  const first = amounts[0];
  const amount =
    first && amounts.every((a) => a !== null && a.currency === first.currency)
      ? { cents: amounts.reduce((sum, a) => sum + a!.cents, 0), currency: first.currency }
      : null;

  const lines = new Map<string, EffectSummary>();
  for (const effect of effects) {
    const id = `${effect.summaryKey}\u0000${JSON.stringify(effect.params)}`;
    const line = lines.get(id);
    if (line) line.count += 1;
    else lines.set(id, { key: effect.summaryKey, params: effect.params, count: 1 });
  }

  const records: RecordRef[] = [];
  for (const record of effects.flatMap((e) => e.records)) {
    if (!records.some((r) => r.kind === record.kind && r.id === record.id)) records.push(record);
  }
  const choose = effects.map((e) => e.params.choose).find((value): value is string => typeof value === 'string') ?? null;

  return {
    count: effects.length,
    status,
    noChange: effects.length > 0 && effects.every((e) => e.noChange),
    totals,
    amount,
    summaries: [...lines.values()].sort((a, b) => b.count - a.count),
    unknownKeys: [...new Set(effects.flatMap((e) => e.unknownKeys))],
    records,
    choose,
  };
}

export const UNKNOWN_SUMMARY_KEY = EFFECT_UNKNOWN_SUMMARY_KEY;

// ---- who answered what ----------------------------------------------------------------------------------

export interface Cluster {
  option: string;
  by: string;
  at: string;
  /** What was typed or picked with the answer (a VAT id, the invoice a payment settles). */
  value?: string;
  ids: string[];
}

/** The answered questions of a group, gathered by option, role and time, in the order they first appear in the group. */
export function decidedClusters(group: DecisionGroup, decisions: Decided): Cluster[] {
  const clusters = new Map<string, Cluster>();
  for (const id of group.decisionIds) {
    const record = decisions[id];
    if (!record) continue;
    const key = `${record.option}\u0000${record.by}\u0000${record.at}\u0000${record.value ?? ''}`;
    const cluster = clusters.get(key);
    if (cluster) cluster.ids.push(id);
    else clusters.set(key, { option: record.option, by: record.by, at: record.at, ...(record.value !== undefined ? { value: record.value } : {}), ids: [id] });
  }
  return [...clusters.values()];
}

// ---- where an amount opens ------------------------------------------------------------------------------

/**
 * What a lineage panel is opened on. The kinds are the screens' shared vocabulary: `invoice`,
 * `transaction` and `account` name one record; the three open totals are the figures on the books.
 */
export const invoiceTarget = (id: string): LineageTarget => ({ kind: 'invoice', id });
export const transactionTarget = (id: string): LineageTarget => ({ kind: 'transaction', id });
export const accountTarget = (id: string): LineageTarget => ({ kind: 'account', id });

export function targetOfTotal(change: TotalChange): LineageTarget {
  switch (change.key) {
    case 'accountBalance':
      return accountTarget(change.account ?? '');
    case 'openReceivables':
      return { kind: 'total', id: 'openReceivables' };
    case 'openCreditNotes':
      return { kind: 'total', id: 'openCreditNotes' };
    case 'openPayables':
      return { kind: 'total', id: 'openPayables' };
  }
}
