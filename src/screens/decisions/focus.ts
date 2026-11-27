// What the To review page works out from the groups (Q9): the focus card, and what a row says about
// the money. Pure, no text. The order of the groups is never changed here: it is the domain's.
import type { CentsAmount, DecisionGroup, PriorityRules } from '../../domain';
import { openQuestions, progressOf } from './model';
import type { Decided } from './model';

export type Section = 'doNow' | 'next' | 'canWait';
export const URGENCY_SECTIONS: readonly Section[] = ['doNow', 'next', 'canWait'];

/** The open groups of one urgency, in the order they were given. */
export const groupsOf = (groups: DecisionGroup[], decisions: Decided, section: Section): DecisionGroup[] =>
  groups.filter((group) => group.label === section && progressOf(group, decisions).open.length > 0);

/** The answered groups, in the order they were given. */
export const doneGroups = (groups: DecisionGroup[], decisions: Decided): DecisionGroup[] =>
  groups.filter((group) => progressOf(group, decisions).open.length === 0);

/** What a row says about the money: an amount, or why there is none. */
export type Risk = { kind: 'amount'; amount: CentsAmount } | { kind: 'none'; reason: string | null };

/** The money at risk of the group's open questions, in the base currency; the reason when no question has any. */
export function riskOf(group: DecisionGroup, decisions: Decided): Risk {
  const open = openQuestions(group, decisions).length > 0 ? openQuestions(group, decisions) : group.questions;
  const amounts = open.map((question) => question.moneyAtRisk).filter((amount): amount is CentsAmount => amount !== null);
  if (amounts.length === 0) return { kind: 'none', reason: open[0]?.moneyReasonKey ?? null };
  const currency = amounts[0].currency;
  const cents = amounts.filter((amount) => amount.currency === currency).reduce((sum, amount) => sum + amount.cents, 0);
  return cents === 0 ? { kind: 'none', reason: open[0]?.moneyReasonKey ?? null } : { kind: 'amount', amount: { cents, currency } };
}

/** The minutes to answer a group: once for a group answered at once, otherwise per open question. */
export function minutesOf(group: DecisionGroup, decisions: Decided, rules: PriorityRules): number {
  const each = rules.urgency.effortMinutes[group.decisionType] ?? rules.urgency.defaultEffortMinutes;
  const open = progressOf(group, decisions).open.length;
  return each * (group.canApplyToAll ? Math.min(open, 1) : open);
}

export interface Focus {
  /** What the card leads with: the questions that need you now, the next thing, or that everything is answered. */
  kind: 'doNow' | 'next' | 'done';
  /** The groups the card is about, in the domain's order. */
  groups: DecisionGroup[];
  /** The first of them: where the button goes. */
  first: DecisionGroup | undefined;
  /** How many open questions they hold. */
  questions: number;
  /** The one category they share, or null when they span several. */
  tier: string | null;
  /** The money at risk of all of them together, when they have any in one currency. */
  atRisk: CentsAmount | null;
  /** About how many minutes they take, rounded up. */
  minutes: number;
}

/** The card on top: the Do now groups; when there are none, the next group; when nothing is open, done. */
export function focusOf(groups: DecisionGroup[], decisions: Decided, rules: PriorityRules): Focus {
  const doNow = groupsOf(groups, decisions, 'doNow');
  const open = groups.filter((group) => progressOf(group, decisions).open.length > 0);
  const chosen = doNow.length > 0 ? doNow : open.slice(0, 1);
  const kind = doNow.length > 0 ? 'doNow' : open.length > 0 ? 'next' : 'done';
  const tiers = [...new Set(chosen.map((group) => group.tier))];
  const risks = chosen.map((group) => riskOf(group, decisions));
  const amounts = risks.flatMap((risk) => (risk.kind === 'amount' ? [risk.amount] : []));
  const currency = amounts[0]?.currency;
  const atRisk = currency === undefined ? null : { currency, cents: amounts.filter((a) => a.currency === currency).reduce((sum, a) => sum + a.cents, 0) };
  return {
    kind,
    groups: chosen,
    first: chosen[0],
    questions: chosen.reduce((sum, group) => sum + progressOf(group, decisions).open.length, 0),
    tier: tiers.length === 1 ? tiers[0] : null,
    atRisk,
    minutes: chosen.reduce((sum, group) => sum + minutesOf(group, decisions, rules), 0),
  };
}

/** A score from 0 to 100 as a bar: the group's highest question score. */
export const scoreOf = (group: DecisionGroup): number => Math.max(0, Math.min(100, group.topScore));

const NOTE_KEYS: Record<string, string> = {
  'urgency.moneyAtRisk.none.masterDataOnly': 'decisions.row.masterData',
  'urgency.moneyAtRisk.none.vatCharged': 'decisions.row.noTax',
};
/** The string key that says, in a few words, why a group has no money at risk. */
export const riskNoteKey = (reason: string | null): string => (reason !== null && NOTE_KEYS[reason]) || 'decisions.row.noAmount';
